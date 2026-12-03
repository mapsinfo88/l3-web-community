<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import { ElMessage } from "element-plus";
import { Marker } from "maplibre-gl";
import type { Map as LibreMap } from "maplibre-gl";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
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
  formatMeters,
  loadMonitorInspectors,
  loadMonitorPositions,
  positionKey,
  show,
  toAnchors,
  type InspectorAnchor,
  type InspectorPosition,
  type MonitorInspector
} from "./config";
import { ROUTING_LABEL_DOMAIN } from "../status";
defineOptions({ name: "RoutingMonitor" });
const POLL_MS = 30000;
const inspectors = ref<MonitorInspector[]>([]);
const inspectorError = ref("");
const inspectorLoading = ref(false);
const positions = ref<InspectorPosition[]>([]);
const view = ref<StateView>(loadingView());
const positionError = ref("");
const loading = ref(false);
const lastUpdated = ref("");
const selected = ref("");
const autoRefresh = ref(true);
let seq = 0;
let inspectorSeq = 0;
let timer: number | null = null;
const ctl = new AbortController();
const anchors = computed(() => toAnchors(positions.value));
const placeableAnchors = computed(() => anchors.value.filter(a => a.placeable));
const unplacedCount = computed(
  () => anchors.value.length - placeableAnchors.value.length
);
const unplacedAccounts = computed(
  () => new Set(anchors.value.filter(a => !a.placeable).map(a => a.account))
);
const busy = computed(() => loading.value || inspectorLoading.value);
const positionAccounts = computed(
  () => new Set(positions.value.map(item => item.account).filter(Boolean))
);
const selectedPosition = computed(
  () =>
    positions.value.find(
      item => item.account !== "" && item.account === selected.value
    ) ?? null
);
const selectedInspector = computed(
  () =>
    inspectors.value.find(
      item => item.userName !== "" && item.userName === selected.value
    ) ?? null
);
const selectedLabel = computed(() => {
  if (selectedPosition.value)
    return selectedPosition.value.name || selectedPosition.value.account;
  if (selectedInspector.value)
    return selectedInspector.value.realName || selectedInspector.value.userName;
  return selected.value;
});
function hasPosition(account: string): boolean {
  return account !== "" && positionAccounts.value.has(account);
}
function positionTime(account: string): string {
  const found = positions.value.find(item => item.account === account);
  return found ? found.time : "—";
}
function clockNow(): string {
  const now = new Date();
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map(value => String(value).padStart(2, "0"))
    .join(":");
}
async function refreshInspectors() {
  const current = ++inspectorSeq;
  inspectorLoading.value = true;
  const loaded = await loadMonitorInspectors();
  if (current !== inspectorSeq) return;
  inspectorLoading.value = false;
  inspectors.value = loaded.inspectors;
  inspectorError.value = loaded.error ?? "";
}
async function loadPositions() {
  const current = ++seq;
  loading.value = true;
  if (positions.value.length === 0) view.value = loadingView();
  const outcome = await loadMonitorPositions(ctl.signal);
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    if (positions.value.length === 0) view.value = toStateView(outcome);
    else
      positionError.value = `本次刷新失败：${outcome.message}（保留上次坐标）`;
    return;
  }
  positionError.value = "";
  positions.value = outcome.data;
  lastUpdated.value = clockNow();
  view.value = toStateView(outcome, positions.value.length === 0);
}
function refreshAll() {
  void refreshInspectors();
  void loadPositions();
}
function selectInspector(item: MonitorInspector) {
  if (item.userName === "") return;
  selected.value = selected.value === item.userName ? "" : item.userName;
}
function selectByAccount(account: string) {
  if (account === "") return;
  selected.value = selected.value === account ? "" : account;
}
function onRowClick(row: InspectorPosition) {
  selectByAccount(row.account);
}
function rowClassName({ row }: { row: InspectorPosition }): string {
  return row.account !== "" && row.account === selected.value
    ? "routing-monitor__row-active"
    : "";
}
const mapHost = ref<HTMLDivElement>();
const mapReady = ref(false);
const mapWarning = ref("");
let handle: BaseMapHandle | null = null;
let mapCtl = new AbortController();
let mapWarned = false;
let fitted = false;
const pins = new Map<string, Marker>();
function isActive(account: string): boolean {
  return account !== "" && account === selected.value;
}
function pinElement(anchor: InspectorAnchor): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "routing-monitor__pin";
  el.dataset.account = anchor.account;
  el.title = `${anchor.name || anchor.account}${anchor.swapped ? "（原始坐标 X/Y 颠倒，已自动纠正）" : ""}`;
  const dot = document.createElement("span");
  dot.className = "routing-monitor__pin-dot";
  const label = document.createElement("span");
  label.className = "routing-monitor__pin-label";
  label.textContent = anchor.name || anchor.account;
  el.append(dot, label);
  el.addEventListener("click", event => {
    event.stopPropagation();
    selectByAccount(anchor.account);
  });
  if (isActive(anchor.account)) el.classList.add("is-active");
  return el;
}
function applySelection(): void {
  pins.forEach((marker, key) => {
    const el = marker.getElement();
    el.classList.toggle("is-active", isActive(el.dataset.account ?? key));
  });
  declutterLabels();
}
function declutterLabels(): void {
  const map = handle?.map;
  if (!map) return;
  const entries: {
    marker: Marker;
    label: HTMLElement;
    active: boolean;
  }[] = [];
  pins.forEach(marker => {
    const el = marker.getElement();
    const label = el.querySelector<HTMLElement>(".routing-monitor__pin-label");
    if (!label) return;
    label.classList.remove("is-label-hidden");
    entries.push({
      marker,
      label,
      active: el.classList.contains("is-active")
    });
  });
  entries.sort((a, b) => Number(b.active) - Number(a.active));
  const placed: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }[] = [];
  entries.forEach(({ marker, label }) => {
    const point = map.project(marker.getLngLat());
    const left = point.x + 11;
    const top = point.y - 10;
    const rect = {
      left,
      top,
      right: left + label.offsetWidth,
      bottom: top + label.offsetHeight
    };
    const hit = placed.some(
      other =>
        rect.left < other.right &&
        rect.right > other.left &&
        rect.top < other.bottom &&
        rect.bottom > other.top
    );
    if (hit) label.classList.add("is-label-hidden");
    else placed.push(rect);
  });
}
function syncPins(): void {
  const map = handle?.map;
  if (!map || !mapReady.value) return;
  const alive = new Set<string>();
  placeableAnchors.value.forEach(anchor => {
    const key = positionKey(anchor);
    alive.add(key);
    const existing = pins.get(key);
    if (existing) {
      existing.setLngLat([anchor.lng, anchor.lat]);
      const el = existing.getElement();
      el.classList.toggle("is-active", isActive(anchor.account));
      const label = el.querySelector<HTMLElement>(
        ".routing-monitor__pin-label"
      );
      const text = anchor.name || anchor.account;
      if (label && label.textContent !== text) label.textContent = text;
      return;
    }
    const marker = new Marker({ element: pinElement(anchor), anchor: "center" })
      .setLngLat([anchor.lng, anchor.lat])
      .addTo(map);
    pins.set(key, marker);
  });
  pins.forEach((marker, key) => {
    if (alive.has(key)) return;
    marker.remove();
    pins.delete(key);
  });
  declutterLabels();
}
function fitToAnchors(force = false): void {
  const map = handle?.map;
  const list = placeableAnchors.value;
  if (!map || !mapReady.value || list.length === 0) return;
  if (fitted && !force) return;
  const lngs = list.map(item => item.lng);
  const lats = list.map(item => item.lat);
  map.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)]
    ],
    { padding: 72, maxZoom: 16, duration: 0 }
  );
  fitted = true;
}
async function mountMap(): Promise<void> {
  const host = mapHost.value;
  if (!host || handle) return;
  mapCtl = new AbortController();
  handle = createBaseMap(host, {
    center: MAP_CENTER,
    zoom: MAP_START_ZOOM,
    onReady: (map: LibreMap) => {
      mapReady.value = true;
      syncPins();
      fitToAnchors();
      map.on("moveend", declutterLabels);
      void loadBaseContext(map, mapCtl.signal);
    },
    onError: message => {
      mapWarning.value = message;
      if (mapWarned) return;
      mapWarned = true;
      ElMessage.warning(message);
    }
  });
}
function disposeMap(): void {
  mapCtl.abort();
  pins.forEach(marker => marker.remove());
  pins.clear();
  handle?.dispose();
  handle = null;
  mapReady.value = false;
  fitted = false;
}
let resizeObserver: ResizeObserver | null = null;
watch(mapHost, el => {
  if (el && !resizeObserver) {
    resizeObserver = new ResizeObserver(() => handle?.map?.resize());
    resizeObserver.observe(el);
  }
});
watch([placeableAnchors, mapReady], () => {
  syncPins();
  fitToAnchors();
});
watch(selected, applySelection);
function setupTimer() {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  if (autoRefresh.value)
    timer = window.setInterval(() => void loadPositions(), POLL_MS);
}
watch(autoRefresh, setupTimer);
onMounted(() => {
  refreshAll();
  setupTimer();
  void nextTick(() => mountMap());
});
onBeforeUnmount(() => {
  ctl.abort();
  if (timer !== null) window.clearInterval(timer);
  resizeObserver?.disconnect();
  disposeMap();
});
</script>

<template>
  <div class="routing-monitor">
    <div class="routing-monitor__bar">
      <el-switch v-model="autoRefresh" aria-label="自动刷新" />
      <span class="routing-monitor__hint">自动刷新 30 秒</span>
      <el-button :loading="busy" type="primary" @click="refreshAll"
        >刷新</el-button
      >
      <span class="routing-monitor__hint">
        上次更新 {{ lastUpdated || "—" }}｜人员 {{ inspectors.length }} 人｜点位
        {{ positions.length }} 个
        <template v-if="unplacedCount > 0">
          （{{ unplacedCount }} 个坐标越界未上图）
        </template>
      </span>
      <template v-if="selected">
        <el-tag closable size="small" @close="selected = ''"
          >已选中：{{ selectedLabel }}</el-tag
        >
        <span v-if="selectedPosition" class="routing-monitor__hint">
          X {{ formatMeters(selectedPosition.x) }}｜Y
          {{ formatMeters(selectedPosition.y) }}｜{{ selectedPosition.time }}
        </span>
        <span v-else class="routing-monitor__hint">该巡检员暂无最新坐标</span>
      </template>
      <el-alert
        v-if="positionError || mapWarning"
        :closable="false"
        :title="positionError || mapWarning"
        class="routing-monitor__warning"
        type="warning"
      />
    </div>

    <div class="routing-monitor__body">
      <aside class="routing-monitor__side">
        <div class="routing-monitor__side-head">
          <span>巡检人员</span>
          <span class="routing-monitor__hint">{{ inspectors.length }} 人</span>
        </div>
        <p v-if="inspectorError" class="routing-monitor__hint">
          人员名单取不到（{{ inspectorError }}），点位仍可查看
          <el-button link size="small" type="primary" @click="refreshInspectors"
            >重试</el-button
          >
        </p>
        <p v-else-if="inspectors.length === 0" class="routing-monitor__hint">
          稽查班第一组没有成员
        </p>
        <ul v-else class="routing-monitor__list">
          <li
            v-for="item in inspectors"
            :key="item.id"
            :class="{
              'is-active': item.userName !== '' && item.userName === selected,
              'is-offline': !hasPosition(item.userName)
            }"
            @click="selectInspector(item)"
          >
            <span class="routing-monitor__name">{{
              show(item.realName || item.userName)
            }}</span>
            <span class="routing-monitor__account">{{
              show(item.userName)
            }}</span>
            <span class="routing-monitor__status">
              {{
                hasPosition(item.userName)
                  ? `最新 ${positionTime(item.userName)}`
                  : "暂无坐标"
              }}
            </span>
          </li>
        </ul>
      </aside>

      <section class="routing-monitor__main">
        <div class="routing-monitor__map-wrap">
          <div ref="mapHost" class="routing-monitor__map" />
          <div class="routing-monitor__map-tools">
            <el-button
              :disabled="placeableAnchors.length === 0"
              size="small"
              @click="fitToAnchors(true)"
              >回到人员范围</el-button
            >
          </div>
        </div>

        <L3State :view="view" min-height="200px" @retry="loadPositions">
          <el-table
            :data="positions"
            :row-class-name="rowClassName"
            border
            class="routing-monitor__table"
            size="small"
            @row-click="onRowClick"
          >
            <el-table-column label="巡检员" width="130">
              <template #default="{ row }">
                {{ show(row.name) }}
                <StatusTag
                  v-if="unplacedAccounts.has(row.account)"
                  :domain="ROUTING_LABEL_DOMAIN"
                  value="未上图"
                />
              </template>
            </el-table-column>
            <el-table-column label="登录名" width="110">
              <template #default="{ row }">{{ show(row.account) }}</template>
            </el-table-column>
            <el-table-column label="X（米）" min-width="125">
              <template #default="{ row }">{{ formatMeters(row.x) }}</template>
            </el-table-column>
            <el-table-column label="Y（米）" min-width="125">
              <template #default="{ row }">{{ formatMeters(row.y) }}</template>
            </el-table-column>
            <el-table-column label="最新上报时间" width="155">
              <template #default="{ row }">{{ show(row.time) }}</template>
            </el-table-column>
            <el-table-column
              label="任务 ID"
              min-width="160"
              prop="taskId"
              show-overflow-tooltip
            />
          </el-table>
        </L3State>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.routing-monitor {
  --routing-monitor-map-h: clamp(420px, calc(100vh - 420px), 760px);

  padding: 12px 16px;
}

.routing-monitor__hint,
.routing-monitor__account,
.routing-monitor__status {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.routing-monitor__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.routing-monitor__warning {
  flex: 1 1 100%;
}

.routing-monitor__body {
  display: grid;
  gap: 12px;
  grid-template-columns: 240px minmax(0, 1fr);
}

.routing-monitor__side {
  align-self: start;
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 10px;
}

.routing-monitor__side-head {
  display: flex;
  font-weight: 600;
  justify-content: space-between;
  margin-bottom: 8px;
}

.routing-monitor__list {
  list-style: none;
  margin: 0;
  max-height: calc(var(--routing-monitor-map-h) - 24px);
  overflow: auto;
  padding: 0;

  li {
    border-bottom: 1px solid var(--el-border-color-lighter);
    cursor: pointer;
    display: grid;
    gap: 2px 8px;
    grid-template-columns: 1fr auto;
    padding: 8px 6px;

    &:hover {
      background: var(--el-fill-color-light);
    }

    &.is-active {
      background: var(--el-color-primary-light-9);
      border-left: 3px solid var(--el-color-primary);
    }

    &.is-offline .routing-monitor__name {
      color: var(--el-text-color-secondary);
    }
  }
}

.routing-monitor__name {
  font-weight: 600;
  grid-column: 1;
}

.routing-monitor__account {
  grid-column: 1;
}

.routing-monitor__status {
  grid-column: 2;
  grid-row: 1 / span 2;
  text-align: right;
  white-space: nowrap;
}

.routing-monitor__main {
  min-width: 0;
}

.routing-monitor__map-wrap {
  position: relative;
}

.routing-monitor__map {
  background: var(--l3-map-bg);
  border-radius: 6px;
  height: var(--routing-monitor-map-h);
  overflow: hidden;
}

.routing-monitor__map-tools {
  display: flex;
  gap: 6px;
  left: 10px;
  position: absolute;
  top: 10px;
  z-index: 5;
}

.routing-monitor__table {
  margin-top: 12px;
}

.routing-monitor__map :deep(.routing-monitor__pin) {
  height: 0;
  width: 0;

  .routing-monitor__pin-dot {
    background: var(--el-color-primary);
    border: 2px solid var(--l3-map-marker);
    border-radius: 50%;
    box-shadow: 0 0 0 3px rgb(64 158 255 / 32%);
    height: 14px;
    left: -7px;
    position: absolute;
    top: -7px;
    width: 14px;

    &::after {
      content: "";
      inset: -7px;
      position: absolute;
    }
  }

  .routing-monitor__pin-label {
    background: rgb(11 16 32 / 82%);
    border: 1px solid rgb(93 139 216 / 55%);
    border-radius: 4px;
    color: var(--l3-map-text);
    cursor: pointer;
    font-size: 12px;
    left: 11px;
    line-height: 18px;
    padding: 0 6px;
    position: absolute;
    top: -10px;
    white-space: nowrap;
  }

  .routing-monitor__pin-label.is-label-hidden {
    visibility: hidden;
  }

  &:hover .routing-monitor__pin-label.is-label-hidden {
    visibility: visible;
    z-index: 4;
  }

  &.is-active {
    z-index: 3;

    .routing-monitor__pin-dot {
      background: var(--el-color-danger);
      box-shadow: 0 0 0 4px rgb(245 108 108 / 38%);
    }

    .routing-monitor__pin-label {
      border-color: var(--el-color-danger);
      color: var(--l3-map-marker);
      font-weight: 600;
    }
  }
}

:deep(.routing-monitor__row-active) {
  --el-table-tr-bg-color: var(--el-color-primary-light-9);
}

@media (width <= 900px) {
  .routing-monitor {
    --routing-monitor-map-h: 360px;
  }

  .routing-monitor__body {
    grid-template-columns: 1fr;
  }

  .routing-monitor__list {
    max-height: 240px;
  }
}
</style>
