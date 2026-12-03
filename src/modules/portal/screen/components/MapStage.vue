<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import type { Map as LibreMap } from "maplibre-gl";
import { createBaseMap, type BaseMapHandle } from "@/shared/gis/map/createMap";
import { publicUrl } from "@/shared/gis/layers/layerData";
import type {
  RawFeature,
  RawFeatureCollection,
  RawPipeProperties
} from "@/api/gis";
import {
  OV_LAYER_PIPE_GLOW,
  OV_LAYER_PIPE_LINE,
  OV_SOURCE_GREEN,
  OV_SOURCE_ROAD,
  OV_SOURCE_WATER,
  overviewStyle
} from "../map/overviewStyle";
import type { PipeOverlay } from "../map/deckOverlay";
import {
  PIPE_EXAGGERATION_DEFAULT,
  PIPE_MAX_LIFT_PER_FACTOR,
  buildPipe3dPaths,
  type Pipe3dStatus
} from "../map/pipe3d";
import {
  OV_DEM_TILEJSON,
  add3dLayers,
  loadDemTiles,
  remove3dLayers,
  type DemTileSpec
} from "../map/overview3dLayers";
import {
  VIEW2D,
  VIEW3D,
  enter3d,
  exit3d,
  loadBuildings,
  setBuildings,
  type TerrainStatus
} from "../map/terrain3d";
import {
  fitToDistrict,
  nearestPipe,
  setBoundary,
  setOverviewBasemap,
  setPipes
} from "../map/pipeLayers";
defineOptions({ name: "MapStage" });
const props = defineProps<{
  boundary: RawFeatureCollection<Record<string, unknown>> | null;
  pipes: RawFeatureCollection<RawPipeProperties> | null;
  mode?: "2d" | "3d";
  exaggeration?: number;
}>();
const emit = defineEmits<{
  (e: "ready", map: LibreMap): void;
  (e: "fatal", message: string): void;
  (e: "error", message: string): void;
  (e: "pipe-click", feature: RawFeature<RawPipeProperties>): void;
  (e: "blank"): void;
  (e: "terrain", payload: TerrainStatus): void;
  (e: "pipes3d", payload: Pipe3dStatus): void;
}>();
const container = ref<HTMLElement | null>(null);
const mapRef = shallowRef<LibreMap | null>(null);
let handle: BaseMapHandle | null = null;
let observer: ResizeObserver | null = null;
let loaded = false;
let buildingsState: "idle" | "loading" | "ready" | "error" = "idle";
let buildingsCount = 0;
let buildingsData: RawFeatureCollection<Record<string, unknown>> | null = null;
let abortBuildings: AbortController | null = null;
let demSpec: DemTileSpec | null = null;
let demLoading: Promise<DemTileSpec> | null = null;
let pipeOverlay: PipeOverlay | null = null;
function moveDuration(): number {
  if (typeof window === "undefined") return 0;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ? 0
    : 700;
}
function applyData(map: LibreMap) {
  if (!loaded) return;
  if (props.boundary) setBoundary(map, props.boundary);
  if (props.pipes) setPipes(map, props.pipes);
}
const OV_BASEMAP_FILES: Array<{
  source: string;
  file: string;
}> = [
  { source: OV_SOURCE_GREEN, file: "gis/overview/green.json" },
  { source: OV_SOURCE_WATER, file: "gis/overview/water.json" },
  { source: OV_SOURCE_ROAD, file: "gis/overview/road.json" }
];
let basemapRequested = false;
async function ensureOverviewBasemap(map: LibreMap): Promise<void> {
  if (basemapRequested) return;
  basemapRequested = true;
  await Promise.all(
    OV_BASEMAP_FILES.map(async ({ source, file }) => {
      try {
        const response = await fetch(publicUrl(file));
        if (!response.ok) return;
        const collection: unknown = await response.json();
        if (loaded) setOverviewBasemap(map, source, collection);
      } catch {}
    })
  );
}
async function ensureBuildings(map: LibreMap) {
  if (buildingsState === "loading") return;
  if (buildingsState === "ready" && buildingsData) {
    setBuildings(map, buildingsData);
    return;
  }
  if (buildingsState === "error") return;
  buildingsState = "loading";
  emit("terrain", { state: "loading" });
  abortBuildings = new AbortController();
  const outcome = await loadBuildings(abortBuildings.signal);
  abortBuildings = null;
  if (!outcome.ok) {
    buildingsState = "error";
    emit("terrain", {
      state: "error",
      message: outcome.message || "建筑面不可用"
    });
    return;
  }
  buildingsData = outcome.data;
  buildingsCount = outcome.data.features.length;
  setBuildings(map, outcome.data);
  buildingsState = "ready";
  emit("terrain", { state: "ready", buildings: buildingsCount });
}
function set2dPipeLayers(map: LibreMap, visible: boolean): void {
  const value = visible ? "visible" : "none";
  for (const id of [OV_LAYER_PIPE_GLOW, OV_LAYER_PIPE_LINE]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", value);
  }
}
function syncPipes3d(map: LibreMap): void {
  const result = buildPipe3dPaths(
    props.pipes,
    props.exaggeration ?? PIPE_EXAGGERATION_DEFAULT
  );
  if (pipeOverlay) {
    pipeOverlay.setResult(result);
    set2dPipeLayers(map, false);
  }
  emit("pipes3d", {
    active: props.mode === "3d",
    overlay: Boolean(pipeOverlay),
    counts: result.counts,
    elevation: result.elevation,
    exaggeration: result.exaggeration,
    baseElevation: result.baseElevation,
    maxLift: result.maxLift
  });
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__ovPipe3d = result;
  }
}
function ensureDem(): Promise<DemTileSpec> {
  if (demSpec) return Promise.resolve(demSpec);
  if (!demLoading) {
    demLoading = loadDemTiles(publicUrl(OV_DEM_TILEJSON))
      .then(spec => {
        demSpec = spec;
        return spec;
      })
      .finally(() => {
        demLoading = null;
      });
  }
  return demLoading;
}
async function applyMode(map: LibreMap) {
  if (!loaded) return;
  if (props.mode === "3d") {
    emit("terrain", { state: "loading" });
    let spec: DemTileSpec;
    try {
      spec = await ensureDem();
    } catch (error) {
      emit("terrain", {
        state: "error",
        message: `地形不可用：${String((error as Error)?.message ?? error)}`
      });
      return;
    }
    if (props.mode !== "3d" || !loaded) return;
    add3dLayers(map, spec);
    enter3d(map);
    map.dragRotate.enable();
    map.touchPitch.enable();
    map.touchZoomRotate.enableRotation();
    map.setMaxPitch(75);
    map.easeTo({ ...VIEW3D, duration: moveDuration() });
    if (!pipeOverlay) {
      const { attachPipeOverlay } = await import("../map/deckOverlay");
      if (props.mode !== "3d" || !loaded) return;
      pipeOverlay = attachPipeOverlay(map);
    }
    syncPipes3d(map);
    void ensureBuildings(map);
    return;
  }
  pipeOverlay?.dispose();
  pipeOverlay = null;
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__ovPipe3d = null;
  }
  set2dPipeLayers(map, true);
  emit("pipes3d", {
    active: false,
    overlay: false,
    counts: { total: 0, value: 0, missing: 0, bad: 0, invalid: 0 },
    elevation: null,
    exaggeration: props.exaggeration ?? PIPE_EXAGGERATION_DEFAULT,
    baseElevation: 0,
    maxLift:
      PIPE_MAX_LIFT_PER_FACTOR *
      (props.exaggeration ?? PIPE_EXAGGERATION_DEFAULT)
  });
  exit3d(map);
  remove3dLayers(map);
  map.easeTo({
    pitch: VIEW2D.pitch,
    bearing: VIEW2D.bearing,
    duration: moveDuration()
  });
  map.setMaxPitch(0);
  map.dragRotate.disable();
  map.touchPitch.disable();
  map.touchZoomRotate.disableRotation();
  emit("terrain", { state: "off" });
}
watch(
  () => props.boundary,
  () => {
    if (mapRef.value) applyData(mapRef.value);
  }
);
watch(
  () => props.pipes,
  () => {
    if (!mapRef.value) return;
    applyData(mapRef.value);
    if (props.mode === "3d") syncPipes3d(mapRef.value);
  }
);
watch(
  () => props.exaggeration,
  () => {
    if (mapRef.value && props.mode === "3d") syncPipes3d(mapRef.value);
  }
);
watch(
  () => props.mode,
  () => {
    if (mapRef.value) applyMode(mapRef.value);
  }
);
onMounted(() => {
  if (!container.value) return;
  try {
    handle = createBaseMap(container.value, {
      style: overviewStyle(),
      interactive3d: true,
      maxPitch: 75,
      zoomControl: false,
      onReady: map => {
        loaded = true;
        fitToDistrict(map);
        applyData(map);
        void ensureOverviewBasemap(map);
        applyMode(map);
        if (import.meta.env.DEV) {
          (window as unknown as Record<string, unknown>).__ovMap = map;
        }
        emit("ready", map);
        map.on("click", event => {
          const hit = nearestPipe(
            map,
            event.point,
            props.pipes?.features ?? []
          );
          if (!hit) {
            emit("blank");
            return;
          }
          emit("pipe-click", hit);
        });
      },
      onError: message => emit("error", message),
      onFatal: message => emit("fatal", message)
    });
    mapRef.value = handle.map;
    observer = new ResizeObserver(() => mapRef.value?.resize());
    observer.observe(container.value);
  } catch (error) {
    emit(
      "fatal",
      `地图初始化失败：${String((error as Error)?.message ?? error)}`
    );
  }
});
onBeforeUnmount(() => {
  abortBuildings?.abort();
  abortBuildings = null;
  pipeOverlay?.dispose();
  pipeOverlay = null;
  if (import.meta.env.DEV) {
    delete (window as unknown as Record<string, unknown>).__ovMap;
  }
  observer?.disconnect();
  observer = null;
  handle?.dispose();
  handle = null;
  loaded = false;
  mapRef.value = null;
});
defineExpose({ map: mapRef });
</script>

<template>
  <div
    ref="container"
    class="ov-map"
    role="application"
    :aria-label="
      mode === '3d'
        ? '总览态势地图（只读，三维地形）'
        : '总览态势地图（只读，2D 正射）'
    "
  />
</template>
