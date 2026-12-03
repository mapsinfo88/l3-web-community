<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import {
  selectCompStationSeries,
  selectPressPointSeries,
  selectWorksTwoSeries
} from "@/api/monitor";
import { isFailure } from "@/api/adapters/envelope";
import {
  emptyText,
  historyWindow,
  planTrendCalls,
  parseSeries,
  toTrendLines,
  trendSummary,
  type HistoryWindow,
  type TrendEmptyReason,
  type TrendSeries
} from "../trendSeries";
import type { HeroView } from "../types";
defineOptions({ name: "TrendDrawer" });
const props = defineProps<{
  hero: HeroView | null;
  anchor: number | null;
  open: boolean;
}>();
const emit = defineEmits<{
  (e: "toggle"): void;
  (e: "close"): void;
}>();
const canvasRef = ref<HTMLCanvasElement | null>(null);
const series = ref<TrendSeries[]>([]);
const windowRange = ref<HistoryWindow | null>(null);
const empty = ref<TrendEmptyReason>("guide");
const loading = ref(false);
let controller: AbortController | null = null;
const title = computed(() =>
  props.hero ? `${props.hero.type} ${props.hero.name}` : "24 h 过程曲线"
);
const subtitle = computed(() =>
  props.hero ? `${props.hero.code} · 24 h · 无单位` : "点常显标签查看"
);
const summary = computed(() =>
  trendSummary(props.hero, series.value, windowRange.value)
);
const emptyMessage = computed(() =>
  emptyText(empty.value, props.hero?.name ?? "")
);
const legendText = computed(() => {
  const first = series.value[0];
  if (!first || !windowRange.value) return "";
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  return `${fmt(windowRange.value.start)}→${fmt(windowRange.value.end)} · 每条按自身极差归一`;
});
function paint() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const width = canvas.clientWidth || 480;
  const height = canvas.clientHeight || 220;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(96,150,196,.16)";
  ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k += 1) {
    const y = 4 + ((height - 14) * k) / 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(96,150,196,.10)";
  for (let k = 1; k <= 4; k += 1) {
    const x = 2 + ((width - 4) * k) / 5;
    ctx.beginPath();
    ctx.moveTo(x, 2);
    ctx.lineTo(x, height - 10);
    ctx.stroke();
  }
  if (series.value.length > 0) {
    const lines = toTrendLines(series.value, windowRange.value, width, height);
    for (const line of lines) {
      if (line.points.length === 0) continue;
      ctx.beginPath();
      line.points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point[0], point[1]);
        else ctx.lineTo(point[0], point[1]);
      });
      ctx.strokeStyle = line.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.9;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const last = line.points[line.points.length - 1];
      const first = line.points[0];
      ctx.lineTo(last[0], height - 10);
      ctx.lineTo(first[0], height - 10);
      ctx.closePath();
      ctx.fillStyle = line.color;
      ctx.globalAlpha = 0.1;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.fillStyle = "#7a8da6";
  ctx.font = "11px ui-monospace,Consolas,monospace";
  ctx.fillText("起", 2, height - 1);
  if (windowRange.value)
    ctx.fillText(
      new Date(windowRange.value.end).toLocaleTimeString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }),
      width - 42,
      height - 1
    );
}
async function load() {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  const hero = props.hero;
  if (!hero) {
    series.value = [];
    windowRange.value = null;
    empty.value = "guide";
    return;
  }
  const range = historyWindow(props.anchor);
  windowRange.value = range;
  if (!range) {
    series.value = [];
    empty.value = "no-anchor";
    return;
  }
  const calls = planTrendCalls(hero);
  if (calls.length === 0) {
    series.value = [];
    empty.value = "no-history";
    return;
  }
  loading.value = true;
  empty.value = "guide";
  try {
    const base = {
      code: hero.code,
      startTime: range.startTime,
      endTime: range.endTime
    };
    const groups = await Promise.all(
      calls.map(async call => {
        if (call.kind === "works") {
          const outcome = await selectWorksTwoSeries(
            {
              ...base,
              twoFieldName: "outWaterPress,outInstantFlow"
            },
            signal
          );
          if (isFailure(outcome)) throw new Error(outcome.message);
          return [
            { label: "出水压力", points: parseSeries(outcome.data?.data0) },
            { label: "瞬时流量", points: parseSeries(outcome.data?.data1) }
          ] as TrendSeries[];
        }
        if (call.kind === "press") {
          const outcome = await selectPressPointSeries(base, signal);
          if (isFailure(outcome)) throw new Error(outcome.message);
          return [
            { label: call.label, points: parseSeries(outcome.data?.press) }
          ] as TrendSeries[];
        }
        const outcome = await selectCompStationSeries(
          {
            ...base,
            fieldName: call.fieldName,
            paraIndex: call.paraIndex
          },
          signal
        );
        if (isFailure(outcome)) throw new Error(outcome.message);
        return [
          { label: call.label, points: parseSeries(outcome.data?.datas) }
        ] as TrendSeries[];
      })
    );
    if (signal.aborted) return;
    const flattened = groups.flat().filter(item => item.points.length > 0);
    series.value = flattened;
    empty.value = flattened.length === 0 ? "no-history" : "guide";
    await nextTick();
    paint();
  } catch (error) {
    if (signal.aborted) return;
    series.value = [];
    empty.value = "request-failed";
    void error;
  } finally {
    if (!signal.aborted) loading.value = false;
  }
}
watch(
  () => [props.hero, props.anchor],
  () => void load(),
  { immediate: true }
);
watch(
  () => props.open,
  async isOpen => {
    if (isOpen) {
      await nextTick();
      paint();
    }
  }
);
watch(
  () => series.value,
  () => void nextTick(paint),
  { flush: "post" }
);
function onResize() {
  if (props.open) void nextTick(paint);
}
onMounted(() => window.addEventListener("resize", onResize));
let roFrame = 0;
const ro = new ResizeObserver(() => {
  cancelAnimationFrame(roFrame);
  roFrame = requestAnimationFrame(() => {
    if (props.open) paint();
  });
});
onMounted(() => {
  if (canvasRef.value) ro.observe(canvasRef.value);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(roFrame);
  ro.disconnect();
  window.removeEventListener("resize", onResize);
  controller?.abort();
});
</script>

<template>
  <aside class="ov-drawer" :class="{ open }" aria-label="24 小时过程曲线抽屉">
    <button
      class="dh"
      type="button"
      :aria-expanded="open"
      @click="emit('toggle')"
    >
      <span class="t">{{ title }}</span>
      <span class="s">{{ subtitle }}</span>
      <span class="cv">▾</span>
      <span
        class="x"
        role="button"
        tabindex="0"
        aria-label="关闭抽屉"
        @click.stop="emit('close')"
        @keydown.enter.stop="emit('close')"
        @keydown.space.stop.prevent="emit('close')"
        >✕</span
      >
    </button>

    <div class="db">
      <canvas ref="canvasRef" aria-hidden="true" />
      <div v-if="series.length > 0" class="lg">
        <span v-for="item in series" :key="item.label">
          <i :style="{ background: '#39d7ff' }" />{{ item.label }}
        </span>
        <em>{{ legendText }}</em>
      </div>

      <p v-if="series.length === 0" class="empty">
        <b>{{ emptyMessage }}</b>
      </p>

      <p class="state" aria-live="polite">
        {{ loading ? "正在读取 24 h 历史…" : summary }}
      </p>
    </div>
  </aside>
</template>
