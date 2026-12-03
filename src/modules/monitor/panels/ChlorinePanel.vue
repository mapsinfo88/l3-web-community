<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import L3State from "@/components/L3State";
import {
  selectChlorineTanksByParent,
  selectDevicesByParent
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
  toChlorineTankView,
  type ChlorineTankView
} from "../types";
import { plantLayout } from "../config/processLayouts";
import { CHLORINE_CURVE_FIELDS, hasCurveField } from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import type {
  DiagramHistory,
  DiagramReading,
  DiagramState,
  DiagramStatus
} from "./diagramTypes";
defineOptions({ name: "ChlorinePanel" });
const props = defineProps<{
  code: string;
  refreshToken: number;
}>();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const tanks = ref<ChlorineTankView[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(true);
let controller: AbortController | null = null;
const layout = computed(() => plantLayout(props.code)?.chlorine ?? null);
const yScale = computed(() => {
  const current = layout.value;
  return current ? current.height / current.displayHeight : 1;
});
function tankOf(code: string) {
  return tanks.value.find(entry => entry.code === code) ?? null;
}
const readings = computed<DiagramReading[]>(() => {
  const current = layout.value;
  if (!current) return [];
  const list: DiagramReading[] = [];
  for (const spot of current.tanks) {
    const found = tankOf(spot.code);
    if (spot.level) {
      list.push({
        id: `level-${spot.code}`,
        x: spot.level.x,
        y: spot.level.y,
        width: spot.level.width,
        label: "液位",
        value: showNumber(found?.tankLevel ?? null, spot.level.digits),
        history: hasCurveField(CHLORINE_CURVE_FIELDS, "chlorineTankLevel")
          ? { field: "chlorineTankLevel", targetCode: spot.code }
          : undefined,
        unit: spot.level.unit
      });
    }
    if (spot.dosage) {
      list.push({
        id: `dosage-${spot.code}`,
        x: spot.dosage.x,
        y: spot.dosage.y,
        width: spot.dosage.width,
        label: "加药量",
        value: showNumber(found?.dosage ?? null, spot.dosage.digits),
        history: hasCurveField(CHLORINE_CURVE_FIELDS, "dosage")
          ? { field: "dosage", targetCode: spot.code }
          : undefined,
        unit: spot.dosage.unit
      });
    }
    if (spot.outChlorine) {
      list.push({
        id: `chlorine-${spot.code}`,
        x: spot.outChlorine.x,
        y: spot.outChlorine.y,
        width: spot.outChlorine.width,
        label: "出水余氯",
        value: showNumber(found?.outChlorine ?? null, spot.outChlorine.digits),
        history: hasCurveField(CHLORINE_CURVE_FIELDS, "outChlorine")
          ? { field: "outChlorine", targetCode: spot.code }
          : undefined,
        unit: spot.outChlorine.unit
      });
    }
  }
  return list;
});
const statuses = computed<DiagramStatus[]>(() => {
  const current = layout.value;
  if (!current) return [];
  return current.tanks.map(spot => {
    const found = tankOf(spot.code);
    const running = found?.running ?? null;
    const state: DiagramState =
      running === null ? "unknown" : running ? "running" : "stopped";
    return {
      id: `tank-${spot.code}`,
      x: spot.statusX,
      y: spot.statusY,
      label: spot.label,
      state,
      stateText: running === null ? "无数据" : running ? "运行" : "停止"
    };
  });
});
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  const parent = await selectDevicesByParent("加氯罐", props.code, ctl.signal);
  if (ctl.signal.aborted) return;
  if (isFailure(parent)) {
    view.value = toStateView(parent);
    loading.value = false;
    return;
  }
  const parentCode = (parent.data ?? [])[0]?.code ?? "";
  if (!parentCode) {
    tanks.value = [];
    view.value = {
      state: "empty",
      message: "该水厂未配置加氯罐设备。",
      retryable: true
    };
    loading.value = false;
    return;
  }
  const outcome = await selectChlorineTanksByParent(parentCode, ctl.signal);
  if (ctl.signal.aborted) return;
  tanks.value =
    isFailure(outcome) || !Array.isArray(outcome.data)
      ? []
      : outcome.data.map(toChlorineTankView);
  view.value = toStateView(outcome, tanks.value.length === 0);
  if (view.value.state === "empty") {
    view.value = {
      state: "empty",
      message: "该水厂加氯罐暂无实时读数。",
      retryable: true
    };
  }
  loading.value = false;
}
watch([() => props.code, () => props.refreshToken], load, { immediate: true });
onBeforeUnmount(() => controller?.abort());
</script>

<template>
  <div class="monitor-panel">
    <ProcessDiagram
      v-if="layout"
      :image="layout.image"
      :width="layout.width"
      :height="layout.height"
      :y-scale="yScale"
      diagram-label="加氯系统工艺流程示意图，标注数值来自监测接口实时读数"
      :readings="readings"
      :statuses="statuses"
      :stretch="{ width: 1420, height: 460 }"
      @reading-click="emit('history', $event)"
    />
    <L3State :view="view" min-height="200px" @retry="load">
      <el-table :data="tanks" row-key="code" size="small" border>
        <el-table-column
          prop="name"
          label="加氯罐"
          min-width="140"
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
        <el-table-column label="加药量（L/H）" min-width="110" align="right">
          <template #default="{ row }">{{ showNumber(row.dosage) }}</template>
        </el-table-column>
        <el-table-column label="出水余氯（mg/L）" min-width="130" align="right">
          <template #default="{ row }">{{
            showNumber(row.outChlorine)
          }}</template>
        </el-table-column>
      </el-table>
    </L3State>
    <p class="monitor-panel__note">
      底图与罐位坐标取自加氯监测配置；空值显示为「—」。
      <span v-if="loading">（正在刷新…）</span>
    </p>
  </div>
</template>
