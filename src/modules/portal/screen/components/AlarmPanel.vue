<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { RawAlarmRow } from "@/api/alarm";
import { asText, formatMillis, readMillis } from "../overviewViewModel";
import { iconFor } from "../constants";
defineOptions({ name: "AlarmPanel" });
const props = defineProps<{
  alarms: readonly RawAlarmRow[];
  selectedCode: string | null;
  unavailable?: boolean;
}>();
const emit = defineEmits<{
  (e: "select", row: RawAlarmRow): void;
}>();
const collapsed = ref(true);
interface AlarmRowView {
  row: RawAlarmRow;
  key: string;
  code: string;
  title: string;
  item: string;
  bias: string;
  time: string;
  icon: ReturnType<typeof iconFor>;
}
const rows = computed<AlarmRowView[]>(() =>
  props.alarms.map((row, index) => {
    const value = Number(row?.alarmValue);
    const bias =
      Number.isFinite(value) && value !== 0
        ? `${value > 0 ? "↑上限" : "↓下限"} ${Math.abs(value).toFixed(2)}`
        : "偏差 —";
    const time = formatMillis(readMillis(row?.alarmTime));
    const item = asText(row?.alarmItem) || "报警项未知";
    return {
      row,
      key: `${asText(row?.alarmCode)}-${index}`,
      code: asText(row?.alarmCode),
      title: asText(row?.alarmName) || asText(row?.alarmCode) || "报警点",
      item,
      bias,
      time: time ? time.slice(5, 16) : "时刻未知",
      icon: iconFor(item)
    };
  })
);
const batchTime = computed(() => {
  const first = formatMillis(readMillis(props.alarms[0]?.alarmTime));
  return first ?? "批次时刻未知";
});
const loopRows = computed<AlarmRowView[]>(() => {
  const base = rows.value;
  if (!base.length) return [];
  const once: AlarmRowView[] = [];
  while (once.length < 8) once.push(...base);
  return [...once, ...once];
});
const MARQUEE_PX_PER_SEC = 72;
const trackRef = ref<HTMLElement | null>(null);
let observer: ResizeObserver | null = null;
let rafId = 0;
let offsetPx = 0;
let halfW = 0;
let lastTs = 0;
function measure() {
  const el = trackRef.value;
  if (!el) return;
  halfW = el.scrollWidth / 2;
}
function stopRaf() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  lastTs = 0;
}
function tick(ts: number) {
  const el = trackRef.value;
  if (!el) {
    rafId = 0;
    return;
  }
  if (!halfW) measure();
  if (!lastTs) lastTs = ts;
  const dtSec = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dtSec > 0.5) {
    rafId = requestAnimationFrame(tick);
    return;
  }
  if (halfW > 0) {
    offsetPx -= MARQUEE_PX_PER_SEC * dtSec;
    if (offsetPx <= -halfW) offsetPx += halfW;
    el.style.transform = `translate3d(${offsetPx.toFixed(2)}px, 0, 0)`;
  }
  rafId = requestAnimationFrame(tick);
}
function startRaf() {
  if (rafId || !trackRef.value) return;
  lastTs = 0;
  rafId = requestAnimationFrame(tick);
}
if (typeof ResizeObserver !== "undefined") {
  observer = new ResizeObserver(() => {
    requestAnimationFrame(measure);
  });
}
watch(trackRef, el => {
  observer?.disconnect();
  stopRaf();
  if (!el) return;
  offsetPx = 0;
  halfW = 0;
  el.style.transform = "translate3d(0, 0, 0)";
  observer?.observe(el);
  requestAnimationFrame(() => {
    measure();
    startRaf();
  });
});
function onVisibility() {
  if (document.hidden) stopRaf();
  else startRaf();
}
document.addEventListener("visibilitychange", onVisibility);
onBeforeUnmount(() => {
  observer?.disconnect();
  observer = null;
  stopRaf();
  document.removeEventListener("visibilitychange", onVisibility);
});
</script>

<template>
  <aside class="ov-alarm-panel" :class="{ collapsed }" aria-label="报警列表">
    <header class="ap-head">
      <span class="ap-dot" aria-hidden="true" />
      <h2>报警 · 最新批次</h2>
      <b>{{ alarms.length }}</b>
      <button
        type="button"
        class="ap-toggle"
        :aria-expanded="!collapsed"
        :aria-label="collapsed ? '展开报警列表' : '收起报警列表'"
        @click="collapsed = !collapsed"
      >
        {{ collapsed ? "▸" : "▾" }}
      </button>
    </header>

    <div
      v-if="collapsed"
      class="ap-marquee"
      role="button"
      tabindex="0"
      aria-label="报警滚动展示，点开查看完整列表"
      :aria-expanded="false"
      @click="collapsed = false"
      @keydown.enter="collapsed = false"
      @keydown.space.prevent="collapsed = false"
    >
      <div v-if="loopRows.length" ref="trackRef" class="ap-track">
        <span
          v-for="(item, index) in loopRows"
          :key="`mq-${item.key}-${index}`"
          class="ap-mq"
        >
          <i class="ap-mq-dot" aria-hidden="true" />
          <b>{{ item.title }}</b>
          <u>{{ item.item }}</u>
          <em>{{ item.time }}</em>
        </span>
      </div>
      <p v-else class="ap-mq-empty">
        {{
          unavailable ? "报警数据取不到（不是没有报警）" : "这一时刻没有报警行"
        }}
      </p>
    </div>

    <div v-else class="ap-body">
      <p class="ap-meta">批次 {{ batchTime }}</p>
      <ul v-if="rows.length" class="ap-list">
        <li v-for="item in rows" :key="item.key">
          <button
            type="button"
            class="ap-row"
            :class="{ sel: selectedCode === item.code }"
            :aria-label="`${item.title}，${item.item}，${item.bias}，${item.time}`"
            @click="emit('select', item.row)"
          >
            <svg
              class="ov-icon"
              viewBox="0 0 16 16"
              :style="{ color: item.icon.color }"
              aria-hidden="true"
            >
              <path :d="item.icon.path" />
            </svg>
            <span class="ap-main">
              <span class="ap-name">
                {{ item.title }}<u>{{ item.item }}</u>
              </span>
              <span class="ap-sub">{{ item.bias }} · {{ item.time }}</span>
            </span>
          </button>
        </li>
      </ul>
      <p v-else class="ap-empty">
        {{
          unavailable
            ? "报警数据取不到（不是没有报警）"
            : "这一时刻没有报警行（空态，不是故障）"
        }}
      </p>
    </div>
  </aside>
</template>
