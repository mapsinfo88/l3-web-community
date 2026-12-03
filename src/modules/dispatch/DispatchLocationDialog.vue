<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import IconLocationFilled from "~icons/ep/location-filled";
import IconEditPen from "~icons/ep/edit-pen";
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
export interface DispatchLocationValue {
  addr: string;
  x?: number;
  y?: number;
}
const props = withDefaults(
  defineProps<{
    visible: boolean;
    title?: string;
    modelValue: DispatchLocationValue;
  }>(),
  { title: "位置信息" }
);
const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  (e: "confirm", value: DispatchLocationValue): void;
}>();
const addrDraft = ref("");
const picked = ref<[number, number] | null>(null);
const mapHost = ref<HTMLDivElement>();
let handle: BaseMapHandle | null = null;
let controller = new AbortController();
let resizeObserver: ResizeObserver | null = null;
const PICK_SOURCE = "dispatch-location-pick";
const PICK_LAYER = "dispatch-location-pick-dot";
function initialCoord(): [number, number] | null {
  const x = props.modelValue?.x;
  const y = props.modelValue?.y;
  if (
    typeof x === "number" &&
    typeof y === "number" &&
    Number.isFinite(x) &&
    Number.isFinite(y)
  )
    return [x, y];
  return null;
}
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
  const initial = picked.value;
  handle = createBaseMap(host, {
    center: initial ?? MAP_CENTER,
    zoom: initial ? 16 : MAP_START_ZOOM,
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
      if (picked.value) setMarker(map, picked.value[0], picked.value[1]);
      map.on("click", onMapClick);
    },
    onError: message => ElMessage.warning(message)
  });
}
function disposeMap(): void {
  controller.abort();
  handle?.dispose();
  handle = null;
}
function confirm(): void {
  if (!addrDraft.value.trim() && !picked.value) {
    ElMessage.warning("请填写地址或在地图上点选坐标");
    return;
  }
  emit("confirm", {
    addr: addrDraft.value.trim(),
    x: picked.value?.[0],
    y: picked.value?.[1]
  });
  emit("update:visible", false);
}
function cancel(): void {
  emit("update:visible", false);
}
watch(
  () => props.visible,
  visible => {
    if (visible) {
      addrDraft.value = props.modelValue?.addr ?? "";
      picked.value = initialCoord();
      nextTick(() => void mountMap());
    } else {
      disposeMap();
    }
  },
  { immediate: true }
);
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
    :title="title"
    width="76%"
    top="8vh"
    append-to-body
    :close-on-click-modal="false"
    class="wb-dispatch-location"
    @update:model-value="emit('update:visible', $event)"
    @closed="disposeMap"
  >
    <div class="wb-dispatch-location__body">
      <label class="wb-dispatch-location__addr">
        <span class="wb-dispatch-location__label">
          <IconEditPen /> 详细地址
        </span>
        <el-input
          v-model="addrDraft"
          placeholder="输入详细地址，或在下方地图上点选坐标"
          clearable
        />
      </label>
      <div ref="mapHost" class="wb-dispatch-location__map" />
      <p class="wb-dispatch-location__hint">
        <IconLocationFilled />
        在地图上点击可重新选点；地址文本与坐标一起作为工单位置提交。
      </p>
    </div>
    <template #footer>
      <span class="wb-dispatch-location__coords">
        已选：{{
          picked ? `${picked[0].toFixed(6)}, ${picked[1].toFixed(6)}` : "未选点"
        }}
      </span>
      <el-button @click="cancel">取消</el-button>
      <el-button type="primary" @click="confirm">保存位置</el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss" scoped>
.wb-dispatch-location {
  &__body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__addr {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__map {
    position: relative;
    height: 58vh;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background: #0b1020;
    overflow: hidden;
  }

  &__hint {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &__coords {
    margin-right: auto;
    color: var(--el-text-color-secondary);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
}
</style>
