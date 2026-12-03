<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch, nextTick } from "vue";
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
import { locationEventAddr } from "@/api/dispatchEvent";
const props = withDefaults(
  defineProps<{
    visible: boolean;
    eventId: string;
    initial?: [number, number] | null;
  }>(),
  { initial: null }
);
const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  (e: "done"): void;
}>();
const mapHost = ref<HTMLDivElement>();
let handle: BaseMapHandle | null = null;
const mapReady = ref(false);
const picked = ref<[number, number] | null>(props.initial ?? null);
const submitting = ref(false);
let controller = new AbortController();
const PICK_SOURCE = "coord-pick";
const PICK_LAYER = "coord-pick-dot";
function setMarker(map: LibreMap, lng: number, lat: number): void {
  const fc = {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [lng, lat] },
        properties: {}
      }
    ]
  };
  const source = map.getSource(PICK_SOURCE) as GeoJSONSource | undefined;
  if (source) source.setData(fc);
  else {
    map.addSource(PICK_SOURCE, { type: "geojson", data: fc });
    map.addLayer({
      id: PICK_LAYER,
      type: "circle",
      source: PICK_SOURCE,
      paint: {
        "circle-color": "#ff5a5f",
        "circle-radius": 9,
        "circle-stroke-color": "#0b1020",
        "circle-stroke-width": 2
      }
    });
  }
}
function onMapClick(event: MapMouseEvent): void {
  const { lng, lat } = event.lngLat;
  picked.value = [lng, lat];
  if (handle?.map) setMarker(handle.map, lng, lat);
}
async function mountMap(): Promise<void> {
  const host = mapHost.value;
  if (!host || handle) return;
  controller = new AbortController();
  handle = createBaseMap(host, {
    center: props.initial ?? MAP_CENTER,
    zoom: props.initial ? 16 : MAP_START_ZOOM,
    onReady: async (map: LibreMap) => {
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
      if (props.initial) setMarker(map, props.initial[0], props.initial[1]);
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
async function confirm(): Promise<void> {
  if (!picked.value) {
    ElMessage.warning("请先在地图上点选坐标");
    return;
  }
  const [x, y] = picked.value;
  submitting.value = true;
  const outcome = await locationEventAddr(
    props.eventId,
    x,
    y,
    controller.signal
  );
  submitting.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(`坐标回填失败：${outcome.message}`);
    return;
  }
  ElMessage.success("坐标已回填");
  emit("update:visible", false);
  emit("done");
}
function cancel(): void {
  emit("update:visible", false);
}
watch(
  () => props.visible,
  visible => {
    if (visible) {
      picked.value = props.initial ?? null;
      nextTick(() => void mountMap());
    } else {
      disposeMap();
    }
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
    title="坐标选点"
    width="76%"
    top="8vh"
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="emit('update:visible', $event)"
    @closed="disposeMap"
  >
    <div class="coord-pick">
      <div ref="mapHost" class="coord-pick__map" />
      <div class="coord-pick__hint">
        在地图上点击要回填的坐标（与主图同一套底图）
      </div>
    </div>
    <template #footer>
      <span class="coord-pick__coords">
        已选：{{
          picked ? `${picked[0].toFixed(6)}, ${picked[1].toFixed(6)}` : "未选择"
        }}
      </span>
      <el-button @click="cancel">取消</el-button>
      <el-button
        type="primary"
        :loading="submitting"
        :disabled="!picked"
        @click="confirm"
        >确认坐标</el-button
      >
    </template>
  </el-dialog>
</template>

<style lang="scss" scoped>
.coord-pick {
  position: relative;
  height: 68vh;

  &__map {
    position: absolute;
    inset: 0;
    background: #0b1020;
  }

  &__hint {
    position: absolute;
    top: 12px;
    left: 12px;
    z-index: 5;
    padding: 6px 12px;
    border-radius: 6px;
    background: rgba(11, 16, 32, 0.78);
    color: #cdd6f4;
    font-size: 13px;
    pointer-events: none;
  }

  &__coords {
    margin-right: auto;
    color: #9aa6c2;
    font-size: 13px;
  }
}
</style>
