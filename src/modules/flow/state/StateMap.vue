<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import type {
  GeoJSONSource,
  LngLatBoundsLike,
  Map as LibreMap
} from "maplibre-gl";
import { createBaseMap, type BaseMapHandle } from "@/shared/gis/map/createMap";
import { MAP_CENTER, MAP_START_ZOOM } from "@/shared/gis/map/extent";
import {
  LAYER_DEVICES,
  LAYER_PIPES,
  SOURCE_DISTRICT,
  SOURCE_PIPES
} from "@/shared/gis/map/baselineStyle";
import {
  loadBasemapFeatures,
  loadBasemapManifest,
  addBasemapLayers,
  entriesOf
} from "@/shared/gis/layers/basemapSource";
import { loadBoundary, loadPipeLines } from "@/shared/gis/layers/layerData";
import { isFailure } from "@/api/adapters/envelope";
import {
  currentMonth,
  isDoneStatus,
  loadStatePoints,
  loadStateRoster,
  safeLineColor,
  safeLineWidth,
  stateDomainMeta,
  type StateDomain,
  type StatePoint,
  type StateRosterUser
} from "./config";
defineOptions({ name: "StateMapPage" });
const props = defineProps<{
  domain: StateDomain;
}>();
const meta = computed(() => stateDomainMeta[props.domain]);
const HL_SOURCE = "state-map-highlight";
const FALLBACK_LINE_COLOR = "#e04b3a";
const filters = reactive<{
  month: string;
  userName: string | undefined;
}>({
  month: currentMonth(),
  userName: ""
});
const roster = ref<StateRosterUser[]>([]);
const rosterLoading = ref(false);
const rosterError = ref("");
const rosterGroupsFound = ref(false);
const points = ref<StatePoint[]>([]);
const loading = ref(false);
const notice = ref("");
const queryView = ref<{
  state: string;
  message?: string;
}>({ state: "idle" });
const lastUpdated = ref("");
const doneCount = computed(
  () => points.value.filter(p => isDoneStatus(p.lineStatus)).length
);
const otherCount = computed(() => points.value.length - doneCount.value);
const legendColors = computed(() => {
  const seen: string[] = [];
  for (const point of points.value) {
    if (!isDoneStatus(point.lineStatus)) continue;
    const color = safeLineColor(point.lineColor, true);
    if (!seen.includes(color)) seen.push(color);
    if (seen.length >= 3) break;
  }
  return seen;
});
const host = ref<HTMLElement | null>(null);
const mapReady = ref(false);
let handle: BaseMapHandle | null = null;
const controller = new AbortController();
const pipeByObjectId = new Map<string, GeoJSON.Feature>();
const highlightBounds = ref<LngLatBoundsLike | null>(null);
const rosterOptions = computed(() =>
  roster.value.map(user => ({
    value: user.userName,
    label:
      user.realName === user.userName
        ? user.userName
        : `${user.realName}（${user.userName}）`
  }))
);
const person = computed(() => filters.userName ?? "");
const canQuery = computed(
  () => filters.month.trim() !== "" && person.value.trim() !== ""
);
async function loadRoster() {
  rosterLoading.value = true;
  const result = await loadStateRoster(props.domain, controller.signal);
  rosterLoading.value = false;
  roster.value = result.users;
  rosterGroupsFound.value = result.groupsFound;
  rosterError.value = result.error ?? "";
  if (!filters.userName) {
    filters.userName = result.users[0]?.userName ?? "";
  }
}
async function query() {
  if (!canQuery.value) return;
  loading.value = true;
  notice.value = "";
  const outcome = await loadStatePoints(
    props.domain,
    filters.month.trim(),
    person.value.trim(),
    controller.signal
  );
  loading.value = false;
  if (isFailure(outcome)) {
    notice.value = `查询失败：${outcome.message}`;
    queryView.value = { state: "error", message: outcome.message };
    return;
  }
  points.value = outcome.data;
  queryView.value = { state: "idle" };
  if (points.value.length === 0) {
    notice.value = meta.value.emptyNote
      ? `${filters.month} ${meta.value.personLabel}「${person.value}」：${meta.value.emptyNote}`
      : `${filters.month} 该${meta.value.personLabel}在 ${meta.value.table} 里没有${meta.value.doneLabel}管线记录（无行是真实数据状态）`;
    queryView.value = { state: "empty", message: notice.value };
    clearHighlight();
    return;
  }
  applyHighlight();
}
function applyHighlight() {
  if (!mapReady.value) return;
  const map = handle?.map;
  if (!map) return;
  const features: GeoJSON.Feature[] = [];
  let missed = 0;
  for (const point of points.value) {
    const feature = pipeByObjectId.get(String(point.lineObjId));
    if (!feature) {
      missed += 1;
      continue;
    }
    if (!isDoneStatus(point.lineStatus)) continue;
    features.push({
      ...feature,
      properties: {
        ...feature.properties,
        color: safeLineColor(point.lineColor, true),
        width: safeLineWidth(point.lineWidth)
      }
    });
  }
  const source = map.getSource(HL_SOURCE) as GeoJSONSource | undefined;
  source?.setData({
    type: "FeatureCollection",
    features
  } as never);
  notice.value =
    missed > 0
      ? `${missed} 行的 LineObjID 在管线图层里没有对应要素（管线库与 ${meta.value.table} 不同步），已跳过`
      : "";
  fitHighlight(features);
  lastUpdated.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
}
function fitHighlight(features: GeoJSON.Feature[]) {
  const map = handle?.map;
  if (!map) return;
  const lngs: number[] = [];
  const lats: number[] = [];
  for (const feature of features) {
    const geom = feature.geometry as GeoJSON.LineString;
    for (const [lng, lat] of geom.coordinates) {
      lngs.push(lng);
      lats.push(lat);
    }
  }
  if (lngs.length === 0) return;
  map.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)]
    ],
    { padding: 80, maxZoom: 16, duration: 400 }
  );
}
function clearHighlight() {
  if (!mapReady.value) return;
  const source = handle?.map.getSource(HL_SOURCE) as GeoJSONSource | undefined;
  source?.setData({ type: "FeatureCollection", features: [] } as never);
}
function indexPipeFeatures(fc: unknown): void {
  const features =
    (
      fc as {
        features?: GeoJSON.Feature[];
      }
    )?.features ?? [];
  pipeByObjectId.clear();
  for (const feature of features) {
    const objectId = String(
      (feature.properties as Record<string, unknown> | null)?.OBJECTID ?? ""
    );
    if (objectId) pipeByObjectId.set(objectId, feature);
  }
}
onMounted(() => {
  if (!host.value) return;
  handle = createBaseMap(host.value, {
    center: MAP_CENTER,
    zoom: MAP_START_ZOOM,
    onReady: async (map: LibreMap) => {
      const boundary = await loadBoundary(
        "gis/boundary/xianjie.json",
        controller.signal
      );
      if (!isFailure(boundary))
        (map.getSource(SOURCE_DISTRICT) as GeoJSONSource | undefined)?.setData(
          boundary.data as never
        );
      const lines = await loadPipeLines(undefined, controller.signal);
      if (!isFailure(lines)) {
        indexPipeFeatures(lines.data);
        (map.getSource(SOURCE_PIPES) as GeoJSONSource | undefined)?.setData(
          lines.data as never
        );
      }
      const manifest = await loadBasemapManifest(
        "gis/basemap/manifest.json",
        controller.signal
      );
      if (!isFailure(manifest)) {
        for (const entry of entriesOf(manifest.data, "L1")) {
          const out = await loadBasemapFeatures(
            `gis/basemap/${entry.file}`,
            controller.signal
          );
          if (!isFailure(out))
            addBasemapLayers(map, entry, out.data, LAYER_PIPES, LAYER_DEVICES);
        }
      }
      if (!map.getSource(HL_SOURCE)) {
        map.addSource(HL_SOURCE, {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] }
        });
      }
      if (!map.getLayer(HL_SOURCE)) {
        map.addLayer(
          {
            id: HL_SOURCE,
            type: "line",
            source: HL_SOURCE,
            paint: {
              "line-color": ["coalesce", ["get", "color"], FALLBACK_LINE_COLOR],
              "line-width": ["coalesce", ["get", "width"], 4],
              "line-opacity": 0.95
            }
          },
          LAYER_DEVICES
        );
      }
      mapReady.value = true;
      if (points.value.length > 0) applyHighlight();
    },
    onError: message => {
      notice.value = message;
    }
  });
  void loadRoster();
});
onBeforeUnmount(() => {
  controller.abort();
  handle?.dispose();
  handle = null;
  mapReady.value = false;
});
</script>

<template>
  <div class="wb-page state-map">
    <div ref="host" class="state-map__host">
      <div class="state-map__bar">
        <label class="state-map__field">
          <span>{{ meta.personLabel }}</span>
          <el-select
            v-model="filters.userName"
            allow-create
            clearable
            filterable
            default-first-option
            :loading="rosterLoading"
            placeholder="选择或输入登录名"
            style="width: 170px"
            @change="query"
          >
            <el-option
              v-for="user in rosterOptions"
              :key="user.value"
              :label="user.label"
              :value="user.value"
            />
          </el-select>
        </label>
        <label class="state-map__field">
          <span>{{ meta.dateLabel }}</span>
          <el-date-picker
            v-model="filters.month"
            :clearable="false"
            placeholder="选择月份"
            type="month"
            value-format="YYYY-MM"
            style="width: 130px"
            @change="query"
          />
        </label>
        <el-button
          :disabled="!canQuery"
          :loading="loading"
          type="primary"
          @click="query"
        >
          查询
        </el-button>
      </div>

      <div class="state-map__legend">
        <span><i class="state-map__swatch state-map__swatch--pipe" />管线</span>
        <span class="state-map__done">
          <template v-if="legendColors.length > 0">
            <i
              v-for="(color, i) in legendColors"
              :key="i"
              class="state-map__swatch"
              :style="{ background: color }"
            />
          </template>
          <i
            v-else
            class="state-map__swatch"
            :style="{ background: FALLBACK_LINE_COLOR }"
          />
          本月{{ meta.doneLabel }} {{ doneCount }} 段（颜色 =
          {{ meta.table }} 里的 LineColor）
        </span>
        <span v-if="otherCount > 0" class="state-map__muted"
          >其他状态 {{ otherCount }} 行未上图</span
        >
        <span v-if="lastUpdated" class="state-map__muted"
          >更新 {{ lastUpdated }}</span
        >
      </div>

      <div v-if="notice" class="state-map__notice">
        <span>{{ notice }}</span>

        <el-button
          v-if="queryView.state === 'error'"
          link
          type="primary"
          class="state-map__retry"
          :loading="loading"
          @click="query"
        >
          重试
        </el-button>
      </div>
    </div>

    <p class="wb-note state-map__hint">
      名册 {{ roster.length }} 人（{{
        meta.groupLabel
      }}组员，填登录名，也可直接输入）。 管线底色与 GIS 主图同源。
      <el-button link type="primary" @click="loadRoster">重取名册</el-button>
    </p>
    <p v-if="rosterError" class="wb-note is-warn">
      人员名册未取到：{{ rosterError }}；可直接输入登录名查询。
    </p>
    <p
      v-else-if="!rosterLoading && roster.length === 0"
      class="wb-note is-warn"
    >
      <template v-if="rosterGroupsFound">
        已找到{{
          meta.groupLabel
        }}用户组，但成员缺少登录名，可直接输入登录名查询。
      </template>
      <template v-else>
        未找到{{ meta.groupLabel }}用户组，可直接输入登录名查询。
      </template>
    </p>
    <p v-if="!mapReady" class="wb-note is-warn">地图加载中…</p>
  </div>
</template>

<style scoped lang="scss">
.state-map__host {
  position: relative;
  height: calc(100vh - 190px);
  min-height: 480px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.state-map__bar {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  box-shadow: var(--el-box-shadow-light);

  .state-map__field {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}

.state-map__legend {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 10;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  padding: 6px 10px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;

  span {
    display: inline-flex;
    gap: 5px;
    align-items: center;
  }
}

.state-map__swatch {
  width: 18px;
  height: 3px;
  background: var(--el-color-primary);
  border-radius: 2px;

  &--pipe {
    background: var(--el-color-primary);
  }
}

.state-map__done {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}
.state-map__muted {
  color: var(--el-text-color-secondary);
}

.state-map__notice {
  position: absolute;
  top: 10px;
  left: 12px;
  z-index: 10;
  max-width: 420px;
  padding: 6px 10px;
  font-size: 12px;
  color: var(--el-color-warning);
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-color-warning-light-7);
  border-radius: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.state-map__retry {
  height: auto;
  padding: 0;
  white-space: nowrap;
}

.state-map__hint {
  margin-top: 8px;
}

.is-warn {
  color: var(--el-color-warning);
}
</style>
