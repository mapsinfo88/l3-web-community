<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import dayjs from "dayjs";
import L3State from "@/components/L3State";
import {
  selectCompStationByCode,
  selectCompStationSeries,
  selectDevicesByParent,
  selectPressureStationsByParent
} from "@/api/monitor";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  showBool,
  showNumber,
  showText,
  toCompStationView,
  toPressureStationView,
  type CompStationView,
  type PressureStationView
} from "../types";
import { plantLayout } from "../config/processLayouts";
import { STATION_CURVE_FIELDS, hasCurveField } from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import TrendChart from "./TrendChart.vue";
import { toChartPoints, type ChartSeries } from "./chartSeries";
import type {
  DiagramHistory,
  DiagramReading,
  DiagramState,
  DiagramStatus
} from "./diagramTypes";
defineOptions({ name: "PressureStationPanel" });
const props = defineProps<{
  code: string;
  refreshToken: number;
}>();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const station = ref<CompStationView | null>(null);
const pumps = ref<PressureStationView[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(true);
const pumpError = ref("");
const curveSeries = ref<ChartSeries[]>([]);
const curveState = ref<StateView>(loadingView());
const curveTarget = ref("");
let controller: AbortController | null = null;
let curveController: AbortController | null = null;
const stationName = computed(() => station.value?.name || "");
const layout = computed(() => plantLayout(props.code)?.station ?? null);
const yScale = computed(() => {
  const current = layout.value;
  return current ? current.height / current.displayHeight : 1;
});
const readings = computed<DiagramReading[]>(() => {
  const current = layout.value;
  const item = station.value;
  if (!current || !item) return [];
  return current.readings.map(spot => ({
    id: `station-${spot.metric}`,
    x: spot.x,
    y: spot.y,
    width: spot.width,
    label: spot.label,
    value: showNumber(item[spot.metric], spot.digits),
    unit: spot.unit,
    history: hasCurveField(STATION_CURVE_FIELDS, spot.metric)
      ? { field: spot.metric, targetCode: curveTarget.value }
      : undefined
  }));
});
const statuses = computed<DiagramStatus[]>(() => {
  const current = layout.value;
  if (!current) return [];
  return current.pumps.map(spot => {
    const found = pumps.value.find(entry => entry.code === spot.code);
    const running = found?.running ?? null;
    let state: DiagramState = "unknown";
    let text = "无数据";
    if (found?.faulty) {
      state = "fault";
      text = "故障";
    } else if (running !== null) {
      state = running ? "running" : "stopped";
      text = running ? "运行" : "停止";
    }
    return {
      id: `station-pump-${spot.code}`,
      x: spot.x,
      y: spot.y,
      label: spot.label,
      state,
      stateText: text
    };
  });
});
async function loadCurve(stationCode: string) {
  curveController?.abort();
  const ctl = new AbortController();
  curveController = ctl;
  curveState.value = loadingView();
  curveSeries.value = [];
  const now = dayjs();
  const outcome = await selectCompStationSeries(
    {
      code: stationCode,
      startTime: now.subtract(24, "hour").format("YYYY-MM-DD HH:mm:ss"),
      endTime: now.format("YYYY-MM-DD HH:mm:ss"),
      fieldName: "outWaterPress",
      paraIndex: 2
    },
    ctl.signal
  );
  if (ctl.signal.aborted) return;
  if (isFailure(outcome)) {
    curveState.value =
      outcome.kind === "business"
        ? {
            state: "empty",
            message: "最近 24 小时没有出水压力读数。",
            retryable: true
          }
        : toStateView(outcome);
    return;
  }
  curveSeries.value = [
    { name: "出水压力", points: toChartPoints(outcome.data?.datas) }
  ];
  curveState.value = { state: "ready", message: "", retryable: false };
}
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  pumpError.value = "";
  const parent = await selectDevicesByParent("加压站", props.code, ctl.signal);
  if (ctl.signal.aborted) return;
  if (isFailure(parent)) {
    view.value = toStateView(parent);
    loading.value = false;
    return;
  }
  const stationCode = (parent.data ?? [])[0]?.code ?? "";
  if (!stationCode) {
    station.value = null;
    pumps.value = [];
    view.value = {
      state: "empty",
      message: "该水厂未配置加压站设备。",
      retryable: true
    };
    loading.value = false;
    return;
  }
  curveTarget.value = stationCode;
  void loadCurve(stationCode);
  const [comp, pumpList] = await Promise.all([
    selectCompStationByCode(stationCode, ctl.signal),
    selectPressureStationsByParent(stationCode, ctl.signal)
  ]);
  if (ctl.signal.aborted) return;
  const compList =
    isFailure(comp) || !Array.isArray(comp.data) ? [] : comp.data;
  station.value = compList.length ? toCompStationView(compList[0]) : null;
  view.value = toStateView(comp, station.value === null);
  if (view.value.state === "empty") {
    view.value = {
      state: "empty",
      message: "该水厂加压站暂无实时读数。",
      retryable: true
    };
  }
  if (isFailure(pumpList) || !Array.isArray(pumpList.data)) {
    pumps.value = [];
    pumpError.value = "加压泵列表未取到数据";
  } else {
    pumps.value = pumpList.data.map(toPressureStationView);
  }
  loading.value = false;
}
function retryCurve() {
  if (curveTarget.value) void loadCurve(curveTarget.value);
}
watch([() => props.code, () => props.refreshToken], load, { immediate: true });
onBeforeUnmount(() => {
  controller?.abort();
  curveController?.abort();
});
</script>

<template>
  <div class="monitor-panel">
    <ProcessDiagram
      v-if="layout"
      :image="layout.image"
      :width="layout.width"
      :height="layout.height"
      :y-scale="yScale"
      diagram-label="加压站工艺流程示意图，标注数值来自监测接口实时读数"
      :readings="readings"
      :statuses="statuses"
      :stretch="{ width: 1420, height: 425 }"
      @reading-click="emit('history', $event)"
    />
    <el-alert
      v-else
      title="该水厂未配置加压站底图，无工艺图可显示。下方读数仍按接口展示。"
      type="info"
      :closable="false"
    />
    <L3State :view="view" min-height="240px" @retry="load">
      <template v-if="station">
        <el-descriptions
          :title="`${showText(stationName)} · 加压站读数`"
          :column="3"
          border
          size="small"
        >
          <el-descriptions-item label="编号">{{
            showText(station.code)
          }}</el-descriptions-item>

          <el-descriptions-item label="进水压力（MPa）">{{
            showNumber(station.inWaterPress, 3)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水压力（MPa）">{{
            showNumber(station.outWaterPress, 3)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水瞬时流量（m³/h）">{{
            showNumber(station.outInstantFlow, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水累计流量（m³/h）">{{
            showNumber(station.totalFlow, 1)
          }}</el-descriptions-item>
        </el-descriptions>

        <h3 class="monitor-panel__section">最近 24 小时出水压力</h3>
        <L3State :view="curveState" min-height="200px" @retry="retryCurve">
          <TrendChart
            v-if="curveSeries.some(item => item.points.length)"
            title="出水压力 曲线"
            unit="MPa"
            :series="curveSeries"
          />
        </L3State>

        <el-alert
          v-if="pumpError"
          :title="pumpError"
          type="warning"
          :closable="false"
        />

        <template v-if="pumps.length">
          <h3 class="monitor-panel__section">加压泵</h3>
          <el-table :data="pumps" row-key="code" size="small" border>
            <el-table-column
              prop="name"
              label="名称"
              min-width="140"
              show-overflow-tooltip
            />
            <el-table-column label="泵状态" min-width="90">
              <template #default="{ row }">{{
                showBool(row.running, "运行", "停止")
              }}</template>
            </el-table-column>
            <el-table-column label="故障" min-width="80">
              <template #default="{ row }">{{
                showBool(row.faulty, "故障", "正常")
              }}</template>
            </el-table-column>
            <el-table-column label="耗电量（W）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(row.electricPower, 1)
              }}</template>
            </el-table-column>
          </el-table>
        </template>

        <p class="monitor-panel__note">
          底图与坐标取自加压站监测配置；
          加压泵暂无压力数据，只展示运行、故障与耗电。
          <span v-if="loading">（正在刷新…）</span>
        </p>
      </template>
    </L3State>
  </div>
</template>
