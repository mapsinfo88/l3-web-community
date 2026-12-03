<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import L3State from "@/components/L3State";
import { selectBigUserById } from "@/api/monitor";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  showNumber,
  showText,
  toBigUserView,
  type BigUserView
} from "../types";
import { BIG_USER_IMAGE } from "../config/processLayouts";
import { BIG_USER_CURVE_FIELDS, hasCurveField } from "../config/historyFields";
import ProcessDiagram from "./ProcessDiagram.vue";
import type { DiagramHistory, DiagramReading } from "./diagramTypes";
defineOptions({ name: "BigUserPanel" });
const props = defineProps<{
  code: string;
  refreshToken: number;
}>();
const emit = defineEmits<{
  history: [pick: DiagramHistory];
}>();
const user = ref<BigUserView | null>(null);
const view = ref<StateView>(loadingView());
const loading = ref(true);
let controller: AbortController | null = null;
const title = computed(() => showText(user.value?.name));
const readings = computed<DiagramReading[]>(() => {
  const view = user.value;
  if (!view) return [];
  return [
    {
      id: "flow",
      x: 56,
      y: 97,
      width: 135,
      label: "流量",
      value: showNumber(view.flow, 2),
      unit: "m³/h",
      history: hasCurveField(BIG_USER_CURVE_FIELDS, "flow")
        ? { field: "flow" }
        : undefined
    },
    {
      id: "totalFlow",
      x: 56,
      y: 129,
      width: 135,
      label: "累计流量",
      value: showNumber(view.totalFlow, 1),
      unit: "m³"
    }
  ];
});
async function load() {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  view.value = loadingView();
  loading.value = true;
  const outcome = await selectBigUserById(props.code, ctl.signal);
  if (ctl.signal.aborted) return;
  const list =
    isFailure(outcome) || !Array.isArray(outcome.data) ? [] : outcome.data;
  user.value = list.length ? toBigUserView(list[0]) : null;
  view.value = toStateView(outcome, user.value === null);
  loading.value = false;
}
watch([() => props.code, () => props.refreshToken], load, { immediate: true });
onBeforeUnmount(() => controller?.abort());
</script>

<template>
  <div class="monitor-panel">
    <L3State :view="view" min-height="280px" @retry="load">
      <ProcessDiagram
        v-if="user"
        :image="BIG_USER_IMAGE"
        :width="250"
        :height="250"
        :diagram-label="`${title} 大用户位置图`"
        :readings="readings"
        compact
        @reading-click="emit('history', $event)"
      />
      <el-descriptions
        v-if="user"
        :title="`${title} · 大用户读数`"
        :column="2"
        border
        size="small"
      >
        <el-descriptions-item label="编号">{{
          showText(user.code)
        }}</el-descriptions-item>
        <el-descriptions-item label="地址">{{
          showText(user.address)
        }}</el-descriptions-item>
        <el-descriptions-item label="流量（m³/h）">{{
          showNumber(user.flow, 2)
        }}</el-descriptions-item>
        <el-descriptions-item label="累计流量（m³）">{{
          showNumber(user.totalFlow, 1)
        }}</el-descriptions-item>
        <el-descriptions-item label="压力（MPa）">{{
          showNumber(user.press, 3)
        }}</el-descriptions-item>
        <el-descriptions-item label="采集时间">{{
          showText(user.collectedAtText)
        }}</el-descriptions-item>
        <el-descriptions-item label="计量类型">{{
          showText(user.meterType)
        }}</el-descriptions-item>
        <el-descriptions-item label="口径">{{
          showText(user.meterKJ)
        }}</el-descriptions-item>
        <el-descriptions-item label="经纬度" :span="2">
          {{ showNumber(user.lng, 6) }} , {{ showNumber(user.lat, 6) }}
        </el-descriptions-item>
      </el-descriptions>
      <p v-if="user" class="monitor-panel__note">
        空值显示为「—」，其余按原值展示。
        <span v-if="loading">（正在刷新…）</span>
      </p>
    </L3State>
  </div>
</template>
