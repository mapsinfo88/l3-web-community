<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type {
  GeoJSONSource,
  Map as LibreMap,
  MapMouseEvent
} from "maplibre-gl";
import { createBaseMap, type BaseMapHandle } from "@/shared/gis/map/createMap";
import { MAP_CENTER, MAP_START_ZOOM } from "@/shared/gis/map/extent";
import {
  SOURCE_DISTRICT,
  LAYER_PIPES,
  LAYER_DEVICES
} from "@/shared/gis/map/baselineStyle";
import { loadBoundary } from "@/shared/gis/layers/layerData";
import {
  addBasemapLayers,
  entriesOf,
  loadBasemapFeatures,
  loadBasemapManifest
} from "@/shared/gis/layers/basemapSource";
import { isFailure } from "@/api/adapters/envelope";
import {
  inValidRange,
  lngLatToProjected,
  projectedToLngLat,
  type LngLatPoint
} from "@/shared/gis/transform/localGrid";
import {
  buildScope,
  parseScope,
  type ScopeLabels,
  type ScopePoint
} from "./scope";
const props = withDefaults(
  defineProps<{
    visible: boolean;
    labels: ScopeLabels;
    initialArea?: string;
    initialLine?: string;
    initialScope?: string | null;
    readonly?: boolean;
  }>(),
  { initialArea: "", initialLine: "", initialScope: null, readonly: false }
);
const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  (
    e: "save",
    payload: {
      area: string;
      line: string;
      mapScopeJson: string;
    }
  ): void;
}>();
type DrawMode = "line" | "polygon";
const SOURCE_LINE = "plan-area-line";
const SOURCE_POLYGON = "plan-area-polygon";
const mapHost = ref<HTMLDivElement>();
let handle: BaseMapHandle | null = null;
const mapReady = ref(false);
const mode = ref<DrawMode>("line");
const linePoints = ref<LngLatPoint[]>([]);
const polygonPoints = ref<LngLatPoint[]>([]);
const areaText = ref("");
const lineText = ref("");
const outOfRange = ref(false);
let controller = new AbortController();
const pointsOfMode = computed(() =>
  mode.value === "line" ? linePoints.value : polygonPoints.value
);
const modeHint = computed(() =>
  props.readonly
    ? "只读查看：橙色为线路折线，蓝色为区域面"
    : mode.value === "line"
      ? "折线：逐点点击绘制线路（至少 2 点）"
      : "区域面：逐点点击围出范围（至少 3 点，自动闭合）"
);
const dialogTitle = computed(() =>
  props.readonly ? props.labels.readTitle : props.labels.editTitle
);
const countText = computed(
  () =>
    `折线 ${linePoints.value.length} 点 · 区域面 ${polygonPoints.value.length} 点`
);
function toLngLat(points: ScopePoint[]): LngLatPoint[] {
  return points.map(p => projectedToLngLat({ x: p.x, y: p.y }));
}
function renderScope(map: LibreMap): void {
  const lineFc = {
    type: "FeatureCollection" as const,
    features:
      linePoints.value.length >= 2
        ? [
            {
              type: "Feature" as const,
              geometry: {
                type: "LineString" as const,
                coordinates: linePoints.value.map(p => [p.lng, p.lat])
              },
              properties: {}
            }
          ]
        : []
  };
  const ring = polygonPoints.value.map(p => [p.lng, p.lat]);
  if (ring.length >= 3) ring.push([...ring[0]]);
  const polyFc = {
    type: "FeatureCollection" as const,
    features:
      ring.length >= 4
        ? [
            {
              type: "Feature" as const,
              geometry: { type: "Polygon" as const, coordinates: [ring] },
              properties: {}
            }
          ]
        : []
  };
  const dots = [
    ...linePoints.value.map((p, i) => ({ p, kind: "line", i })),
    ...polygonPoints.value.map((p, i) => ({ p, kind: "polygon", i }))
  ].map(({ p, kind, i }) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
    properties: { kind, index: i + 1 }
  }));
  const dotFc = { type: "FeatureCollection" as const, features: dots };
  (map.getSource(`${SOURCE_LINE}-line`) as GeoJSONSource | undefined)?.setData(
    lineFc as never
  );
  (
    map.getSource(`${SOURCE_POLYGON}-fill`) as GeoJSONSource | undefined
  )?.setData(polyFc as never);
  (map.getSource(`${SOURCE_LINE}-dot`) as GeoJSONSource | undefined)?.setData(
    dotFc as never
  );
}
function setupLayers(map: LibreMap): void {
  if (map.getSource(`${SOURCE_LINE}-line`)) return;
  map.addSource(`${SOURCE_LINE}-line`, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  map.addLayer({
    id: `${SOURCE_LINE}-line`,
    type: "line",
    source: `${SOURCE_LINE}-line`,
    paint: { "line-color": "#e6a23c", "line-width": 4, "line-opacity": 0.95 }
  });
  map.addSource(`${SOURCE_POLYGON}-fill`, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  map.addLayer({
    id: `${SOURCE_POLYGON}-fill`,
    type: "fill",
    source: `${SOURCE_POLYGON}-fill`,
    paint: {
      "fill-color": "#409eff",
      "fill-opacity": 0.2,
      "fill-outline-color": "#409eff"
    }
  });
  map.addSource(`${SOURCE_LINE}-dot`, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  map.addLayer({
    id: `${SOURCE_LINE}-dot`,
    type: "circle",
    source: `${SOURCE_LINE}-dot`,
    paint: {
      "circle-radius": 6,
      "circle-color": "#fff",
      "circle-stroke-width": 3,
      "circle-stroke-color": [
        "match",
        ["get", "kind"],
        "line",
        "#e6a23c",
        "#409eff"
      ]
    }
  });
}
function onMapClick(event: MapMouseEvent): void {
  if (!mapReady.value || props.readonly) return;
  const point = { lng: event.lngLat.lng, lat: event.lngLat.lat };
  if (!inValidRange(point)) {
    ElMessage.warning("该点超出可转换的城区范围，请在地图中心区域绘制");
    return;
  }
  if (mode.value === "line") {
    linePoints.value = [...linePoints.value, point];
  } else {
    polygonPoints.value = [...polygonPoints.value, point];
  }
  outOfRange.value = false;
  if (handle?.map) renderScope(handle.map);
}
function setMode(next: DrawMode): void {
  mode.value = next;
}
function undo(): void {
  if (mode.value === "line") {
    linePoints.value = linePoints.value.slice(0, -1);
  } else {
    polygonPoints.value = polygonPoints.value.slice(0, -1);
  }
  if (handle?.map) renderScope(handle.map);
}
function clearAll(): void {
  linePoints.value = [];
  polygonPoints.value = [];
  outOfRange.value = false;
  if (handle?.map) renderScope(handle.map);
}
async function mountMap(): Promise<void> {
  const host = mapHost.value;
  if (!host || handle) return;
  controller = new AbortController();
  const scope = parseScope(props.initialScope);
  linePoints.value = toLngLat(scope.polyline);
  polygonPoints.value = toLngLat(scope.polygon);
  areaText.value = props.initialArea || scope.area;
  lineText.value = props.initialLine || scope.line;
  outOfRange.value = [...linePoints.value, ...polygonPoints.value].some(
    p => !inValidRange(p)
  );
  const all = [...linePoints.value, ...polygonPoints.value];
  const center: [number, number] = all.length
    ? [all[0].lng, all[0].lat]
    : MAP_CENTER;
  handle = createBaseMap(host, {
    center,
    zoom: all.length ? 15 : MAP_START_ZOOM,
    onReady: async (map: LibreMap) => {
      if (all.length >= 2) {
        const lngs = all.map(p => p.lng);
        const lats = all.map(p => p.lat);
        map.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)]
          ],
          { padding: 60, maxZoom: 17, duration: 0 }
        );
      }
      const boundary = await loadBoundary(
        "gis/boundary/xianjie.json",
        controller.signal
      );
      if (!isFailure(boundary))
        (map.getSource(SOURCE_DISTRICT) as GeoJSONSource | undefined)?.setData(
          boundary.data as never
        );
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
      setupLayers(map);
      renderScope(map);
      map.on("click", onMapClick);
      mapReady.value = true;
    },
    onError: message => ElMessage.warning(message)
  });
}
function disposeMap(): void {
  controller.abort();
  handle?.dispose();
  handle = null;
  mapReady.value = false;
}
function cancel(): void {
  emit("update:visible", false);
}
function buildJson(): string {
  const toProj = (p: LngLatPoint): ScopePoint => {
    const proj = lngLatToProjected(p);
    return { x: Number(proj.x.toFixed(2)), y: Number(proj.y.toFixed(2)) };
  };
  return buildScope({
    area: areaText.value.trim(),
    line: lineText.value.trim(),
    polyline: linePoints.value.map(toProj),
    polygon: polygonPoints.value.map(toProj)
  });
}
function confirm(): void {
  if (polygonPoints.value.length === 1 || polygonPoints.value.length === 2) {
    ElMessage.warning("区域面至少 3 个点；不够就撤销或改用折线");
    return;
  }
  if (linePoints.value.length === 1) {
    ElMessage.warning("折线至少 2 个点；不够就撤销或改用区域面");
    return;
  }
  if (linePoints.value.length === 0 && polygonPoints.value.length === 0) {
    ElMessage.warning("请先在地图上画折线或区域面，或直接取消");
    return;
  }
  if (outOfRange.value) {
    ElMessage.warning("有顶点超出可转换的城区范围，请重画");
    return;
  }
  emit("save", {
    area: areaText.value.trim(),
    line: lineText.value.trim(),
    mapScopeJson: buildJson()
  });
  emit("update:visible", false);
}
watch(
  () => props.visible,
  visible => {
    if (visible) nextTick(() => void mountMap());
    else disposeMap();
  },
  { immediate: true }
);
let resizeObserver: ResizeObserver | null = null;
watch(mapHost, el => {
  if (el && !resizeObserver) {
    resizeObserver = new ResizeObserver(() => handle?.map?.resize());
    resizeObserver.observe(el);
  }
});
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  disposeMap();
});
</script>

<template>
  <el-dialog
    :model-value="visible"
    append-to-body
    :close-on-click-modal="false"
    :title="dialogTitle"
    top="5vh"
    width="84%"
    @closed="disposeMap"
    @update:model-value="emit('update:visible', $event)"
  >
    <div class="plan-map">
      <div class="plan-map__map-wrap">
        <div ref="mapHost" class="plan-map__map" />
        <div v-if="!readonly" class="plan-map__tools">
          <el-button
            :type="mode === 'line' ? 'primary' : 'default'"
            size="small"
            @click="setMode('line')"
          >
            画折线
          </el-button>
          <el-button
            :type="mode === 'polygon' ? 'primary' : 'default'"
            size="small"
            @click="setMode('polygon')"
          >
            画区域面
          </el-button>
          <el-button
            size="small"
            :disabled="pointsOfMode.length === 0"
            @click="undo"
          >
            撤销上一点
          </el-button>
          <el-button
            size="small"
            :disabled="linePoints.length === 0 && polygonPoints.length === 0"
            @click="clearAll"
          >
            清空重画
          </el-button>
        </div>
        <div class="plan-map__hint">
          {{ modeHint }}；当前 {{ countText }}。底图按住拖动可平移，滚轮缩放。
        </div>
        <p v-if="!mapReady" class="plan-map__loading">地图加载中…</p>
        <p v-if="outOfRange" class="plan-map__warn">
          有顶点超出可转换的城区范围（约经度 116.10~116.28、纬度
          39.86~39.96），请重画。
        </p>
      </div>

      <div class="plan-map__side">
        <label class="plan-map__label">{{ labels.areaField }}</label>
        <el-input
          v-model="areaText"
          :disabled="readonly"
          maxlength="200"
          :placeholder="labels.areaPlaceholder"
        />
        <label class="plan-map__label">{{ labels.lineField }}</label>
        <el-input
          v-model="lineText"
          :disabled="readonly"
          maxlength="200"
          :placeholder="labels.linePlaceholder"
        />
        <p class="plan-map__note">
          <template v-if="readonly">
            这里显示计划已保存的文字与图上范围，只读不改。
          </template>
          <template v-else>
            「{{ labels.areaField }}」回填表格的「{{ labels.column }}」列；「{{
              labels.lineField
            }}」与图上的折线、面一起保存。
            两项文字都可留空，之后仍可在表单里手改。
          </template>
        </p>
      </div>
    </div>

    <template #footer>
      <el-button v-if="readonly" type="primary" @click="cancel">关闭</el-button>
      <template v-else>
        <el-button @click="cancel">取消</el-button>
        <el-button
          type="primary"
          :disabled="
            !mapReady || (linePoints.length === 0 && polygonPoints.length === 0)
          "
          @click="confirm"
        >
          使用该地图范围
        </el-button>
      </template>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.plan-map {
  display: flex;
  gap: 16px;
  min-height: 60vh;

  &__map-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  &__map {
    position: absolute;
    inset: 0;
    background: #0b1020;
    border-radius: 4px;
  }

  &__tools {
    position: absolute;
    top: 10px;
    left: 10px;
    z-index: 5;
    display: flex;
    gap: 6px;
    padding: 6px;
    background: rgb(255 255 255 / 92%);
    border-radius: 4px;
    box-shadow: 0 1px 4px rgb(0 0 0 / 20%);
  }

  &__hint {
    position: absolute;
    right: 10px;
    bottom: 10px;
    left: 10px;
    z-index: 5;
    padding: 6px 10px;
    font-size: 12px;
    color: #303133;
    background: rgb(255 255 255 / 90%);
    border-radius: 4px;
  }

  &__loading {
    position: absolute;
    top: 52px;
    left: 10px;
    z-index: 5;
    margin: 0;
    padding: 4px 10px;
    font-size: 12px;
    color: #909399;
    background: rgb(255 255 255 / 90%);
    border-radius: 4px;
  }

  &__warn {
    position: absolute;
    top: 52px;
    right: 10px;
    left: 10px;
    z-index: 5;
    margin: 0;
    padding: 6px 10px;
    font-size: 12px;
    color: #c45656;
    background: #fef0f0;
    border-radius: 4px;
  }

  &__side {
    display: flex;
    flex: 0 0 260px;
    flex-direction: column;
    gap: 8px;
    width: 260px;
  }

  &__label {
    font-size: 13px;
    font-weight: 600;
  }

  &__note {
    margin: 8px 0 0;
    font-size: 12px;
    line-height: 1.7;
    color: #909399;

    code {
      color: #409eff;
    }
  }
}
</style>
