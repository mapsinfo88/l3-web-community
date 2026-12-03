<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import L3State from "@/components/L3State";
import { selectPressPointByCode, type RawPressPoint } from "@/api/monitor";
import { isFailure, isSuccess } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  showNumber,
  showText,
  toPressPointView,
  type PressPointView
} from "../types";
import { PRESS_POINT_IMAGE } from "../config/processLayouts";
import {
  PRESS_POINT_CURVE_FIELDS,
  hasCurveField
} from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import type { DiagramHistory, DiagramReading } from "./diagramTypes";
defineOptions({ name: "PressPointPanel" });
const props = defineProps<{
  code: string;
  refreshToken: number;
}>();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const raw = ref<RawPressPoint | null>(null);
const view = ref<StateView>(loadingView());
const loading = ref(true);
let controller: AbortController | null = null;
const point = computed<PressPointView | null>(() =>
  raw.value ? toPressPointView(raw.value) : null
);
const readings = computed<DiagramReading[]>(() => {
  const view = point.value;
  return [
    {
      id: "press",
      x: 50,
      y: 102,
      width: 150,
      label: "压力",
      value: showNumber(view?.press ?? null, 3),
      unit: "MPa",
      history: hasCurveField(PRESS_POINT_CURVE_FIELDS, "press")
        ? { field: "press" }
        : undefined
    }
  ];
});
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  const outcome = await selectPressPointByCode(props.code, ctl.signal);
  if (ctl.signal.aborted) return;
  if (isFailure(outcome)) {
    raw.value = null;
    view.value = toStateView(outcome);
  } else {
    raw.value = isSuccess(outcome)
      ? (outcome.data as RawPressPoint | null)
      : null;
    view.value = toStateView(outcome, raw.value === null);
  }
  if (view.value.state === "empty") {
    view.value = {
      state: "empty",
      message: "该监测点暂无实时读数。",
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
      :image="PRESS_POINT_IMAGE"
      :width="250"
      :height="250"
      :diagram-label="`${showText(point?.name) || code} 监测点位置图`"
      :readings="readings"
      @reading-click="emit('history', $event)"
    />
    <L3State :view="view" min-height="200px" @retry="load">
      <el-descriptions
        v-if="point"
        :title="showText(point.name)"
        :column="2"
        border
        size="small"
      >
        <el-descriptions-item label="编号">{{
          showText(point.code)
        }}</el-descriptions-item>
        <el-descriptions-item label="类型">{{
          showText(point.deviceType)
        }}</el-descriptions-item>
        <el-descriptions-item label="压力（MPa）">{{
          showNumber(point.press, 3)
        }}</el-descriptions-item>
        <el-descriptions-item label="采集时间">{{
          showText(point.collectedAtText)
        }}</el-descriptions-item>
        <el-descriptions-item label="下限（MPa）">{{
          showNumber(point.lowerLimit, 3)
        }}</el-descriptions-item>
        <el-descriptions-item label="上限（MPa）">{{
          showNumber(point.upperLimit, 3)
        }}</el-descriptions-item>
        <el-descriptions-item label="经纬度" :span="2">
          {{ showNumber(point.lng, 6) }} , {{ showNumber(point.lat, 6) }}
        </el-descriptions-item>
      </el-descriptions>
      <p v-if="point" class="monitor-panel__note">
        空值显示为「—」。
        <span v-if="loading">（正在刷新…）</span>
      </p>
    </L3State>
  </div>
</template>
