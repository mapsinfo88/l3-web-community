<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch
} from "vue";
import { Marker } from "maplibre-gl";
import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import L3State from "@/components/L3State";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { routingHisTrack, type RoutingTrackRow } from "@/api/routingReport";
import { routingTrackHistory } from "@/api/flow";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { createBaseMap, type BaseMapHandle } from "@/shared/gis/map/createMap";
import { MAP_CENTER, MAP_START_ZOOM } from "@/shared/gis/map/extent";
import { loadBaseContext } from "@/shared/gis/layers/baseContext";
import {
  formatWireTime,
  normalizeTrackPoints,
  TRACK_BASE_LINE_COLOR,
  TRACK_HIGHLIGHT_COLOR,
  show,
  toTrackAnchors,
  trackColumns,
  trackStatusLabel,
  wireDate,
  type TrackAnchor,
  type TrackPoint
} from "./config";
defineOptions({ name: "RoutingHisTrack" });
const filters = reactive({ dateStart: "", dateEnd: "" });
const rows = ref<RoutingTrackRow[]>([]);
const total = ref(0);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const paging = reactive({ page: 1, pageSize: 20 });
let seq = 0;
let ctl: AbortController | null = null;
async function load() {
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await routingHisTrack(
    {
      dateStart: filters.dateStart || undefined,
      dateEnd: filters.dateEnd || undefined,
      pageNo: paging.page,
      pageSize: paging.pageSize
    },
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data.dataList;
  total.value = outcome.data.total;
  listView.value = toStateView(outcome, rows.value.length === 0);
}
function search() {
  paging.page = 1;
  void load();
}
function onPageChange(page: number) {
  paging.page = page;
  void load();
}
function onSizeChange(size: number) {
  paging.pageSize = size;
  paging.page = 1;
  void load();
}
const dialogVisible = ref(false);
const trackRow = ref<RoutingTrackRow | null>(null);
const points = ref<TrackPoint[]>([]);
const trackLoading = ref(false);
const trackError = ref("");
const playedIndex = ref(0);
const playing = ref(false);
let playTimer: number | null = null;
const anchors = computed(() => toTrackAnchors(points.value));
const drawable = computed(() => anchors.value.filter(item => item.placeable));
const skippedCount = computed(
  () => anchors.value.length - drawable.value.length
);
const playedAnchors = computed(() =>
  drawable.value.filter(item => item.index <= playedIndex.value)
);
const headAnchor = computed(
  () => playedAnchors.value[playedAnchors.value.length - 1] ?? null
);
const currentPoint = computed(() => points.value[playedIndex.value] ?? null);
function stopPlay() {
  if (playTimer !== null) {
    window.clearInterval(playTimer);
    playTimer = null;
  }
  playing.value = false;
}
function togglePlay() {
  if (playing.value) {
    stopPlay();
    return;
  }
  if (points.value.length < 2) return;
  if (playedIndex.value >= points.value.length - 1) playedIndex.value = 0;
  playing.value = true;
  playTimer = window.setInterval(() => {
    if (playedIndex.value >= points.value.length - 1) {
      stopPlay();
      return;
    }
    playedIndex.value += 1;
  }, 260);
}
async function openTrack(row: RoutingTrackRow) {
  stopPlay();
  trackRow.value = row;
  points.value = [];
  trackError.value = "";
  playedIndex.value = 0;
  dialogVisible.value = true;
  if (!row.taskId && !row.userName) {
    trackError.value = "该行没有 taskId 和登录名，无法取轨迹点";
    return;
  }
  trackLoading.value = true;
  const outcome = await routingTrackHistory({
    taskId: row.taskId ?? undefined,
    userName: row.userName ?? undefined,
    dateStart: filters.dateStart || undefined,
    dateEnd: filters.dateEnd || undefined
  });
  trackLoading.value = false;
  if (isFailure(outcome)) {
    trackError.value = outcome.message;
    return;
  }
  points.value = normalizeTrackPoints(outcome.data);
  playedIndex.value = Math.max(points.value.length - 1, 0);
  if (points.value.length === 0) {
    trackError.value = "该任务没有可绘制的轨迹点（X/Y 为空或全缺）";
    return;
  }
  await nextTick();
  void mountMap();
}
function closeTrack() {
  stopPlay();
  dialogVisible.value = false;
}
const SOURCE_FULL = "routing-track-full";
const SOURCE_PLAYED = "routing-track-played";
const LAYER_FULL = "routing-track-full-line";
const LAYER_PLAYED = "routing-track-played-line";
const mapEl = ref<HTMLDivElement>();
const mapReady = ref(false);
let handle: BaseMapHandle | null = null;
let mapCtl: AbortController | null = null;
let headMarker: Marker | null = null;
function lineOf(list: TrackAnchor[]) {
  return {
    type: "Feature" as const,
    properties: {},
    geometry: {
      type: "LineString" as const,
      coordinates:
        list.length >= 2
          ? list.map(item => [item.lng, item.lat] as [number, number])
          : []
    }
  };
}
function syncTrack(): void {
  const map = handle?.map;
  if (!map || !mapReady.value) return;
  (map.getSource(SOURCE_FULL) as GeoJSONSource | undefined)?.setData(
    lineOf(drawable.value)
  );
  (map.getSource(SOURCE_PLAYED) as GeoJSONSource | undefined)?.setData(
    lineOf(playedAnchors.value)
  );
  const head = headAnchor.value;
  if (!headMarker) return;
  headMarker.getElement().style.visibility = head ? "visible" : "hidden";
  if (head) headMarker.setLngLat([head.lng, head.lat]);
}
function fitTrack(): void {
  const map = handle?.map;
  if (!map || !mapReady.value) return;
  const list = drawable.value;
  if (list.length === 0) return;
  if (list.length === 1) {
    map.jumpTo({ center: [list[0].lng, list[0].lat], zoom: 16 });
    return;
  }
  const lngs = list.map(item => item.lng);
  const lats = list.map(item => item.lat);
  map.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)]
    ],
    { padding: 56, maxZoom: 18, duration: 0 }
  );
}
async function mountMap(): Promise<void> {
  const host = mapEl.value;
  if (!host || handle || !dialogVisible.value) return;
  mapCtl = new AbortController();
  handle = createBaseMap(host, {
    center: MAP_CENTER,
    zoom: MAP_START_ZOOM,
    onReady: (map: LibreMap) => {
      mapReady.value = true;
      map.addSource(SOURCE_FULL, {
        type: "geojson",
        data: lineOf(drawable.value)
      });
      map.addLayer({
        id: LAYER_FULL,
        type: "line",
        source: SOURCE_FULL,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": TRACK_BASE_LINE_COLOR,
          "line-width": 2.5,
          "line-opacity": 0.45
        }
      });
      map.addSource(SOURCE_PLAYED, {
        type: "geojson",
        data: lineOf(playedAnchors.value)
      });
      map.addLayer({
        id: LAYER_PLAYED,
        type: "line",
        source: SOURCE_PLAYED,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": TRACK_HIGHLIGHT_COLOR, "line-width": 4 }
      });
      const head = document.createElement("div");
      head.className = "routing-track__head";
      headMarker = new Marker({ element: head, anchor: "center" })
        .setLngLat([MAP_CENTER[0], MAP_CENTER[1]])
        .addTo(map);
      syncTrack();
      fitTrack();
      void loadBaseContext(map, mapCtl.signal);
    }
  });
  await nextTick();
  handle?.map.resize();
}
function disposeMap(): void {
  mapCtl?.abort();
  mapCtl = null;
  headMarker?.remove();
  headMarker = null;
  handle?.dispose();
  handle = null;
  mapReady.value = false;
}
watch([playedIndex, drawable, mapReady], syncTrack);
onMounted(() => {
  void load();
});
onBeforeUnmount(() => {
  stopPlay();
  ctl?.abort();
  disposeMap();
});
</script>

<template>
  <div class="routing-track">
    <div class="routing-track__bar">
      <el-date-picker
        v-model="filters.dateStart"
        placeholder="起始日期"
        type="date"
        value-format="YYYY-MM-DD"
      />
      <span class="routing-track__sep">至</span>
      <el-date-picker
        v-model="filters.dateEnd"
        placeholder="结束日期"
        type="date"
        value-format="YYYY-MM-DD"
      />
      <el-button :loading="loading" type="primary" @click="search"
        >查询</el-button
      >
      <el-button :loading="loading" @click="load">刷新</el-button>
    </div>

    <L3State
      :view="listView"
      min-height="240px"
      show-slot-on-empty
      @retry="load"
    >
      <el-table :data="rows" border row-key="taskId" size="small">
        <el-table-column
          v-for="column in trackColumns"
          :key="column.key"
          :label="column.label"
          :width="column.width"
        >
          <template #default="{ row }">
            <template v-if="column.key === 'realName'">
              <div>{{ show(row.realName) }}</div>
              <div class="routing-track__sub">{{ show(row.userName) }}</div>
            </template>
            <template v-else-if="column.key === 'taskStart'">
              {{ wireDate(row.taskStart) }}
            </template>
            <template v-else-if="column.key === 'planStart'">
              {{ formatWireTime(row.planStart) }}
            </template>
            <template v-else-if="column.key === 'planEnd'">
              {{ formatWireTime(row.planEnd) }}
            </template>
            <template v-else-if="column.key === 'taskStatus'">
              {{ trackStatusLabel(row.taskStatus) }}
            </template>
            <template v-else>{{ show(row[column.key]) }}</template>
          </template>
        </el-table-column>
        <el-table-column label="轨迹回放" width="100">
          <template #default="{ row }">
            <el-button link size="small" type="primary" @click="openTrack(row)"
              >查看轨迹</el-button
            >
          </template>
        </el-table-column>
      </el-table>

      <div class="routing-track__pager">
        <PagerBar
          :page-no="paging.page"
          :page-size="paging.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
    </L3State>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      :title="`轨迹回放 — ${trackRow?.realName || trackRow?.userName || ''}`"
      class="routing-track__dialog l3-dialog"
      top="6vh"
      width="min(1120px, 96vw)"
      @closed="disposeMap"
    >
      <div v-if="trackLoading" class="routing-track__hint">轨迹点加载中…</div>
      <el-alert
        v-else-if="trackError"
        :closable="false"
        :title="trackError"
        type="warning"
      />
      <template v-else>
        <div class="routing-track__map-wrap">
          <div ref="mapEl" class="routing-track__map" />
          <div class="routing-track__map-tools">
            <el-button
              :disabled="drawable.length === 0"
              size="small"
              @click="fitTrack"
              >回到轨迹范围</el-button
            >
          </div>
          <div class="routing-track__counter">
            <span>第 {{ playedIndex + 1 }} / {{ points.length }} 点</span>
            <span v-if="currentPoint?.time">{{ currentPoint.time }}</span>
            <span v-if="skippedCount > 0" class="is-warning"
              >{{ skippedCount }} 点坐标越界未上图</span
            >
          </div>
        </div>

        <div class="routing-track__controls">
          <el-button
            :disabled="points.length < 2"
            size="small"
            @click="togglePlay"
            >{{ playing ? "暂停" : "播放" }}</el-button
          >
          <el-button size="small" @click="playedIndex = 0">回到起点</el-button>
          <el-slider
            v-model="playedIndex"
            :disabled="points.length < 2"
            :max="Math.max(points.length - 1, 0)"
            style="flex: 1"
          />
        </div>

        <el-table :data="points" border height="180" size="small">
          <el-table-column label="#" type="index" width="60" />
          <el-table-column label="时间" min-width="180">
            <template #default="{ row }">{{ show(row.time) }}</template>
          </el-table-column>
          <el-table-column label="X（米）" min-width="130">
            <template #default="{ row }">{{ show(row.x) }}</template>
          </el-table-column>
          <el-table-column label="Y（米）" min-width="130">
            <template #default="{ row }">{{ show(row.y) }}</template>
          </el-table-column>
        </el-table>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.routing-track {
  padding: 12px 16px;
}

.routing-track__hint,
.routing-track__sub,
.routing-track__sep {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.routing-track__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.routing-track__pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.routing-track__map-wrap {
  position: relative;
}

.routing-track__map {
  background: var(--l3-map-bg);
  border-radius: 6px;
  height: clamp(320px, 46vh, 520px);
  overflow: hidden;
}

.routing-track__map-tools {
  display: flex;
  gap: 6px;
  left: 10px;
  position: absolute;
  top: 10px;
  z-index: 5;
}

.routing-track__counter {
  align-items: center;
  background: rgb(11 16 32 / 78%);
  border: 1px solid rgb(93 139 216 / 45%);
  border-radius: 4px;
  bottom: 10px;
  color: var(--l3-map-text);
  display: flex;
  font-size: 12px;
  gap: 10px;
  left: 10px;
  line-height: 18px;
  padding: 2px 8px;
  position: absolute;
  z-index: 5;

  .is-warning {
    color: var(--el-color-warning);
  }
}

.routing-track__controls {
  align-items: center;
  display: flex;
  gap: 12px;
  margin: 12px 0;
}

.routing-track__map :deep(.routing-track__head) {
  background: var(--el-color-danger);
  border: 2px solid var(--l3-map-marker);
  border-radius: 50%;
  box-shadow: 0 0 0 4px rgb(245 108 108 / 38%);
  height: 12px;
  width: 12px;
}
</style>
