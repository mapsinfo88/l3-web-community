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
  ROUTE_DRAW_LINE_COLOR,
  ROUTE_DRAW_POINT_COLOR,
  ROUTE_DRAW_POINT_STROKE
} from "./config";
import {
  inValidRange,
  lngLatToProjected,
  projectedToLngLat,
  type LngLatPoint
} from "@/shared/gis/transform/localGrid";
type Props = {
  visible: boolean;
  planId: string;
  initialText?: string;
  initialScope?: string | null;
};
const props = withDefaults(defineProps<Props>(), {
  initialText: "",
  initialScope: null
});
const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  (
    e: "save",
    payload: {
      text: string;
      mapScopeJson: string;
    }
  ): void;
}>();
const SOURCE_ROUTE = "route-draw";
const LAYER_ROUTE_LINE = "route-draw-line";
const LAYER_ROUTE_DOT = "route-draw-dot";
const mapHost = ref<HTMLDivElement>();
let handle: BaseMapHandle | null = null;
const mapReady = ref(false);
const vertices = ref<LngLatPoint[]>([]);
const drawing = ref(false);
const text = ref("");
const outOfRange = ref(false);
let controller = new AbortController();
function parseInitialScope(scope: string | null): LngLatPoint[] {
  if (!scope) return [];
  try {
    const root = JSON.parse(scope) as {
      polyline?: {
        x: number;
        y: number;
      }[];
    };
    const poly = root?.polyline;
    if (!Array.isArray(poly)) return [];
    return poly
      .filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y))
      .map(p => projectedToLngLat({ x: p.x, y: p.y }));
  } catch {
    return [];
  }
}
function renderRoute(map: LibreMap): void {
  const pts = vertices.value;
  const lineFc = {
    type: "FeatureCollection" as const,
    features:
      pts.length >= 2
        ? [
            {
              type: "Feature" as const,
              geometry: {
                type: "LineString" as const,
                coordinates: pts.map(p => [p.lng, p.lat])
              },
              properties: {}
            }
          ]
        : []
  };
  const dotFc = {
    type: "FeatureCollection" as const,
    features: pts.map((p, i) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
      properties: { index: i + 1 }
    }))
  };
  const line = map.getSource(SOURCE_ROUTE + "-line") as
    | GeoJSONSource
    | undefined;
  const dot = map.getSource(SOURCE_ROUTE + "-dot") as GeoJSONSource | undefined;
  if (line) line.setData(lineFc);
  if (dot) dot.setData(dotFc);
}
function setupRouteLayers(map: LibreMap): void {
  if (map.getSource(SOURCE_ROUTE + "-line")) return;
  map.addSource(SOURCE_ROUTE + "-line", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  map.addLayer({
    id: LAYER_ROUTE_LINE,
    type: "line",
    source: SOURCE_ROUTE + "-line",
    paint: {
      "line-color": ROUTE_DRAW_LINE_COLOR,
      "line-width": 4,
      "line-opacity": 0.9
    }
  });
  map.addSource(SOURCE_ROUTE + "-dot", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] }
  });
  map.addLayer({
    id: LAYER_ROUTE_DOT,
    type: "circle",
    source: SOURCE_ROUTE + "-dot",
    paint: {
      "circle-radius": 6,
      "circle-color": ROUTE_DRAW_POINT_COLOR,
      "circle-stroke-color": ROUTE_DRAW_POINT_STROKE,
      "circle-stroke-width": 3
    }
  });
}
function onMapClick(event: MapMouseEvent): void {
  const { lng, lat } = event.lngLat;
  vertices.value = [...vertices.value, { lng, lat }];
  drawing.value = true;
  outOfRange.value = !inValidRange({ lng, lat });
  if (handle?.map) renderRoute(handle.map);
}
function finishDraw(): void {
  if (vertices.value.length < 2) {
    ElMessage.warning("至少点击 2 个点才能形成路线");
    return;
  }
  drawing.value = false;
}
function undo(): void {
  vertices.value = vertices.value.slice(0, -1);
  drawing.value = vertices.value.length > 0;
  if (handle?.map) renderRoute(handle.map);
}
function clearAll(): void {
  vertices.value = [];
  drawing.value = false;
  outOfRange.value = false;
  if (handle?.map) renderRoute(handle.map);
}
async function mountMap(): Promise<void> {
  const host = mapHost.value;
  if (!host || handle) return;
  controller = new AbortController();
  const initial = parseInitialScope(props.initialScope);
  vertices.value = initial;
  drawing.value = false;
  text.value = props.initialText ?? "";
  outOfRange.value = initial.some(p => !inValidRange(p));
  const center: [number, number] = initial.length
    ? [initial[0].lng, initial[0].lat]
    : MAP_CENTER;
  handle = createBaseMap(host, {
    center,
    zoom: initial.length ? 15 : MAP_START_ZOOM,
    onReady: async (map: LibreMap) => {
      if (initial.length >= 2) {
        const lngs = initial.map(p => p.lng);
        const lats = initial.map(p => p.lat);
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
      setupRouteLayers(map);
      renderRoute(map);
      map.on("click", onMapClick);
      map.on("dblclick", finishDraw);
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
function buildScopeJson(): string {
  const polyline = vertices.value.map(p => {
    const proj = lngLatToProjected(p);
    return {
      x: Number(proj.x.toFixed(2)),
      y: Number(proj.y.toFixed(2)),
      hasSignIn: 0,
      signInTime: ""
    };
  });
  return JSON.stringify({ polyline });
}
function confirm(): void {
  if (vertices.value.length < 2) {
    ElMessage.warning("请先画一条至少 2 个点的路线");
    return;
  }
  if (outOfRange.value) {
    ElMessage.warning("路线超出可转换的城区范围，请在本市内重新绘制");
    return;
  }
  emit("save", { text: text.value.trim(), mapScopeJson: buildScopeJson() });
  emit("update:visible", false);
}
const pointCountText = computed(() => `${vertices.value.length} 个定位点`);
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
    :title="`巡检路线编辑 · ${planId}`"
    width="82%"
    top="6vh"
    append-to-body
    :close-on-click-modal="false"
    class="l3-dialog"
    @update:model-value="emit('update:visible', $event)"
    @closed="disposeMap"
  >
    <div class="route-draw">
      <div class="route-draw__map-wrap">
        <div ref="mapHost" class="route-draw__map" />
        <div class="route-draw__tools">
          <el-button size="small" :disabled="!vertices.length" @click="undo">
            撤销上一点
          </el-button>
          <el-button
            size="small"
            :disabled="!vertices.length"
            @click="clearAll"
          >
            清空重画
          </el-button>
          <el-button
            size="small"
            type="primary"
            plain
            :disabled="vertices.length < 2"
            @click="finishDraw"
          >
            完成绘制
          </el-button>
        </div>
        <div class="route-draw__hint">
          在地图上逐点点击绘制巡检路线（{{ pointCountText
          }}{{ drawing ? "，双击结束" : "" }}）；蓝色连线的点会保存到该计划。
        </div>
        <p v-if="outOfRange" class="route-draw__warn">
          有定位点超出可转换的城区范围（约经度 116.10~116.28、纬度
          39.86~39.96），保存前请移回范围内。
        </p>
      </div>
      <div class="route-draw__side">
        <label class="route-draw__label">路线文字描述</label>
        <el-input
          v-model="text"
          type="textarea"
          :rows="6"
          placeholder="例如：管线 A · 沿青春路巡检至气象局"
        />
        <p class="route-draw__note">
          文字说明与折线会一起保存，不影响计划审批状态。
        </p>
      </div>
    </div>
    <template #footer>
      <el-button @click="cancel">取消</el-button>
      <el-button
        type="primary"
        :disabled="vertices.length < 2 || outOfRange || !mapReady"
        @click="confirm"
      >
        保存路线
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
.route-draw {
  display: flex;
  gap: 16px;
  min-height: 62vh;

  &__map-wrap {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  &__map {
    position: absolute;
    inset: 0;
    background: var(--l3-map-bg);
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
    bottom: 10px;
    left: 10px;
    right: 10px;
    z-index: 5;
    padding: 6px 10px;
    font-size: 12px;
    color: var(--l3-color-text);
    background: rgb(255 255 255 / 90%);
    border-radius: 4px;
  }

  &__warn {
    position: absolute;
    top: 52px;
    left: 10px;
    right: 10px;
    z-index: 5;
    margin: 0;
    padding: 6px 10px;
    font-size: 12px;
    color: var(--el-color-danger-dark-2);
    background: var(--el-color-danger-light-9);
    border-radius: 4px;
  }

  &__side {
    width: 260px;
    flex: 0 0 260px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__label {
    font-size: 13px;
    font-weight: 600;
  }

  &__note {
    margin: 0;
    font-size: 12px;
    line-height: 1.7;
    color: var(--l3-color-text-secondary);

    code {
      color: var(--l3-color-primary);
    }
  }
}
</style>
