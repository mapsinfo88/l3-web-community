<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import L3State from "@/components/L3State";
import {
  selectChlorineTanksByParent,
  selectDevicesByParent,
  selectPressPointsByParent,
  selectPumpsByParent,
  selectWaterWorksByCode
} from "@/api/monitor";
import { isFailure } from "@/api/adapters/envelope";
import type { Outcome } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  showBool,
  showNumber,
  showText,
  toChlorineTankView,
  toPressPointView,
  toPumpRoomView,
  toWaterWorksView,
  type ChlorineTankView,
  type PressPointView,
  type PumpRoomView,
  type WaterWorksView
} from "../types";
import { plantLayout } from "../config/processLayouts";
import { WORKS_CURVE_FIELDS, hasCurveField } from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import type {
  DiagramHistory,
  DiagramReading,
  DiagramState,
  DiagramStatus
} from "./diagramTypes";
defineOptions({ name: "PlantOverviewPanel" });
const props = defineProps<{
  code: string;
  refreshToken: number;
}>();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const work = ref<WaterWorksView | null>(null);
const pumpRooms = ref<PumpRoomView[]>([]);
const chlorineTanks = ref<ChlorineTankView[]>([]);
const pressPoints = ref<PressPointView[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(true);
const missing = ref<string[]>([]);
let controller: AbortController | null = null;
const layout = computed(() => plantLayout(props.code));
const yScale = computed(() => {
  const current = layout.value;
  return current ? current.overview.height / current.overview.displayHeight : 1;
});
async function childCode(deviceType: string, signal: AbortSignal) {
  const outcome = await selectDevicesByParent(deviceType, props.code, signal);
  if (isFailure(outcome) || !Array.isArray(outcome.data)) return "";
  return outcome.data[0]?.code ?? "";
}
function readList<T>(
  outcome: Outcome<T[]> | null,
  label: string,
  missingLabels: string[]
): T[] {
  if (!outcome || isFailure(outcome) || !Array.isArray(outcome.data)) {
    missingLabels.push(label);
    return [];
  }
  return outcome.data;
}
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  missing.value = [];
  const workCode = await childCode("水厂", ctl.signal);
  if (ctl.signal.aborted) return;
  if (!workCode) {
    work.value = null;
    view.value = {
      state: "empty",
      message: "该水厂未配置水厂监测设备，暂无工艺总图读数。",
      retryable: true
    };
    loading.value = false;
    return;
  }
  const works = await selectWaterWorksByCode(workCode, ctl.signal);
  if (ctl.signal.aborted) return;
  if (isFailure(works)) {
    view.value = toStateView(works);
    loading.value = false;
    return;
  }
  const list = Array.isArray(works.data) ? works.data : [];
  work.value = list.length ? toWaterWorksView(list[0]) : null;
  view.value = toStateView(works, work.value === null);
  if (work.value === null) {
    loading.value = false;
    return;
  }
  const missingLabels: string[] = [];
  const [pressParent, pumpParent, chlorineParent] = await Promise.all([
    childCode("监测点", ctl.signal),
    childCode("配水泵", ctl.signal),
    childCode("加氯罐", ctl.signal)
  ]);
  if (ctl.signal.aborted) return;
  const [press, pumps, chlorine] = await Promise.all([
    pressParent
      ? selectPressPointsByParent(pressParent, ctl.signal)
      : Promise.resolve(null),
    pumpParent
      ? selectPumpsByParent(pumpParent, ctl.signal)
      : Promise.resolve(null),
    chlorineParent
      ? selectChlorineTanksByParent(chlorineParent, ctl.signal)
      : Promise.resolve(null)
  ]);
  if (ctl.signal.aborted) return;
  pressPoints.value = readList(press, "监测点", missingLabels).map(
    toPressPointView
  );
  pumpRooms.value = readList(pumps, "配水泵", missingLabels).map(
    toPumpRoomView
  );
  chlorineTanks.value = readList(chlorine, "加氯罐", missingLabels).map(
    toChlorineTankView
  );
  missing.value = missingLabels;
  loading.value = false;
}
watch([() => props.code, () => props.refreshToken], load, { immediate: true });
onBeforeUnmount(() => controller?.abort());
const readings = computed<DiagramReading[]>(() => {
  const current = layout.value;
  const item = work.value;
  if (!current || !item) return [];
  const list: DiagramReading[] = current.overview.readings.map(spot => ({
    id: `work-${spot.metric}`,
    x: spot.x,
    y: spot.y,
    width: spot.width,
    label: spot.label,
    value: spot.metric ? showNumber(item[spot.metric], spot.digits) : "—",
    unit: spot.unit,
    history:
      spot.metric && hasCurveField(WORKS_CURVE_FIELDS, spot.metric)
        ? { field: spot.metric }
        : undefined
  }));
  for (const point of current.overview.pressPointPoints) {
    const found = pressPoints.value.find(entry => entry.code === point.code);
    list.push({
      id: `press-${point.code}`,
      x: point.x,
      y: point.y,
      width: 86,
      label: point.label,
      value: showNumber(found?.press ?? null, 3),
      unit: "MPa"
    });
  }
  return list;
});
function statusOf(
  running: boolean | null,
  faulty: boolean | null
): {
  state: DiagramState;
  text: string;
} {
  if (faulty) return { state: "fault", text: "故障" };
  if (running === null) return { state: "unknown", text: "无数据" };
  return running
    ? { state: "running", text: "运行" }
    : { state: "stopped", text: "停止" };
}
const statuses = computed<DiagramStatus[]>(() => {
  const current = layout.value;
  if (!current) return [];
  const list: DiagramStatus[] = [];
  for (const point of current.overview.pumpPoints) {
    const found = pumpRooms.value.find(entry => entry.code === point.code);
    const state = statusOf(found?.running ?? null, found?.faulty ?? null);
    list.push({
      id: `pump-${point.code}`,
      x: point.x,
      y: point.y,
      label: point.label,
      state: state.state,
      stateText: state.text
    });
  }
  for (const point of current.overview.chlorinePoints) {
    const found = chlorineTanks.value.find(entry => entry.code === point.code);
    const state = statusOf(found?.running ?? null, null);
    list.push({
      id: `chlorine-${point.code}`,
      x: point.x,
      y: point.y,
      label: point.label,
      state: state.state,
      stateText: state.text
    });
  }
  return list;
});
const diagramLabel = computed(
  () =>
    `${work.value?.name || "水厂"}工艺流程示意图，标注数值来自监测接口实时读数`
);
</script>

<template>
  <div class="monitor-panel">
    <L3State :view="view" min-height="360px" @retry="load">
      <template v-if="work">
        <ProcessDiagram
          v-if="layout"
          :image="layout.overview.image"
          :width="layout.overview.width"
          :height="layout.overview.height"
          :y-scale="yScale"
          :diagram-label="diagramLabel"
          :readings="readings"
          :statuses="statuses"
          :stretch="{ width: 1420, height: 600 }"
          @reading-click="emit('history', $event)"
        />
        <p v-else class="monitor-panel__note">
          该水厂暂无工艺总图，只展示明细表，不套用其他水厂的底图。
        </p>

        <el-alert
          v-if="missing.length"
          :title="`以下部分未取到数据：${missing.join('、')}`"
          type="warning"
          :closable="false"
        />

        <el-descriptions
          :title="`${showText(work.name)} · 水厂读数`"
          :column="3"
          border
          size="small"
        >
          <el-descriptions-item label="编号">{{
            showText(work.code)
          }}</el-descriptions-item>

          <el-descriptions-item label="进水瞬时流量（m³/h）">{{
            showNumber(work.inInstantFlow, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="进水累计流量（m³/h）">{{
            showNumber(work.inTotalFlow, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="进水浊度（NTU）">{{
            showNumber(work.inTurbidity)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水瞬时流量·南（m³/h）">{{
            showNumber(work.outInstantFlow, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水瞬时流量·北（m³/h）">{{
            showNumber(work.outInstantFlow2, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="总出水流量（m³/h）">{{
            showNumber(work.outTotalFlow, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="配水压力（MPa）">{{
            showNumber(work.outWaterPress, 3)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水浊度（NTU）">{{
            showNumber(work.outTurbidity)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水余氯（mg/L）">{{
            showNumber(work.outChlorine)
          }}</el-descriptions-item>
        </el-descriptions>

        <template v-if="pressPoints.length">
          <h3 class="monitor-panel__section">监测点</h3>
          <el-table :data="pressPoints" row-key="code" size="small" border>
            <el-table-column
              prop="name"
              label="名称"
              min-width="140"
              show-overflow-tooltip
            />
            <el-table-column label="压力（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(row.press, 3)
              }}</template>
            </el-table-column>
            <el-table-column label="下限（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(row.lowerLimit, 3)
              }}</template>
            </el-table-column>
            <el-table-column label="上限（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(row.upperLimit, 3)
              }}</template>
            </el-table-column>
            <el-table-column label="采集时间" min-width="160">
              <template #default="{ row }">{{
                showText(row.collectedAtText)
              }}</template>
            </el-table-column>
          </el-table>
        </template>

        <template v-if="pumpRooms.length">
          <h3 class="monitor-panel__section">配水泵</h3>
          <el-table :data="pumpRooms" row-key="code" size="small" border>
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

        <template v-if="chlorineTanks.length">
          <h3 class="monitor-panel__section">加氯罐</h3>
          <el-table :data="chlorineTanks" row-key="code" size="small" border>
            <el-table-column
              prop="name"
              label="名称"
              min-width="120"
              show-overflow-tooltip
            />
            <el-table-column label="泵状态" min-width="90">
              <template #default="{ row }">{{
                showBool(row.running, "运行", "停止")
              }}</template>
            </el-table-column>
            <el-table-column label="阀门" min-width="90">
              <template #default="{ row }">{{
                showBool(row.valveOpen, "开启", "关闭")
              }}</template>
            </el-table-column>
            <el-table-column label="液位" min-width="90" align="right">
              <template #default="{ row }">{{
                showNumber(row.tankLevel)
              }}</template>
            </el-table-column>
            <el-table-column
              label="加药量（L/H）"
              min-width="110"
              align="right"
            >
              <template #default="{ row }">{{
                showNumber(row.dosage)
              }}</template>
            </el-table-column>
            <el-table-column
              label="出水余氯（mg/L）"
              min-width="130"
              align="right"
            >
              <template #default="{ row }">{{
                showNumber(row.outChlorine)
              }}</template>
            </el-table-column>
          </el-table>
        </template>

        <p class="monitor-panel__note">
          底图与标注位置取自水厂监测配置；空值显示为「—」，不按 0 处理。
          <span v-if="loading">（正在刷新…）</span>
        </p>
      </template>
    </L3State>
  </div>
</template>
