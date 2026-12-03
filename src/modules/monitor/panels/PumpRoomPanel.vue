<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import L3State from "@/components/L3State";
import { selectDevicesByParent, selectPumpsByParent } from "@/api/monitor";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  showBool,
  showNumber,
  toPumpRoomView,
  type PumpRoomView
} from "../types";
import { plantLayout } from "../config/processLayouts";
import { PUMP_CURVE_FIELDS, hasCurveField } from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import type {
  DiagramHistory,
  DiagramReading,
  DiagramState,
  DiagramStatus
} from "./diagramTypes";
defineOptions({ name: "PumpRoomPanel" });
const props = defineProps<{
  code: string;
  refreshToken: number;
}>();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const pumps = ref<PumpRoomView[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(true);
let controller: AbortController | null = null;
const layout = computed(() => plantLayout(props.code)?.pumpRoom ?? null);
const yScale = computed(() => {
  const current = layout.value;
  return current ? current.height / current.displayHeight : 1;
});
function statusOf(running: boolean | null, faulty: boolean | null) {
  if (faulty) return { state: "fault" as DiagramState, text: "故障" };
  if (running === null)
    return { state: "unknown" as DiagramState, text: "无数据" };
  return running
    ? { state: "running" as DiagramState, text: "运行" }
    : { state: "stopped" as DiagramState, text: "停止" };
}
const readings = computed<DiagramReading[]>(() => {
  const current = layout.value;
  if (!current) return [];
  return current.pumps.map(spot => {
    const found = pumps.value.find(entry => entry.code === spot.code);
    return {
      id: `power-${spot.code}`,
      x: spot.powerX,
      y: spot.powerY,
      width: 92,
      label: "耗电量",
      value: showNumber(found?.electricPower ?? null, 1),
      unit: "W",
      history: hasCurveField(PUMP_CURVE_FIELDS, "electricPower")
        ? { field: "electricPower", targetCode: spot.code }
        : undefined
    };
  });
});
const statuses = computed<DiagramStatus[]>(() => {
  const current = layout.value;
  if (!current) return [];
  return current.pumps.map(spot => {
    const found = pumps.value.find(entry => entry.code === spot.code);
    const state = statusOf(found?.running ?? null, found?.faulty ?? null);
    return {
      id: `pump-${spot.code}`,
      x: spot.statusX,
      y: spot.statusY,
      label: spot.label,
      state: state.state,
      stateText: state.text
    };
  });
});
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  const parent = await selectDevicesByParent("配水泵", props.code, ctl.signal);
  if (ctl.signal.aborted) return;
  if (isFailure(parent)) {
    view.value = toStateView(parent);
    loading.value = false;
    return;
  }
  const parentCode = (parent.data ?? [])[0]?.code ?? "";
  if (!parentCode) {
    pumps.value = [];
    view.value = {
      state: "empty",
      message: "该水厂未配置配水泵设备。",
      retryable: true
    };
    loading.value = false;
    return;
  }
  const outcome = await selectPumpsByParent(parentCode, ctl.signal);
  if (ctl.signal.aborted) return;
  pumps.value =
    isFailure(outcome) || !Array.isArray(outcome.data)
      ? []
      : outcome.data.map(toPumpRoomView);
  view.value = toStateView(outcome, pumps.value.length === 0);
  loading.value = false;
}
watch([() => props.code, () => props.refreshToken], load, { immediate: true });
onBeforeUnmount(() => controller?.abort());
</script>

<template>
  <div class="monitor-panel">
    <L3State :view="view" min-height="280px" @retry="load">
      <ProcessDiagram
        v-if="layout"
        :image="layout.image"
        :width="layout.width"
        :height="layout.height"
        :y-scale="yScale"
        diagram-label="泵房工艺流程示意图，标注数值来自监测接口实时读数"
        :readings="readings"
        :statuses="statuses"
        :stretch="{ width: 1420, height: 600 }"
        @reading-click="emit('history', $event)"
      />
      <el-table :data="pumps" row-key="code" size="small" border>
        <el-table-column
          prop="name"
          label="配水泵"
          min-width="160"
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
      <p class="monitor-panel__note">
        底图与坐标取自泵房监测配置；空值显示为「—」；泵状态非 0 视为运行。
        <span v-if="loading">（正在刷新…）</span>
      </p>
    </L3State>
  </div>
</template>
