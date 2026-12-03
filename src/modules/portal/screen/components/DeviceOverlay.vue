<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Map as LibreMap } from "maplibre-gl";
import type { RawAlarmRow } from "@/api/alarm";
import {
  asText,
  clusterScreenPoints,
  type ScreenCluster
} from "../overviewViewModel";
import { iconFor, markerFor, type MarkerIcon } from "../constants";
import type { TagAnchor } from "../types";
import { layoutLabels, type Rect } from "../map/labelLayout";
import type { DevicePoint, HeroView, OverviewViewModel } from "../types";
defineOptions({ name: "DeviceOverlay" });
const props = defineProps<{
  map: LibreMap | null;
  model: OverviewViewModel;
  alarms: readonly RawAlarmRow[];
  selectedCode: string | null;
  safe: readonly Rect[];
  stageSize: {
    w: number;
    h: number;
  };
  visible: boolean;
  selectedAlarmCode: string | null;
}>();
const emit = defineEmits<{
  (e: "select-hero", hero: HeroView, anchor?: TagAnchor): void;
  (e: "select-cluster", items: DevicePoint[], anchor?: TagAnchor): void;
  (e: "select-alarm", row: RawAlarmRow, anchor?: TagAnchor): void;
  (e: "hidden-change", count: number): void;
}>();
function anchorOf(event: MouseEvent): TagAnchor | undefined {
  const el = event.currentTarget as HTMLElement | null;
  const layer = el?.closest(".ov-device-layer");
  if (!el || !(layer instanceof HTMLElement)) return undefined;
  const tag = el.getBoundingClientRect();
  const base = layer.getBoundingClientRect();
  return {
    x: tag.right - base.left,
    y: tag.bottom - base.top,
    code: el.dataset.code ?? ""
  };
}
const measureRef = ref<HTMLElement | null>(null);
const placements = ref<
  Array<{
    x: number;
    y: number;
  } | null>
>([]);
const clusters = ref<ScreenCluster<DevicePoint>[]>([]);
interface AlarmGroup {
  key: string;
  code: string;
  x: number;
  y: number;
  rows: RawAlarmRow[];
  icon: MarkerIcon;
}
const alarmGroups = ref<AlarmGroup[]>([]);
const heroPlacements = ref<
  Array<{
    x: number;
    y: number;
  } | null>
>([]);
const heroAnchors = ref<
  Array<{
    x: number;
    y: number;
  }>
>([]);
const heroSizes = ref<
  Array<{
    w: number;
    h: number;
  }>
>([]);
const miniPlacements = ref<
  Array<{
    x: number;
    y: number;
  } | null>
>([]);
const singleIndexes = ref<number[]>([]);
const hiddenCount = ref(0);
const moving = ref(false);
const reducedMotion = ref(false);
let frame = 0;
let attached: LibreMap | null = null;
const HERO_W = 120;
const HERO_H = 34;
const MINI_W = 104;
const MINI_H = 34;
const ALARM_ICON_VIEWBOX = "0 0 24 24";
function project(map: LibreMap, lon: number, lat: number) {
  return map.project([lon, lat]);
}
function recompute() {
  const map = props.map;
  if (!map || !props.visible) return;
  const size = props.stageSize;
  const coordByCode = new Map<
    string,
    {
      lon: number;
      lat: number;
    }
  >();
  for (const item of [...props.model.heroes, ...props.model.clustered])
    coordByCode.set(item.code, { lon: item.lon, lat: item.lat });
  const groups = new Map<string, AlarmGroup>();
  for (const row of props.alarms) {
    const code = asText(row?.alarmCode);
    const coord = coordByCode.get(code);
    if (!code || !coord) continue;
    const p = project(map, coord.lon, coord.lat);
    const existing = groups.get(code);
    if (existing) {
      existing.rows.push(row);
    } else {
      groups.set(code, {
        key: code,
        code,
        x: p.x,
        y: p.y,
        rows: [row],
        icon: iconFor(asText(row?.alarmItem) || asText(row?.alarmName))
      });
    }
  }
  const alarmList = [...groups.values()];
  alarmGroups.value = alarmList;
  const scatter = map.getZoom() >= 14;
  const screenPoints = props.model.clustered.map(point => {
    const p = project(map, point.lon, point.lat);
    return { x: p.x, y: p.y, item: point };
  });
  const allClusters = clusterScreenPoints(screenPoints, 56, scatter);
  clusters.value = allClusters;
  const indexes: number[] = [];
  const miniCandidates: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    anchorX: number;
    anchorY: number;
  }> = [];
  allClusters.forEach((cluster, index) => {
    if (cluster.items.length !== 1) {
      indexes[index] = -1;
      return;
    }
    indexes[index] = miniCandidates.length;
    miniCandidates.push({
      x: cluster.x,
      y: cluster.y,
      w: MINI_W,
      h: MINI_H,
      anchorX: cluster.x,
      anchorY: cluster.y
    });
  });
  singleIndexes.value = indexes;
  const measured = measureRef.value
    ? Array.from(measureRef.value.querySelectorAll<HTMLElement>(".ov-hero"))
    : [];
  const heroCandidates = props.model.heroes.map((hero, index) => {
    const p = project(map, hero.lon, hero.lat);
    const node = measured[index];
    return {
      x: p.x,
      y: p.y,
      w: node?.offsetWidth || HERO_W,
      h: node?.offsetHeight || HERO_H,
      anchorX: p.x,
      anchorY: p.y
    };
  });
  const placed = layoutLabels(
    [...heroCandidates, ...miniCandidates],
    props.safe,
    { w: size.w, h: size.h }
  );
  heroPlacements.value = placed.slice(0, heroCandidates.length);
  miniPlacements.value = placed.slice(heroCandidates.length);
  heroAnchors.value = heroCandidates.map(c => ({ x: c.anchorX, y: c.anchorY }));
  heroSizes.value = heroCandidates.map(c => ({ w: c.w, h: c.h }));
  hiddenCount.value = heroPlacements.value.filter(item => item === null).length;
  emit("hidden-change", hiddenCount.value);
}
function schedule() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    recompute();
  });
}
function onMoveStart() {
  moving.value = true;
}
function onMoveEnd() {
  moving.value = false;
  schedule();
}
function attach(map: LibreMap) {
  if (attached === map) return;
  detach();
  attached = map;
  map.on("move", schedule);
  map.on("resize", schedule);
  map.on("movestart", onMoveStart);
  map.on("moveend", onMoveEnd);
  schedule();
}
function detach() {
  if (!attached) return;
  attached.off("move", schedule);
  attached.off("resize", schedule);
  attached.off("movestart", onMoveStart);
  attached.off("moveend", onMoveEnd);
  attached = null;
}
onMounted(() => {
  reducedMotion.value = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  if (props.map) attach(props.map);
});
watch(
  () => props.map,
  map => (map ? attach(map) : detach())
);
watch(
  () => [props.model, props.alarms, props.safe, props.stageSize, props.visible],
  () => schedule(),
  { deep: true, flush: "post" }
);
onBeforeUnmount(() => {
  detach();
  if (frame) cancelAnimationFrame(frame);
});
function fmt(value: number | null): string {
  return value === null ? "—" : value.toFixed(2);
}
function labelValue(value: number | null): string {
  return value === null ? "0" : fmt(value);
}
function isWell(type: string): boolean {
  return type.includes("水源井");
}
function isMonitor(type: string): boolean {
  return type.includes("监测点") || type.includes("测压点");
}
const heroViews = computed(() =>
  props.model.heroes.map((hero, index) => ({
    hero,
    icon: iconFor(hero.type),
    pos: heroPlacements.value[index] ?? null,
    anchor: heroAnchors.value[index] ?? null,
    size: heroSizes.value[index] ?? { w: HERO_W, h: HERO_H }
  }))
);
const alarmViews = computed(() => alarmGroups.value.map(group => ({ group })));
const clusterViews = computed(() =>
  clusters.value.map((cluster, index) => {
    const single = cluster.items.length === 1;
    const miniIndex = singleIndexes.value[index] ?? -1;
    return {
      cluster,
      single,
      pos: miniIndex >= 0 ? (miniPlacements.value[miniIndex] ?? null) : null
    };
  })
);
const deviceMarkers = computed(() => {
  const out: Array<{
    key: string;
    x: number;
    y: number;
    src: string;
    title: string;
  }> = [];
  props.model.heroes.forEach((hero, index) => {
    const anchor = heroAnchors.value[index];
    const src = markerFor(hero.type);
    if (anchor && src)
      out.push({
        key: `hm-${hero.code}`,
        x: anchor.x,
        y: anchor.y,
        src,
        title: `${hero.type} ${hero.name}`
      });
  });
  clusters.value.forEach((cluster, index) => {
    if (cluster.items.length !== 1) return;
    const item = cluster.items[0];
    const src = markerFor(item.type);
    if (!src) return;
    out.push({
      key: `cm-${index}-${item.code}`,
      x: cluster.x,
      y: cluster.y,
      src,
      title: `${item.type} ${item.name}`
    });
  });
  return out;
});
const leaders = computed(() => {
  const out: Array<{
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }> = [];
  const push = (
    key: string,
    cx: number,
    cy: number,
    ax: number,
    ay: number
  ) => {
    const dx = ax - cx;
    const dy = ay - cy;
    const len = Math.hypot(dx, dy);
    if (len < 24) return;
    const t = (len - 9) / len;
    out.push({ key, x1: cx, y1: cy, x2: cx + dx * t, y2: cy + dy * t });
  };
  heroViews.value.forEach(item => {
    if (!item.pos || !item.anchor) return;
    push(
      `lh-${item.hero.code}`,
      item.pos.x + item.size.w / 2,
      item.pos.y + item.size.h / 2,
      item.anchor.x,
      item.anchor.y
    );
  });
  clusterViews.value.forEach((view, index) => {
    if (!view.single || !view.pos) return;
    push(
      `lc-${index}`,
      view.pos.x + MINI_W / 2,
      view.pos.y + MINI_H / 2,
      view.cluster.x,
      view.cluster.y
    );
  });
  return out;
});
const alarmTitle = (row: RawAlarmRow) =>
  asText(row?.alarmName) ||
  asText(row?.alarmItem) ||
  asText(row?.alarmCode) ||
  "报警点";
function onAlarmTag(group: AlarmGroup, event: MouseEvent) {
  emit("select-alarm", group.rows[0], anchorOf(event));
}
const heroLabel = (hero: HeroView) =>
  `${hero.type} ${hero.name}，${hero.code}，${hero.fieldLabel}:${labelValue(hero.value)}${hero.fallback ? "（最近有效值）" : ""}${hero.valueDate ? `，读数时刻 ${hero.valueDate}` : ""}`;
const clusterLabel = (cluster: ScreenCluster<DevicePoint>) => {
  if (cluster.items.length !== 1)
    return `聚合点，${cluster.items.length} 台设备`;
  const item = cluster.items[0];
  return `${item.type} ${item.name}，${item.code}，${item.fieldLabel}:${labelValue(item.value)}`;
};
</script>

<template>
  <div ref="measureRef" class="ov-hero-measure" aria-hidden="true" inert>
    <button
      v-for="hero in model.heroes"
      :key="hero.code"
      class="ov-hero"
      :class="{
        sel: selectedCode === hero.code,
        empty: !hero.hasReading,
        mp: isMonitor(hero.type)
      }"
      type="button"
      tabindex="-1"
    >
      <span class="hn">
        <svg
          class="ov-icon"
          viewBox="0 0 16 16"
          :style="{ color: iconFor(hero.type).color }"
          aria-hidden="true"
        >
          <path :d="iconFor(hero.type).path" />
        </svg>
        {{ hero.name
        }}<u>{{ hero.name === hero.type ? hero.code : hero.type }}</u></span
      >
      <span class="hv"
        >{{ hero.fieldLabel }}:<b>{{ labelValue(hero.value) }}</b></span
      >
      <span v-if="hero.fallback" class="stale fallback">
        最近值 · {{ hero.valueDate }}
      </span>
      <span v-if="hero.stale" class="stale"> 陈旧 · {{ hero.valueDate }} </span>
    </button>
  </div>

  <div v-if="visible && !moving" class="ov-device-layer">
    <svg
      class="ov-leaders"
      :width="stageSize.w"
      :height="stageSize.h"
      aria-hidden="true"
    >
      <defs>
        <marker
          id="ov-leader-arrow"
          viewBox="0 0 8 8"
          refX="6"
          refY="4"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M1 1 L7 4 L1 7 Z" fill="var(--ov-cy)" opacity="0.85" />
        </marker>
      </defs>
      <line
        v-for="line in leaders"
        :key="line.key"
        :x1="line.x1"
        :y1="line.y1"
        :x2="line.x2"
        :y2="line.y2"
        marker-end="url(#ov-leader-arrow)"
      />
    </svg>

    <img
      v-for="marker in deviceMarkers"
      :key="marker.key"
      class="ov-device-marker"
      :src="marker.src"
      :alt="marker.title"
      :title="marker.title"
      :style="{ left: `${marker.x}px`, top: `${marker.y}px` }"
      width="16"
      height="16"
    />

    <template v-for="(view, index) in clusterViews" :key="`c-${index}`">
      <button
        v-if="view.single && view.pos"
        class="ov-mini-tag"
        :class="{
          empty: view.cluster.items[0].value === null,
          well: isWell(view.cluster.items[0].type),
          mp: isMonitor(view.cluster.items[0].type)
        }"
        type="button"
        :aria-label="clusterLabel(view.cluster)"
        :data-code="view.cluster.items[0].code"
        :style="{ left: `${view.pos.x}px`, top: `${view.pos.y}px` }"
        @click="emit('select-cluster', view.cluster.items, anchorOf($event))"
      >
        <span class="mn">{{
          isWell(view.cluster.items[0].type)
            ? `${view.cluster.items[0].type} ${view.cluster.items[0].name}`
            : view.cluster.items[0].name
        }}</span>
        <b class="mv"
          >{{ view.cluster.items[0].fieldLabel }}:{{
            labelValue(view.cluster.items[0].value)
          }}</b
        >
      </button>
      <button
        v-else
        class="ov-bubble"
        :class="{ dot: view.single }"
        type="button"
        :aria-label="clusterLabel(view.cluster)"
        :data-code="view.cluster.items[0].code"
        :style="{
          left: `${view.cluster.x}px`,
          top: `${view.cluster.y}px`
        }"
        @click="emit('select-cluster', view.cluster.items, anchorOf($event))"
      >
        <svg class="bb" viewBox="0 0 34 44" aria-hidden="true">
          <defs>
            <linearGradient :id="`bbg-${index}`" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#2b7c9c" stop-opacity="0.94" />
              <stop offset="1" stop-color="#12334a" stop-opacity="0.96" />
            </linearGradient>
          </defs>
          <path
            class="bb-body"
            :fill="`url(#bbg-${index})`"
            d="M17 43C11 33.4 3.5 26.4 3.5 18.5a13.5 13.5 0 1 1 27 0C30.5 26.4 23 33.4 17 43Z"
          />
          <ellipse
            class="bb-gloss"
            cx="12.6"
            cy="11.6"
            rx="5.2"
            ry="4"
            transform="rotate(-24 12.6 11.6)"
          />
        </svg>
        <span v-if="!view.single" class="bc">{{
          view.cluster.items.length
        }}</span>
      </button>
    </template>

    <button
      v-for="item in alarmViews"
      :key="`a-${item.group.key}`"
      class="ov-alarm-marker"
      :class="{
        sel: selectedAlarmCode === item.group.code,
        pulse: !reducedMotion
      }"
      type="button"
      :aria-label="`报警批次命中：${alarmTitle(item.group.rows[0])}，共 ${item.group.rows.length} 条`"
      :data-code="item.group.code"
      :style="{ left: `${item.group.x}px`, top: `${item.group.y}px` }"
      @click="onAlarmTag(item.group, $event)"
    >
      <svg
        class="ov-alarm-ico"
        :viewBox="ALARM_ICON_VIEWBOX"
        focusable="false"
        aria-hidden="true"
      >
        <path class="ico-body" d="M12 4 20.7 19.5H3.3Z" />
        <path class="ico-shade" d="M12 4 20.7 19.5H12Z" />
        <path class="ico-edge" d="M12 4 20.7 19.5H3.3Z" />
        <rect
          class="ico-mark"
          x="11.02"
          y="8.5"
          width="1.96"
          height="6.2"
          rx="0.98"
        />
        <circle class="ico-mark" cx="12" cy="17.1" r="1.18" />
      </svg>
      <span v-if="item.group.rows.length > 1" class="an">
        {{ item.group.rows.length }}
      </span>
    </button>

    <template v-for="item in heroViews" :key="item.hero.code">
      <button
        v-if="item.pos"
        class="ov-hero"
        :class="{
          sel: selectedCode === item.hero.code,
          empty: !item.hero.hasReading,
          mp: isMonitor(item.hero.type)
        }"
        type="button"
        :aria-label="heroLabel(item.hero)"
        :data-code="item.hero.code"
        :style="{
          left: `${item.pos?.x ?? 0}px`,
          top: `${item.pos?.y ?? 0}px`,
          '--ov-hero-accent': item.icon.color
        }"
        @click="emit('select-hero', item.hero, anchorOf($event))"
      >
        <span class="hn">
          <svg
            class="ov-icon"
            viewBox="0 0 16 16"
            :style="{ color: item.icon.color }"
            aria-hidden="true"
          >
            <path :d="item.icon.path" />
          </svg>
          {{ item.hero.name
          }}<u>{{
            item.hero.name === item.hero.type ? item.hero.code : item.hero.type
          }}</u></span
        >
        <span class="hv"
          >{{ item.hero.fieldLabel }}:<b>{{
            labelValue(item.hero.value)
          }}</b></span
        >
        <span v-if="item.hero.fallback" class="stale fallback">
          最近值 · {{ item.hero.valueDate }}
        </span>
        <span v-if="item.hero.stale" class="stale">
          陈旧 · {{ item.hero.valueDate }}
        </span>
      </button>
    </template>
  </div>
</template>
