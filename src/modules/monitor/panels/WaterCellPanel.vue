<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";
import L3State from "@/components/L3State";
import { selectWaterCellByCode, type RawWaterCell } from "@/api/monitor";
import { isFailure, isSuccess } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  showBool,
  showNumber,
  showText,
  toAuxiliaryReadings,
  toWaterCellView,
  type WaterCellView
} from "../types";
import { cellLayout, type CellMetric } from "../config/processLayouts";
import { WELL_CURVE_FIELDS, hasCurveField } from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import type {
  DiagramHistory,
  DiagramReading,
  DiagramState,
  DiagramStatus
} from "./diagramTypes";
defineOptions({ name: "WaterCellPanel" });
const props = withDefaults(
  defineProps<{
    code: string;
    refreshToken: number;
    extendAttr?: string;
    showDetailLink?: boolean;
  }>(),
  { extendAttr: undefined, showDetailLink: true }
);
const router = useRouter();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const raw = ref<RawWaterCell | null>(null);
const view = ref<StateView>(loadingView());
const loading = ref(true);
let controller: AbortController | null = null;
const cell = computed(() => (raw.value ? toWaterCellView(raw.value) : null));
const auxiliaries = computed(() =>
  raw.value ? toAuxiliaryReadings(raw.value) : []
);
const layout = computed(() => cellLayout(props.extendAttr));
function cellValue(view: WaterCellView, metric: CellMetric) {
  switch (metric) {
    case "outInstantFlow":
      return view.outInstantFlow;
    case "waterLevel":
      return view.waterLevel;
    case "outPress":
      return view.outPress;
    case "totalFlow":
      return view.totalFlow;
  }
}
const readings = computed<DiagramReading[]>(() => {
  const view = cell.value;
  return layout.value.readings.map(spot => ({
    id: spot.metric,
    x: spot.x,
    y: spot.y,
    width: spot.width,
    label: spot.label,
    value: showNumber(view ? cellValue(view, spot.metric) : null, spot.digits),
    unit: spot.unit,
    history: hasCurveField(WELL_CURVE_FIELDS, spot.metric)
      ? { field: spot.metric }
      : undefined
  }));
});
function statusOf(auxiliary: {
  running: boolean | null;
  faulty: boolean | null;
}): {
  state: DiagramState;
  stateText: string;
} {
  if (auxiliary.faulty) return { state: "fault", stateText: "故障" };
  if (auxiliary.running === null)
    return { state: "unknown", stateText: "无数据" };
  return auxiliary.running
    ? { state: "running", stateText: "运行" }
    : { state: "stopped", stateText: "停止" };
}
const statuses = computed<DiagramStatus[]>(() =>
  layout.value.statuses.map(spot => {
    const auxiliary = auxiliaries.value[spot.aux - 1];
    const state = auxiliary
      ? statusOf(auxiliary)
      : { state: "unknown" as DiagramState, stateText: "无数据" };
    return {
      id: `aux:${spot.aux}`,
      x: spot.x,
      y: spot.y,
      label: `增压泵${spot.label}`,
      ...state
    };
  })
);
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  const outcome = await selectWaterCellByCode(props.code, ctl.signal);
  if (ctl.signal.aborted) return;
  if (isFailure(outcome)) {
    raw.value = null;
    view.value = toStateView(outcome);
  } else {
    raw.value = isSuccess(outcome)
      ? (outcome.data as RawWaterCell | null)
      : null;
    view.value = toStateView(outcome, raw.value === null);
  }
  if (view.value.state === "empty") {
    view.value = {
      state: "empty",
      message: "该水源井暂无实时读数。",
      retryable: true
    };
  }
  loading.value = false;
}
watch([() => props.code, () => props.refreshToken], load, { immediate: true });
onBeforeUnmount(() => controller?.abort());
function openDetail() {
  void router.push({
    name: "WaterCell",
    params: { code: props.code },
    query: props.extendAttr ? { extendAttr: props.extendAttr } : {}
  });
}
</script>

<template>
  <div class="monitor-panel">
    <ProcessDiagram
      :image="layout.image"
      :width="layout.width"
      :height="layout.height"
      :diagram-label="`${showText(cell?.name) || code} 水源井工艺图`"
      :readings="readings"
      :statuses="statuses"
      compact
      @reading-click="emit('history', $event)"
    />
    <L3State :view="view" min-height="200px" @retry="load">
      <template v-if="cell">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="名称">{{
            showText(cell.name)
          }}</el-descriptions-item>
          <el-descriptions-item label="编号">{{
            showText(cell.code)
          }}</el-descriptions-item>
          <el-descriptions-item label="类型">{{
            showText(cell.deviceType)
          }}</el-descriptions-item>
          <el-descriptions-item label="上级">{{
            showText(cell.parentCode)
          }}</el-descriptions-item>
          <el-descriptions-item label="泵运行状态">
            {{ showBool(cell.pumpRunning, "开", "关") }}
          </el-descriptions-item>
          <el-descriptions-item label="故障状态">
            {{ showBool(cell.faulty, "有", "无") }}
          </el-descriptions-item>

          <el-descriptions-item label="经纬度" :span="2">
            {{ showNumber(cell.lng, 6) }} , {{ showNumber(cell.lat, 6) }}
          </el-descriptions-item>
        </el-descriptions>

        <el-descriptions title="主表读数" :column="3" border size="small">
          <el-descriptions-item label="出水瞬时流量（m³/h）">{{
            showNumber(cell.outInstantFlow)
          }}</el-descriptions-item>
          <el-descriptions-item label="出水年累计流量（m³）">{{
            showNumber(cell.totalFlow, 1)
          }}</el-descriptions-item>
          <el-descriptions-item label="水位（m）">{{
            showNumber(cell.waterLevel)
          }}</el-descriptions-item>
          <el-descriptions-item label="压力（MPa）">{{
            showNumber(cell.outPress)
          }}</el-descriptions-item>
          <el-descriptions-item label="耗电量（W）">{{
            showNumber(cell.electricPower, 1)
          }}</el-descriptions-item>
        </el-descriptions>

        <div v-for="aux in auxiliaries" :key="aux.label">
          <el-descriptions :title="aux.label" :column="3" border size="small">
            <el-descriptions-item label="泵运行状态">{{
              showBool(aux.running, "开", "关")
            }}</el-descriptions-item>
            <el-descriptions-item label="故障状态">{{
              showBool(aux.faulty, "有", "无")
            }}</el-descriptions-item>
            <el-descriptions-item label="耗电量（W）">{{
              showNumber(aux.electricPower, 1)
            }}</el-descriptions-item>
          </el-descriptions>
        </div>

        <div class="monitor-panel__actions">
          <el-button v-if="showDetailLink" @click="openDetail"
            >打开独立详情页</el-button
          >
          <span class="monitor-panel__note">
            空值显示为「—」，不按 0 处理；工艺底图按配置
            选择，未配置时使用通用水源井底图。
            <span v-if="loading">（正在刷新…）</span>
          </span>
        </div>
      </template>
    </L3State>
  </div>
</template>
