<script setup lang="ts">
import {
  computed,
  markRaw,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch
} from "vue";
import { useRoute, useRouter } from "vue-router";
import type {
  GeoJSONSource,
  Map as LibreMap,
  MapGeoJSONFeature,
  MapMouseEvent,
  Point
} from "maplibre-gl";
import { ElMessage, ElMessageBox } from "element-plus";
import RightDock from "@/modules/gis/console/RightDock.vue";
import AttributeQueryDrawer from "@/modules/gis/console/AttributeQueryDrawer.vue";
import DeviceQueryDrawer from "@/modules/gis/console/DeviceQueryDrawer.vue";
import RoadQueryDrawer from "@/modules/gis/console/RoadQueryDrawer.vue";
import StatsQueryDrawer from "@/modules/gis/console/StatsQueryDrawer.vue";
import TopNav from "@/modules/gis/console/TopNav.vue";
import AccountMenu from "@/components/AccountMenu.vue";
import LegendCard from "@/modules/gis/console/LegendCard.vue";
import MapScale from "@/modules/gis/console/MapScale.vue";
import MapTools from "@/modules/gis/console/MapTools.vue";
import FeatureSummaryCard from "@/modules/gis/workspace/FeatureSummaryCard.vue";
import MeasureCard from "@/modules/gis/workspace/MeasureCard.vue";
import { readoutOf } from "@/modules/gis/workspace/measureSession";
import {
  summarizeSelected,
  type ElementSummary
} from "@/modules/gis/workspace/summary";
import {
  INITIAL_STATE,
  MEASURE_ITEMS,
  currentAnalysisItem,
  enterAnalysis,
  enterMeasure,
  exitMode,
  modeLabel,
  selectionLive,
  setCursor,
  type AnalysisKind,
  type CursorMode,
  type MeasureKind,
  type WorkspaceState
} from "@/modules/gis/workspace/modes";
import {
  analysisFeatures,
  analysisReadout,
  applyCoverScope,
  applyDemolitionScope,
  applyFirePoint,
  applyRegionScope,
  bufferZoneOf,
  isBatchKind,
  isPlanKind,
  needsTopology,
  pickAnalysis,
  resetAnalysis,
  restorePlan,
  setBatchRadius,
  setBufferMembership,
  setBufferRadius,
  setFireEdge,
  setFireRadius,
  startAnalysis,
  startBufferRoad,
  toggleFailedValve,
  type AnalysisData,
  type AnalysisSession
} from "@/modules/gis/workspace/analysisSession";
import {
  defaultPlanName,
  encodeBurst,
  planNameProblem,
  planRowsOfKind,
  type ValvePlanUiState
} from "@/modules/gis/workspace/valvePlan";
import { buildTopology, type Topology } from "@/shared/gis/analysis/topology";
import type { BufferMembership } from "@/shared/gis/analysis/spi";
import type { Position } from "@/shared/gis/analysis/measure";
import {
  BufferZoneOverlay,
  bufferZoneBounds
} from "@/shared/gis/map/bufferZoneOverlay";
import {
  addVertex,
  finishSession,
  pickSubject,
  sessionFeatures,
  startSession,
  subjectOf,
  type MeasureSession
} from "@/modules/gis/workspace/measureSession";
import {
  EMPTY_STATS,
  statsInExtent,
  type ExtentStats
} from "@/modules/gis/console/extentStats";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { locationEventAddr } from "@/api/dispatchEvent";
import {
  deleteValvePlan,
  listValvePlans,
  queryByAttribute,
  queryByRoad,
  readValvePlan,
  saveValvePlan,
  statsFacets,
  statsPipes
} from "@/api/gis";
import type {
  AttributeQueryParams,
  RawAttributeQueryResult,
  RawFeature,
  RawFeatureCollection,
  RawPipeProperties,
  RawPointProperties,
  RawRoadQueryResult,
  RawStatsFacets,
  RawValvePlanRow,
  ValvePlanKind
} from "@/api/gis";
import {
  DEFAULT_BUFFER_KM,
  extentOf,
  highlightFeatures,
  normalizeBufferKm,
  normalizeRoadKeyword,
  type RoadQueryState
} from "@/modules/query/road/roadQuery";
import {
  boundsOfFeatures,
  filterFeatures,
  type QueryBounds,
  type QueryFeature,
  type QueryKindFilter,
  type QueryRow
} from "@/modules/query/shared/rows";
import {
  EMPTY_FILTERS as EMPTY_ATTRIBUTE_FILTERS,
  LIMIT_DEFAULT,
  attributeBounds,
  attributeFeatures,
  type AttributeQueryState
} from "@/modules/query/attribute/attributeQuery";
import {
  DEFAULT_STATS_FILTERS,
  defaultFiltersFor,
  type StatsMode,
  type StatsQueryState,
  type StatsScopeRequest
} from "@/modules/query/stats/statsQuery";
import {
  DEFAULT_DEVICE_FILTERS,
  computeDeviceStats,
  deviceRows as toDeviceRows,
  deviceTypes as deviceTypesOf,
  type DeviceFilters,
  type DeviceQueryState,
  type DeviceRow
} from "@/modules/query/device/deviceStats";
import {
  addPoint as addScopePoint,
  dropRepeatedTail,
  finishDraw as finishScopeDraw,
  moveCursor as moveScopeCursor,
  ringsOf as scopeRingsOf,
  scopeFeatures,
  scopeHint,
  scopeInfoOf,
  shapeLabel,
  startDraw as startScopeDraw,
  type ScopeDraw,
  type ScopeLngLat,
  type ScopeShape
} from "@/modules/query/shared/scopeDraw";
import {
  DEFAULT_QUERY_MODE,
  findQueryMenuItem,
  isDrawerMode,
  type QueryMode
} from "@/modules/gis/console/queryMenu";
import { createBaseMap, type BaseMapHandle } from "@/shared/gis/map/createMap";
import {
  HIT_LAYERS,
  LAYER_DISTRICT_FILL,
  LAYER_DISTRICT_OUTLINE,
  LAYER_DEVICES,
  LAYER_POINTS_ICON,
  LAYER_PIPES,
  SOURCE_ANALYSIS,
  SOURCE_DEVICES,
  SOURCE_DISTRICT,
  SOURCE_HIGHLIGHT,
  SOURCE_MEASURE,
  SOURCE_POINTS,
  SOURCE_PIPES,
  SOURCE_ROAD,
  SOURCE_SCOPE,
  SOURCE_SECTION_CUT,
  TOPO_HIT_LAYERS
} from "@/shared/gis/map/baselineStyle";
import { sectionCutFeatures } from "@/shared/gis/map/sectionCutFeatures";
import type { CutLine } from "@/shared/gis/analysis/sectionNetwork";
import { cancelFlash, flashFeature } from "@/shared/gis/map/flash";
import { publicUrl } from "@/shared/gis/layers/layerData";
import {
  PIPE_EXTENT,
  PILOT_TILE_MIN_ZOOM,
  DISTRICT_EXTENT,
  FULL_VIEW_PADDING,
  padBounds
} from "@/shared/gis/map/extent";
import { GIS_LAYERS, type GisLayerSpec } from "@/shared/gis/spec/layerManifest";
import {
  featureCenter,
  loadBoundary,
  loadDevicePoints,
  loadPipeLines,
  loadPipePoints,
  type AnyFeature
} from "@/shared/gis/layers/layerData";
import { pointVisibleFilter } from "@/shared/gis/layers/classifyPaint";
import {
  pointIconName,
  registerPointIcons,
  valveStateIconName
} from "@/shared/gis/layers/pointIcons";
import {
  skippedNote,
  toDeviceFeatures,
  type DeviceFeature,
  type DeviceSkipped
} from "@/shared/gis/layers/devicePoints";
import {
  findFeature,
  parseFocusQuery,
  type FocusField
} from "@/shared/gis/layers/focus";
import {
  addBasemapLayers,
  entriesOf,
  loadBasemapFeatures,
  loadBasemapManifest,
  pilotVisible,
  type BasemapBounds,
  type BasemapLayerEntry,
  type BasemapManifest
} from "@/shared/gis/layers/basemapSource";
import {
  activeBar,
  basemapNoteText,
  beginDownload,
  emptyProgress,
  markRendered,
  progressFromManifest,
  settleLayer,
  type BasemapGroup,
  type BasemapProgress
} from "@/shared/gis/layers/basemapProgress";
const BASEMAP_DIR = "gis/basemap";
const BASEMAP_MANIFEST_URL = `${BASEMAP_DIR}/manifest.json`;
const BUILDINGS_URL = "gis/buildings/shijingshan-buildings.json";
const BUILDINGS_SOURCE = "basemap-buildings";
const LAYER_BUILDINGS = "basemap-buildings-fill";
const BUILDINGS_MIN_ZOOM = 14;
defineOptions({ name: "GisIndex" });
const route = useRoute();
const router = useRouter();
const mapHost = ref<HTMLDivElement>();
const mapError = ref("");
const mapReady = ref(false);
const loading = ref(false);
const dockTab = ref<"layers" | "query" | "analysis" | null>(null);
const scaleInfo = ref<{
  text: string;
  width: number;
}>({ text: "—", width: 0 });
function updateScale(map: LibreMap): void {
  const { lat } = map.getCenter();
  const zoom = map.getZoom();
  const metersPerPixel =
    (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  const targetPx = 80;
  const raw = metersPerPixel * targetPx;
  const pow10 = Math.pow(10, Math.floor(Math.log10(raw)));
  const frac = raw / pow10;
  const niceFrac = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 5 ? 5 : 10;
  const niceDistance = niceFrac * pow10;
  scaleInfo.value = {
    text:
      niceDistance >= 1000
        ? `${(niceDistance / 1000).toString()} km`
        : `${niceDistance.toString()} m`,
    width: niceDistance / metersPerPixel
  };
}
let handle: BaseMapHandle | null = null;
let bufferOverlay: BufferZoneOverlay | null = null;
let disposed = false;
const controller = new AbortController();
type Feature = AnyFeature | DeviceFeature;
const districtData = ref<RawFeatureCollection<Record<string, unknown>> | null>(
  null
);
const pipeData = ref<RawFeature<RawPipeProperties>[]>([]);
const pointData = ref<RawFeature<RawPointProperties>[]>([]);
const deviceData = ref<DeviceFeature[]>([]);
const deviceSkipped = ref<DeviceSkipped>({
  category: 0,
  noCoord: 0,
  outOfBox: 0
});
const districtView = ref<StateView>(loadingView());
const pipesView = ref<StateView>(loadingView());
const pointsView = ref<StateView>(loadingView());
const devicesView = ref<StateView>(loadingView());
const basemapView = ref<StateView>(loadingView());
const basemapManifest = ref<BasemapManifest | null>(null);
const loadedBasemap = ref(new Set<string>());
const loadingBasemap = new Set<string>();
const basemapProgress = ref<BasemapProgress>(emptyProgress());
const visible = reactive<Record<string, boolean>>(
  Object.fromEntries(GIS_LAYERS.map(layer => [layer.id, layer.defaultOn]))
);
const selected = ref<Feature | null>(null);
const selectedLayer = ref<GisLayerSpec | null>(null);
const mode = ref<WorkspaceState>(INITIAL_STATE);
const session = ref<MeasureSession | null>(null);
const analysis = ref<AnalysisSession | null>(null);
interface SummaryPopover {
  summary: ElementSummary;
  title: string;
  x: number;
  y: number;
  bounds: {
    width: number;
    height: number;
  };
}
const EMPTY_BOUNDS = { width: 0, height: 0 };
const popover = ref<SummaryPopover | null>(null);
watch(mode, next => {
  if (!selectionLive(next)) popover.value = null;
});
const topology = shallowRef<Topology | null>(null);
const stats = ref<ExtentStats>(EMPTY_STATS);
const analysisView = computed(() => analysisReadout(analysis.value));
const sectionFeature = computed<RawFeature<RawPipeProperties> | null>(() => {
  const feature = selected.value;
  if (!feature || feature.geometry.type !== "LineString") return null;
  return feature as unknown as RawFeature<RawPipeProperties>;
});
const sectionOpen = ref(false);
const sectionCut = ref<CutLine | null>(null);
const cutPoints = ref<Position[]>([]);
const cutCursor = ref<Position | null>(null);
const cutDrawing = ref(false);
watch(dockTab, tab => {
  if (tab !== "analysis") sectionOpen.value = false;
});
const currentAnalysis = computed(() => currentAnalysisItem(mode.value));
const hasWorkTrace = computed(
  () =>
    mode.value.mode === "measure" ||
    mode.value.mode === "analysis" ||
    Boolean(selected.value) ||
    Boolean(session.value) ||
    Boolean(analysis.value)
);
const pipeById = computed(
  () =>
    new Map(
      pipeData.value.map(feature => [
        String(feature.properties.OBJECTID),
        feature
      ])
    )
);
const pointByNode = computed(() => {
  const index = new Map<string, RawFeature<RawPointProperties>>();
  for (const feature of pointData.value) {
    const nodeId = feature.properties.EXP_NO;
    if (typeof nodeId === "string" && nodeId !== "") index.set(nodeId, feature);
  }
  return index;
});
const roadNames = computed(() => {
  const names = new Set<string>();
  for (const feature of pipeData.value) {
    const road = feature.properties.ROAD;
    if (typeof road === "string" && road.trim() !== "") names.add(road);
  }
  return [...names].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
});
function analysisData(): AnalysisData {
  return { pipes: pipeData.value, points: pointData.value };
}
const basemapNote = computed(() => {
  const manifest = basemapManifest.value;
  if (!manifest) {
    return basemapView.value.state === "error"
      ? `底图清单没拿到：${basemapView.value.message}`
      : "底图清单还没拿到。";
  }
  return basemapNoteText({
    snapshotAt: manifest.snapshotAt,
    minZoom: PILOT_TILE_MIN_ZOOM,
    progress: basemapProgress.value,
    pilotChecked: visible["basemap-pilot-tile"] === true
  });
});
const basemapBar = computed(() => activeBar(basemapProgress.value));
const deviceNote = computed(() => skippedNote(deviceSkipped.value));
const currentMeasure = computed(() =>
  mode.value.measure
    ? MEASURE_ITEMS.find(item => item.kind === mode.value.measure)
    : null
);
const measureView = computed(() =>
  mode.value.mode === "measure" && session.value
    ? readoutOf(session.value)
    : null
);
const VISIBILITY_MAP: Record<string, string[]> = {
  district: [LAYER_DISTRICT_FILL, LAYER_DISTRICT_OUTLINE],
  pipes: [LAYER_PIPES],
  points: [LAYER_POINTS_ICON],
  devices: [LAYER_DEVICES]
};
const SPEC_BY_STYLE_LAYER: Record<string, string> = {
  [LAYER_PIPES]: "pipes",
  [LAYER_POINTS_ICON]: "points",
  [LAYER_DEVICES]: "devices"
};
function applyVisibility(): void {
  const map = handle?.map;
  if (!map || !mapReady.value) return;
  for (const [layerId, styleLayers] of Object.entries(VISIBILITY_MAP)) {
    const shown = visible[layerId];
    for (const styleLayer of styleLayers) {
      if (map.getLayer(styleLayer))
        map.setLayoutProperty(
          styleLayer,
          "visibility",
          shown ? "visible" : "none"
        );
    }
  }
  applyBasemapVisibility();
}
function applyBasemapVisibility(): void {
  const map = handle?.map;
  if (!map || !mapReady.value) return;
  for (const layer of map.getStyle().layers ?? []) {
    if (!layer.id.startsWith("basemap-")) continue;
    const pilot = layer.id.startsWith("basemap-pilot-");
    const on = pilot
      ? visible["basemap-pilot-tile"]
      : visible["basemap-district-scale"];
    map.setLayoutProperty(layer.id, "visibility", on ? "visible" : "none");
  }
}
const leftDrawer = ref<QueryMode | null>(null);
function drawerFlag(id: QueryMode) {
  return computed({
    get: () => leftDrawer.value === id,
    set: (next: boolean) => {
      if (next) leftDrawer.value = id;
      else if (leftDrawer.value === id) leftDrawer.value = null;
    }
  });
}
const roadDrawerOpen = drawerFlag("road");
const attrDrawerOpen = drawerFlag("attribute");
const statsMode = computed<StatsMode | null>(() => {
  const id = leftDrawer.value;
  return id === "length" ||
    id === "comprehensive" ||
    id === "regionLength" ||
    id === "regionComprehensive"
    ? id
    : null;
});
type DeviceStatsMode = "deviceCount" | "regionDeviceCount";
const deviceMode = computed<DeviceStatsMode | null>(() =>
  leftDrawer.value === "deviceCount" || leftDrawer.value === "regionDeviceCount"
    ? leftDrawer.value
    : null
);
const drawerWidth = computed(() => (statsMode.value ? 580 : 540));
const queryHighlights = ref<QueryFeature[]>([]);
const highlightOwner = ref<"road" | "attribute">("road");
const queryMode = ref<QueryMode>(DEFAULT_QUERY_MODE);
const roadQuery = reactive<RoadQueryState>({
  keyword: "",
  bufferKm: DEFAULT_BUFFER_KM,
  result: null,
  kind: "all",
  view: { state: "ready", message: "", retryable: false },
  loading: false,
  searched: false
});
const attributeQuery = reactive<AttributeQueryState>({
  filters: { ...EMPTY_ATTRIBUTE_FILTERS },
  result: null,
  kind: "all",
  view: { state: "ready", message: "", retryable: false },
  loading: false,
  searched: false
});
const queryHitCount = computed(() => {
  const kind =
    highlightOwner.value === "road" ? roadQuery.kind : attributeQuery.kind;
  return filterFeatures(queryHighlights.value, kind).length;
});
const facets = ref<RawStatsFacets | null>(null);
const facetsError = ref("");
let facetsLoading = false;
const statsQuery = reactive<StatsQueryState>({
  filters: { ...DEFAULT_STATS_FILTERS },
  result: null,
  view: { state: "ready", message: "", retryable: false },
  loading: false,
  searched: false
});
const deviceQuery = reactive<DeviceQueryState>({
  filters: { ...DEFAULT_DEVICE_FILTERS, types: [] },
  result: null,
  view: { state: "ready", message: "", retryable: false },
  loading: false,
  searched: false
});
const queryResultShown = computed(() => {
  switch (leftDrawer.value) {
    case "road":
      return roadQuery.searched;
    case "attribute":
      return attributeQuery.searched;
    case "length":
    case "comprehensive":
    case "regionLength":
    case "regionComprehensive":
      return statsQuery.searched;
    case "deviceCount":
    case "regionDeviceCount":
      return deviceQuery.searched;
    default:
      return false;
  }
});
const deviceQueryRows = computed<DeviceRow[]>(() =>
  toDeviceRows(pointData.value)
);
const deviceTypes = computed(() => deviceTypesOf(deviceQueryRows.value));
const scopeDraw = ref<ScopeDraw | null>(null);
const scopeRings = ref<number[][][] | null>(null);
const scopeDrawing = ref(false);
const scopeDoneDraw = ref<ScopeDraw | null>(null);
let scopeTarget: "cover" | "region" | "demolition" | null = null;
let scopeDoubleClickZoom: boolean | null = null;
const viewBox = ref<QueryBounds | null>(null);
function openQueryDrawer(id: QueryMode): void {
  if (!isDrawerMode(id)) return;
  leftDrawer.value = id;
  if (id === "attribute") void ensureFacets();
}
function closeQueryDrawer(): void {
  abortScopeDraw();
  leftDrawer.value = null;
}
async function ensureFacets(): Promise<void> {
  if (facets.value || facetsLoading) return;
  facetsLoading = true;
  facetsError.value = "";
  const outcome = await statsFacets(controller.signal);
  facetsLoading = false;
  if (isFailure(outcome)) {
    facetsError.value = `表单字典没取到：${outcome.message}`;
    return;
  }
  facets.value = outcome.data ?? null;
  if (!facets.value)
    facetsError.value = "表单字典为空，材质/类型下拉暂时不可用";
}
async function retryFacets(): Promise<void> {
  facets.value = null;
  facetsError.value = "";
  facetsLoading = false;
  await ensureFacets();
}
function fitBoundsOnMap(bounds: QueryBounds | null): void {
  const map = handle?.map;
  if (!bounds || !map) return;
  const leftPad = leftDrawer.value ? drawerWidth.value + 20 : 80;
  if (bounds.minX === bounds.maxX && bounds.minY === bounds.maxY) {
    map.easeTo({
      center: [bounds.minX, bounds.minY],
      zoom: 16.5,
      duration: 600,
      padding: { top: 0, bottom: 0, left: leftPad, right: 0 }
    });
    return;
  }
  map.fitBounds(
    padBounds(
      [
        [bounds.minX, bounds.minY],
        [bounds.maxX, bounds.maxY]
      ],
      0.2
    ),
    {
      padding: { top: 80, bottom: 80, left: leftPad, right: 80 },
      duration: 600,
      maxZoom: 17
    }
  );
}
function applyQueryHighlights(
  owner: "road" | "attribute",
  features: QueryFeature[],
  bounds: QueryBounds | null
): void {
  highlightOwner.value = owner;
  queryHighlights.value = features;
  setData(SOURCE_ROAD, features as never[]);
  fitBoundsOnMap(bounds ?? boundsOfFeatures(features));
}
function applyKindFilter(
  owner: "road" | "attribute",
  kind: QueryKindFilter
): void {
  if (highlightOwner.value !== owner || !queryHighlights.value.length) return;
  setData(SOURCE_ROAD, filterFeatures(queryHighlights.value, kind) as never[]);
}
function setData(sourceId: string, features: Feature[]): void {
  const source = handle?.map.getSource(sourceId) as GeoJSONSource | undefined;
  source?.setData({ type: "FeatureCollection", features } as never);
}
function flushSessionSources(): void {
  if (!mapReady.value) return;
  setData(SOURCE_MEASURE, sessionFeatures(session.value) as never[]);
  setData(
    SOURCE_ANALYSIS,
    analysisFeatures(
      analysis.value,
      pipeById.value,
      pointByNode.value
    ) as never[]
  );
  bufferOverlay?.setState(bufferZoneOf(analysis.value));
  flushScopeOnly();
  flushCutOnly();
}
function flushSources(): void {
  if (!mapReady.value) return;
  setData(SOURCE_DISTRICT, (districtData.value?.features ?? []) as never[]);
  setData(SOURCE_PIPES, pipeData.value as never[]);
  setData(SOURCE_POINTS, pointData.value as never[]);
  setData(SOURCE_DEVICES, deviceData.value as never[]);
  setData(SOURCE_HIGHLIGHT, selected.value ? [selected.value] : []);
  flushSessionSources();
  setData(SOURCE_ROAD, queryHighlights.value as never[]);
}
function flushScopeOnly(): void {
  if (!mapReady.value) return;
  setData(
    SOURCE_SCOPE,
    scopeFeatures(
      scopeDrawing.value ? scopeDraw.value : scopeDoneDraw.value
    ) as never[]
  );
}
function named(name: string, view: StateView): StateView {
  return view.state === "ready" || view.state === "loading"
    ? view
    : { ...view, message: `${name}：${view.message}` };
}
async function loadAll(): Promise<void> {
  loading.value = true;
  districtView.value = loadingView();
  pipesView.value = loadingView();
  pointsView.value = loadingView();
  devicesView.value = loadingView();
  basemapView.value = loadingView();
  const boundarySpec = GIS_LAYERS.find(layer => layer.id === "district");
  const [boundary, lines, points, devices, basemap] = await Promise.all([
    loadBoundary(
      boundarySpec?.url ?? "gis/boundary/xianjie.json",
      controller.signal
    ),
    loadPipeLines(undefined, controller.signal),
    loadPipePoints(undefined, controller.signal),
    loadDevicePoints(controller.signal),
    loadBasemapManifest(BASEMAP_MANIFEST_URL, controller.signal)
  ]);
  if (isFailure(boundary)) {
    districtData.value = null;
    districtView.value = named("区界", toStateView(boundary));
  } else {
    districtData.value = boundary.data;
    districtView.value = named(
      "区界",
      toStateView(boundary, !boundary.data.features.length)
    );
  }
  if (isFailure(lines)) {
    pipeData.value = [];
    pipesView.value = named("管线", toStateView(lines));
  } else {
    pipeData.value = lines.data.features;
    pipesView.value = named(
      "管线",
      toStateView(lines, !lines.data.features.length)
    );
  }
  if (isFailure(points)) {
    pointData.value = [];
    pointsView.value = named("管点", toStateView(points));
  } else {
    pointData.value = points.data.features;
    pointsView.value = named(
      "管点",
      toStateView(points, !points.data.features.length)
    );
  }
  if (isFailure(devices)) {
    deviceData.value = [];
    deviceSkipped.value = { category: 0, noCoord: 0, outOfBox: 0 };
    devicesView.value = named("监测设备", toStateView(devices));
  } else {
    const converted = toDeviceFeatures(devices.data);
    deviceData.value = converted.features;
    deviceSkipped.value = converted.skipped;
    devicesView.value = named(
      "监测设备",
      toStateView(devices, !converted.features.length)
    );
  }
  if (isFailure(basemap)) {
    basemapManifest.value = null;
    basemapView.value = named("底图", toStateView(basemap));
  } else {
    basemapManifest.value = basemap.data;
    basemapProgress.value = progressFromManifest(basemap.data);
    basemapView.value = named("底图", toStateView(basemap));
  }
  loading.value = false;
  topology.value = null;
  if (analysis.value) analysis.value = resetAnalysis(analysis.value);
  flushSources();
  refreshStats();
  void syncBasemap();
}
async function syncBasemap(): Promise<void> {
  const manifest = basemapManifest.value;
  if (!manifest) return;
  if (visible["basemap-district-scale"]) {
    await loadBasemapGroup(dueEntries(entriesOf(manifest, "L1")), "L1");
  }
  if (visible["basemap-pilot-tile"]) {
    await loadBasemapGroup(duePilotEntries(), "L2");
  }
}
function dueEntries(entries: BasemapLayerEntry[]): BasemapLayerEntry[] {
  const map = handle?.map;
  if (!map) return [];
  const zoom = map.getZoom();
  return entries.filter(entry => zoom >= entry.minzoom);
}
function duePilotEntries(): BasemapLayerEntry[] {
  const manifest = basemapManifest.value;
  const map = handle?.map;
  if (!manifest || !map) return [];
  const bounds = map.getBounds();
  const view: BasemapBounds = {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth()
  };
  return entriesOf(manifest, "L2").filter(entry =>
    pilotVisible(entry, map.getZoom(), view, PILOT_TILE_MIN_ZOOM)
  );
}
async function loadBasemapGroup(
  entries: BasemapLayerEntry[],
  group: BasemapGroup
): Promise<void> {
  const map = handle?.map;
  if (!map || !mapReady.value) return;
  const pending = entries.filter(
    entry => !loadedBasemap.value.has(entry.id) && !loadingBasemap.has(entry.id)
  );
  const inFlight = entries.filter(entry => loadingBasemap.has(entry.id)).length;
  const loadedCount = entries.filter(entry =>
    loadedBasemap.value.has(entry.id)
  ).length;
  if (!pending.length) {
    if (!inFlight) {
      basemapProgress.value = beginDownload(
        basemapProgress.value,
        group,
        0,
        loadedCount
      );
    }
    applyBasemapVisibility();
    return;
  }
  basemapProgress.value = beginDownload(
    basemapProgress.value,
    group,
    pending.length,
    loadedCount
  );
  pending.forEach(entry => loadingBasemap.add(entry.id));
  const results = await Promise.all(
    pending.map(async entry => ({
      entry,
      outcome: await loadBasemapFeatures(
        `${BASEMAP_DIR}/${entry.file}`,
        controller.signal
      )
    }))
  );
  results.forEach(({ entry, outcome }) => {
    loadingBasemap.delete(entry.id);
    basemapProgress.value = settleLayer(
      basemapProgress.value,
      group,
      !isFailure(outcome)
    );
    if (isFailure(outcome)) return;
    loadedBasemap.value.add(entry.id);
    addBasemapLayers(map, entry, outcome.data, LAYER_PIPES, LAYER_DEVICES);
  });
  applyBasemapVisibility();
  if (results.some(result => !isFailure(result.outcome))) {
    waitBasemapRendered(group);
  }
}
let buildingsLoading = false;
function syncBuildings(): void {
  const map = handle?.map;
  if (!map || !mapReady.value || disposed) return;
  if (!visible["basemap-district-scale"]) return;
  if (map.getZoom() < BUILDINGS_MIN_ZOOM) return;
  if (map.getLayer(LAYER_BUILDINGS) || buildingsLoading) return;
  buildingsLoading = true;
  try {
    if (!map.getSource(BUILDINGS_SOURCE)) {
      map.addSource(BUILDINGS_SOURCE, {
        type: "geojson",
        data: publicUrl(BUILDINGS_URL)
      });
    }
    map.addLayer(
      {
        id: LAYER_BUILDINGS,
        type: "fill",
        source: BUILDINGS_SOURCE,
        minzoom: BUILDINGS_MIN_ZOOM,
        paint: {
          "fill-color": "#18213a",
          "fill-opacity": 0.9,
          "fill-outline-color": "#26324f"
        }
      },
      LAYER_PIPES
    );
  } catch {
  } finally {
    buildingsLoading = false;
  }
}
function waitBasemapRendered(group: BasemapGroup, timeoutMs = 20000): void {
  const map = handle?.map;
  if (!map) return;
  const startedAt = Date.now();
  const check = (): void => {
    if (map.loaded() || Date.now() - startedAt >= timeoutMs) {
      basemapProgress.value = markRendered(basemapProgress.value, group);
      return;
    }
    map.once("idle", check);
  };
  check();
}
function specFor(feature: Feature): GisLayerSpec | null {
  const isPoint = feature.geometry.type === "Point";
  return (
    GIS_LAYERS.find(layer => layer.id === (isPoint ? "points" : "pipes")) ??
    null
  );
}
function selectFeature(
  feature: Feature | null,
  spec?: GisLayerSpec | null
): void {
  popover.value = null;
  selected.value = feature;
  selectedLayer.value = feature ? (spec ?? specFor(feature)) : null;
  setData(SOURCE_HIGHLIGHT, feature ? [feature] : []);
  if (feature && feature.geometry.type !== "Point") ensureTopology();
}
function refreshStats(): void {
  const map = handle?.map;
  if (!map) return;
  const bounds = map.getBounds();
  const box: QueryBounds = {
    minX: bounds.getWest(),
    minY: bounds.getSouth(),
    maxX: bounds.getEast(),
    maxY: bounds.getNorth()
  };
  stats.value = statsInExtent(pipeData.value, pointData.value, box);
  viewBox.value = box;
}
function locate(by: FocusField, value: string): void {
  const match = findFeature(
    {
      pipes: pipeData.value,
      points: pointData.value,
      devices: deviceData.value
    },
    by,
    value
  );
  if (!match) {
    ElMessage.warning(`图上找不到标识为 ${value} 的要素（${by}）`);
    return;
  }
  const spec = GIS_LAYERS.find(layer => layer.id === match.layerId) ?? null;
  if (spec && visible[spec.id] === false) visible[spec.id] = true;
  selectFeature(match.feature, spec);
  const center = featureCenter(match.feature);
  const map = handle?.map;
  if (center && map)
    map.easeTo({ center, zoom: Math.max(map.getZoom(), 16.5) });
}
function consumeFocusQuery(): void {
  const target = parseFocusQuery(route.query as Record<string, unknown>);
  if (!target) return;
  router.replace({ path: "/gis/index" });
  locate(target.by, target.value);
}
interface PickTarget {
  eventId: string;
  returnTo: string;
}
const pickTarget = ref<PickTarget | null>(null);
let picking = false;
function consumePickQuery(): void {
  if (route.query.pick !== "1") return;
  const id = route.query.eventId;
  if (typeof id !== "string" || !id.trim()) return;
  const rawReturn = route.query.return;
  const returnTo =
    typeof rawReturn === "string" && rawReturn.trim()
      ? rawReturn.trim()
      : "/dispatch/events";
  const rest = { ...route.query };
  delete rest.pick;
  delete rest.eventId;
  delete rest.return;
  router.replace({ path: "/gis/index", query: rest });
  pickTarget.value = { eventId: id.trim(), returnTo };
  ElMessage.info("选点模式：在地图上点击要回填的坐标");
}
async function submitPickedCoord(lng: number, lat: number): Promise<void> {
  const target = pickTarget.value;
  if (!target || picking) return;
  picking = true;
  const outcome = await locationEventAddr(
    target.eventId,
    lng,
    lat,
    controller.signal
  );
  picking = false;
  if (isFailure(outcome)) {
    ElMessage.error(`坐标回填失败：${outcome.message}`);
    return;
  }
  ElMessage.success("坐标已回填");
  pickTarget.value = null;
  await router.push(target.returnTo);
}
function applyRoadResult(data: RawRoadQueryResult | null): void {
  roadQuery.kind = "all";
  applyQueryHighlights("road", highlightFeatures(data), extentOf(data));
}
async function runRoadQuery(
  raw: string,
  bufferKm: number = roadQuery.bufferKm
): Promise<void> {
  const parsed = normalizeRoadKeyword(raw);
  if (!parsed.ok) {
    ElMessage.warning(parsed.error);
    return;
  }
  const checked = normalizeBufferKm(bufferKm);
  if (!checked.ok) {
    ElMessage.warning(checked.error);
    return;
  }
  roadQuery.keyword = parsed.value;
  roadQuery.bufferKm = checked.value;
  roadQuery.searched = true;
  roadQuery.loading = true;
  roadQuery.view = loadingView();
  setData(SOURCE_ROAD, []);
  cancelFlash(handle?.map);
  const outcome = await queryByRoad(parsed.value, {
    bufferKm: roadQuery.bufferKm,
    signal: controller.signal
  });
  roadQuery.loading = false;
  if (isFailure(outcome)) {
    roadQuery.result = null;
    roadQuery.view = toStateView(outcome);
    setData(SOURCE_ROAD, []);
    return;
  }
  roadQuery.result = outcome.data ?? null;
  roadQuery.view = toStateView(outcome, !roadQuery.result);
  applyRoadResult(roadQuery.result);
  const summary = roadQuery.result?.summary;
  if (!summary || (summary.lineCount === 0 && summary.pointCount === 0)) {
    ElMessage.warning(`道路「${parsed.value}」没有匹配的管段或节点`);
  } else {
    ElMessage.success(
      `道路「${parsed.value}」：命中 ${summary.roadCount} 条道路、` +
        `${summary.lineCount} 条管段、${summary.pointCount} 个节点，已在图上高亮`
    );
  }
}
function clearQueryMapDisplay(): void {
  queryHighlights.value = [];
  setData(SOURCE_ROAD, []);
  cancelFlash(handle?.map);
  selectFeature(null);
}
function clearRoadQuery(): void {
  roadQuery.result = null;
  roadQuery.searched = false;
  roadQuery.loading = false;
  roadQuery.kind = "all";
  roadQuery.view = { state: "ready", message: "", retryable: false };
  clearQueryMapDisplay();
}
watch(
  () => roadQuery.kind,
  kind => applyKindFilter("road", kind)
);
function focusQueryRow(row: QueryRow): void {
  selectFeature(row.feature as never);
  const center = featureCenter(
    row.feature as Parameters<typeof featureCenter>[0]
  );
  const map = handle?.map;
  if (!map) return;
  flashFeature(map, row.feature as never);
  if (center) {
    map.easeTo({
      center,
      zoom: Math.max(map.getZoom(), 16),
      duration: 500
    });
  }
}
let attributeSeq = 0;
async function runAttributeQuery(params: AttributeQueryParams): Promise<void> {
  const seq = ++attributeSeq;
  attributeQuery.filters = {
    target: params.target ?? "line",
    material: params.material ?? "",
    minDiameter: params.minDiameter ?? null,
    maxDiameter: params.maxDiameter ?? null,
    pointType: params.pointType ?? "",
    feature: params.feature ?? "",
    onoff: params.onoff ?? "",
    rings: params.rings ?? null,
    limit: params.limit ?? LIMIT_DEFAULT
  };
  attributeQuery.searched = true;
  attributeQuery.loading = true;
  attributeQuery.view = loadingView();
  leftDrawer.value = "attribute";
  highlightOwner.value = "attribute";
  queryHighlights.value = [];
  setData(SOURCE_ROAD, []);
  cancelFlash(handle?.map);
  const outcome = await queryByAttribute(params, controller.signal);
  if (seq !== attributeSeq) return;
  attributeQuery.loading = false;
  if (isFailure(outcome)) {
    attributeQuery.result = null;
    attributeQuery.view = toStateView(outcome);
    setData(SOURCE_ROAD, []);
    return;
  }
  attributeQuery.result = outcome.data ?? null;
  attributeQuery.view = toStateView(outcome, !outcome.data);
  attributeQuery.kind = "all";
  applyQueryHighlights(
    "attribute",
    attributeFeatures(attributeQuery.result),
    attributeBounds(attributeQuery.result)
  );
  const summary = attributeQuery.result?.summary;
  if (!summary || (summary.lineCount === 0 && summary.pointCount === 0)) {
    ElMessage.warning("没有匹配的管段或管点，试试放开一个条件");
  } else {
    ElMessage.success(
      `命中 ${summary.lineCount} 条管段、${summary.pointCount} 个管点` +
        `（其中阀门 ${summary.valveCount} 个），已在图上高亮`
    );
  }
}
function clearAttributeQuery(): void {
  attributeQuery.result = null;
  attributeQuery.searched = false;
  attributeQuery.loading = false;
  attributeQuery.kind = "all";
  attributeQuery.view = { state: "ready", message: "", retryable: false };
  clearQueryMapDisplay();
}
watch(
  () => attributeQuery.kind,
  kind => applyKindFilter("attribute", kind)
);
let lastStatsMode: StatsMode | null = null;
watch(statsMode, mode => {
  if (!mode || mode === lastStatsMode) return;
  lastStatsMode = mode;
  statsQuery.filters = defaultFiltersFor(mode);
  statsQuery.result = null;
  statsQuery.searched = false;
  statsQuery.loading = false;
  statsQuery.view = { state: "ready", message: "", retryable: false };
});
async function runStatsQuery(scope: StatsScopeRequest): Promise<void> {
  const mode = statsMode.value;
  if (!mode) return;
  statsQuery.filters = {
    scope: scope.scope ?? (scope.rings ? "draw" : scope.bbox ? "view" : "all"),
    dimension: scope.dimension ?? statsQuery.filters.dimension
  };
  statsQuery.searched = true;
  statsQuery.loading = true;
  statsQuery.view = loadingView();
  const outcome = await statsPipes(
    { rings: scope.rings, bbox: scope.bbox },
    controller.signal
  );
  statsQuery.loading = false;
  if (isFailure(outcome)) {
    statsQuery.result = null;
    statsQuery.view = toStateView(outcome);
    return;
  }
  statsQuery.result = outcome.data ?? null;
  statsQuery.view = toStateView(outcome, !outcome.data);
  const totals = statsQuery.result?.totals;
  if (!totals || (totals.lineCount === 0 && totals.pointCount === 0)) {
    ElMessage.warning("这个范围里没有管段或管点，换个范围再统计");
  } else {
    ElMessage.success(
      `管段 ${totals.lineCount} 条（${totals.totalLength.toFixed(0)} 米）、` +
        `管点 ${totals.pointCount} 个，统计完成`
    );
  }
}
function clearStatsQuery(): void {
  statsQuery.result = null;
  statsQuery.searched = false;
  statsQuery.loading = false;
  statsQuery.view = { state: "ready", message: "", retryable: false };
  clearQueryMapDisplay();
}
function boundsOfRings(rings: number[][][]): QueryBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of rings) {
    for (const point of ring) {
      const [x, y] = point;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}
function zoomStatsScope(scope: StatsScopeRequest): void {
  const bounds = scope.rings?.length
    ? boundsOfRings(scope.rings)
    : (scope.bbox ?? null);
  if (!bounds) {
    ElMessage.warning("这个范围没有可定位的几何；换成地图框选或当前视野再试");
    return;
  }
  fitBoundsOnMap(bounds);
}
function scopePointOf(event: MapMouseEvent): ScopeLngLat {
  return { lng: event.lngLat.lng, lat: event.lngLat.lat };
}
function stopScopeDrawing(): void {
  scopeDrawing.value = false;
  handle?.map?.dragPan.enable();
  const map = handle?.map;
  if (map) map.getCanvas().style.cursor = "";
  if (map && scopeDoubleClickZoom !== null) {
    if (scopeDoubleClickZoom) map.doubleClickZoom.enable();
    scopeDoubleClickZoom = null;
  }
}
function finishScopeDrawIfDone(): void {
  const draw = scopeDraw.value;
  if (!draw?.done) {
    flushScopeOnly();
    return;
  }
  const session = analysis.value;
  if (scopeTarget && session?.kind === scopeTarget) {
    const target = scopeTarget;
    scopeTarget = null;
    const ring = (scopeRingsOf(draw)?.[0] ?? []).map(
      ([lng, lat]) => [lng, lat] as Position
    );
    applySession(
      target === "cover"
        ? applyCoverScope(session, ring, "draw", pipeData.value)
        : target === "region"
          ? applyRegionScope(
              session,
              ring,
              draw.shape === "polygon" ? "polygon" : "rect",
              pipeData.value
            )
          : applyDemolitionScope(session, ring, analysisData())
    );
    scopeDraw.value = null;
    scopeDoneDraw.value = null;
    scopeRings.value = null;
    stopScopeDrawing();
    flushSessionSources();
    return;
  }
  scopeRings.value = scopeRingsOf(draw);
  scopeDoneDraw.value = draw;
  stopScopeDrawing();
  flushScopeOnly();
  const info = scopeInfoOf(scopeRings.value);
  ElMessage.success(
    `范围已画出（${info?.areaText ?? "—"}），点「统计」查看范围内的设备`
  );
}
function enterScopeDrawing(shape: ScopeShape): boolean {
  const map = handle?.map;
  if (!map) {
    ElMessage.warning("地图还没就绪，稍等再画");
    return false;
  }
  abortCutDraw();
  scopeDraw.value = startScopeDraw(shape);
  scopeDrawing.value = true;
  map.dragPan.disable();
  if (shape === "polygon") {
    scopeDoubleClickZoom = map.doubleClickZoom.isEnabled();
    map.doubleClickZoom.disable();
  }
  map.getCanvas().style.cursor = "crosshair";
  flushScopeOnly();
  ElMessage.info(`${shapeLabel(shape)}：${scopeHint(scopeDraw.value)}`);
  return true;
}
function beginScopeDraw(shape: ScopeShape): void {
  if (!enterScopeDrawing(shape)) return;
  mode.value = setCursor(mode.value, "pan");
}
function beginCoverDraw(): void {
  if (analysis.value?.kind !== "cover") return;
  if (enterScopeDrawing("rect")) scopeTarget = "cover";
}
function beginRegionDraw(shape: "rect" | "polygon"): void {
  if (analysis.value?.kind !== "region") return;
  abortScopeDraw();
  if (enterScopeDrawing(shape)) scopeTarget = "region";
}
function beginDemolitionDraw(): void {
  if (analysis.value?.kind !== "demolition") return;
  abortScopeDraw();
  if (enterScopeDrawing("polygon")) scopeTarget = "demolition";
}
function clearScope(): void {
  scopeTarget = null;
  stopScopeDrawing();
  scopeDraw.value = null;
  scopeDoneDraw.value = null;
  scopeRings.value = null;
  flushScopeOnly();
}
function abortScopeDraw(): void {
  scopeTarget = null;
  if (!scopeDrawing.value) return;
  scopeDraw.value = null;
  stopScopeDrawing();
  flushScopeOnly();
}
function onScopeMouseDown(event: MapMouseEvent): void {
  if (!scopeDrawing.value || !scopeDraw.value) return;
  if (scopeDraw.value.shape === "polygon") return;
  if (
    event.originalEvent instanceof MouseEvent &&
    event.originalEvent.button !== 0
  )
    return;
  scopeDraw.value = addScopePoint(scopeDraw.value, scopePointOf(event));
  flushScopeOnly();
}
function onScopeMouseMove(event: MapMouseEvent): void {
  const draw = scopeDraw.value;
  if (!scopeDrawing.value || !draw || draw.done) return;
  if (draw.shape !== "polygon" && !draw.points.length) return;
  scopeDraw.value = moveScopeCursor(draw, scopePointOf(event));
  flushScopeOnly();
}
function onScopeMouseUp(event: MapMouseEvent): void {
  const draw = scopeDraw.value;
  if (!scopeDrawing.value || !draw || draw.shape === "polygon") return;
  if (!draw.points.length) return;
  scopeDraw.value = addScopePoint(draw, scopePointOf(event));
  finishScopeDrawIfDone();
}
function onScopeClick(event: MapMouseEvent): void {
  const draw = scopeDraw.value;
  if (!draw) return;
  scopeDraw.value = addScopePoint(draw, scopePointOf(event));
  flushScopeOnly();
}
function flushCutOnly(): void {
  if (!mapReady.value) return;
  setData(
    SOURCE_SECTION_CUT,
    sectionCutFeatures(
      cutDrawing.value ? null : sectionCut.value,
      cutPoints.value[0] ?? null,
      cutCursor.value
    ) as never[]
  );
}
function stopCutDrawing(): void {
  cutDrawing.value = false;
  cutCursor.value = null;
  handle?.map?.dragPan.enable();
  const map = handle?.map;
  if (map) map.getCanvas().style.cursor = "";
}
function beginSectionCut(): void {
  const map = handle?.map;
  if (!map) {
    ElMessage.warning("地图还没就绪，稍等再画");
    return;
  }
  if (!sectionFeature.value) {
    ElMessage.warning("先在图上点选一根管段，再画切割线");
    return;
  }
  sectionCut.value = null;
  cutPoints.value = [];
  cutDrawing.value = true;
  map.dragPan.disable();
  map.getCanvas().style.cursor = "crosshair";
  flushCutOnly();
  ElMessage.info("切割线：在图上点第一个端点，再点第二个端点（Esc 取消）");
}
function onCutClick(event: MapMouseEvent): void {
  const point: Position = [event.lngLat.lng, event.lngLat.lat];
  const next = [...cutPoints.value, point];
  cutPoints.value = next;
  if (next.length < 2) {
    flushCutOnly();
    ElMessage.info("再点第二个端点定稿切割线");
    return;
  }
  sectionCut.value = { from: next[0], to: next[1] };
  cutPoints.value = [];
  stopCutDrawing();
  flushCutOnly();
}
function onCutMove(event: MapMouseEvent): void {
  cutCursor.value = [event.lngLat.lng, event.lngLat.lat];
  flushCutOnly();
}
function clearSectionCut(): void {
  if (cutDrawing.value) {
    cutPoints.value = [];
    stopCutDrawing();
  }
  sectionCut.value = null;
  flushCutOnly();
}
function abortCutDraw(): void {
  if (!cutDrawing.value) return;
  cutPoints.value = [];
  stopCutDrawing();
  flushCutOnly();
}
function runDeviceQuery(filters: DeviceFilters): void {
  deviceQuery.filters = { ...filters };
  deviceQuery.searched = true;
  deviceQuery.loading = false;
  const result = computeDeviceStats(deviceQueryRows.value, filters, {
    view: viewBox.value
  });
  deviceQuery.result = result;
  deviceQuery.view =
    result.total > 0
      ? { state: "ready", message: "", retryable: false }
      : { state: "empty", message: "", retryable: false };
  if (result.total === 0) {
    ElMessage.warning("这个范围里没有设备点；设备台账只覆盖图上这批有坐标的点");
  }
}
function clearDeviceQuery(): void {
  deviceQuery.result = null;
  deviceQuery.searched = false;
  deviceQuery.view = { state: "ready", message: "", retryable: false };
  clearQueryMapDisplay();
}
function focusDeviceRow(row: DeviceRow): void {
  const center: [number, number] = [row.lng, row.lat];
  selectFeature(row.raw as never);
  const map = handle?.map;
  if (!map) return;
  flashFeature(map, row.raw as never);
  map.easeTo({
    center,
    zoom: Math.max(map.getZoom(), 16),
    duration: 500
  });
}
function zoomDeviceScope(filters: DeviceFilters): void {
  if (filters.scope === "draw") {
    const box = scopeInfoOf(scopeRings.value)?.bbox;
    if (!box) {
      ElMessage.warning("还没画范围，先在图上圈一块再框");
      return;
    }
    fitBoundsOnMap({
      minX: box[0],
      minY: box[1],
      maxX: box[2],
      maxY: box[3]
    });
    return;
  }
  if (filters.scope === "view" && viewBox.value) {
    fitBoundsOnMap(viewBox.value);
    return;
  }
  fitBoundsOnMap(boundsOfFeatures(deviceQueryRows.value.map(row => row.raw)));
}
function consumeRoadQuery(): void {
  const raw = route.query.road;
  if (typeof raw !== "string" || !raw.trim()) return;
  const road = raw.trim();
  const bufferRaw = route.query.bufferKm;
  const rest = { ...route.query };
  delete rest.road;
  delete rest.bufferKm;
  router.replace({ path: "/gis/index", query: rest });
  const buffer = normalizeBufferKm(
    typeof bufferRaw === "string" ? bufferRaw : undefined
  );
  queryMode.value = "road";
  roadDrawerOpen.value = true;
  void runRoadQuery(road, buffer.ok ? buffer.value : DEFAULT_BUFFER_KM);
}
function hittable(
  map: LibreMap,
  layers: readonly string[] = HIT_LAYERS
): string[] {
  return layers.filter(
    layer =>
      !!map.getLayer(layer) &&
      map.getLayoutProperty(layer, "visibility") !== "none"
  );
}
function hitAt(
  map: LibreMap,
  point: Point,
  layers?: readonly string[]
): MapGeoJSONFeature | null {
  const hits = map.queryRenderedFeatures(point, {
    layers: hittable(map, layers)
  });
  return hits.length ? hits[0] : null;
}
function toPlainFeature(hit: MapGeoJSONFeature): Feature {
  return {
    type: "Feature",
    geometry: hit.geometry as unknown as Record<string, unknown>,
    properties: { ...hit.properties }
  } as unknown as Feature;
}
function specOfHit(hit: MapGeoJSONFeature): GisLayerSpec | null {
  const id = SPEC_BY_STYLE_LAYER[hit.layer?.id];
  return id ? (GIS_LAYERS.find(layer => layer.id === id) ?? null) : null;
}
function hitBusiness(map: LibreMap, point: Point): AnyFeature | null {
  const top = hitAt(map, point);
  if (top?.layer?.id === LAYER_DEVICES) return null;
  const hit = hitAt(map, point, TOPO_HIT_LAYERS);
  return hit ? (toPlainFeature(hit) as AnyFeature) : null;
}
function hitForSection(map: LibreMap, point: Point): MapGeoJSONFeature | null {
  return hitAt(map, point, [LAYER_PIPES]) ?? hitAt(map, point);
}
function ensureTopology(): Topology | null {
  if (!pipeData.value.length) return null;
  if (!topology.value) {
    topology.value = buildTopology(pipeData.value, pointData.value);
  }
  return topology.value;
}
const planRows = ref<RawValvePlanRow[]>([]);
const planListLoading = ref(false);
const planListError = ref<string | null>(null);
const planBusy = ref(false);
const planError = ref<string | null>(null);
async function loadPlans(): Promise<void> {
  if (planListLoading.value) return;
  planListLoading.value = true;
  planListError.value = null;
  const outcome = await listValvePlans();
  planListLoading.value = false;
  if (isFailure(outcome)) {
    planRows.value = [];
    planListError.value = outcome.message;
    return;
  }
  planRows.value = outcome.data?.plans ?? [];
}
async function handlePlanSave(name: string): Promise<void> {
  const problem = planNameProblem(name);
  if (problem) {
    planError.value = problem;
    return;
  }
  const session = analysis.value;
  const kind = session && isPlanKind(session.kind) ? session.kind : null;
  const burst = session?.burst;
  if (!kind || !burst) {
    planError.value = "先出结果，再存预案。";
    return;
  }
  if (planBusy.value) return;
  planBusy.value = true;
  planError.value = null;
  const outcome = await saveValvePlan({
    name: name.trim(),
    kind,
    edgeId: burst.edgeId,
    sourceNodeId: burst.sourceNodeId,
    features: encodeBurst(burst)
  });
  planBusy.value = false;
  if (isFailure(outcome)) {
    planError.value = outcome.message;
    return;
  }
  ElMessage.success(`预案已存：${name.trim()}`);
  await loadPlans();
}
async function handlePlanOpen(name: string): Promise<void> {
  const current = analysis.value;
  if (!current || !isPlanKind(current.kind)) {
    planError.value = "只有爆管影响与关阀建议两项有预案。";
    return;
  }
  if (planBusy.value) return;
  planBusy.value = true;
  planError.value = null;
  const outcome = await readValvePlan(name);
  planBusy.value = false;
  if (isFailure(outcome)) {
    planError.value = outcome.message;
    return;
  }
  const plan = outcome.data;
  if (!plan) {
    planError.value = "预案内容为空，无法复原。";
    return;
  }
  analysis.value = restorePlan(current, plan, topology.value);
  flushSessionSources();
}
async function handlePlanDelete(name: string): Promise<void> {
  if (planBusy.value) return;
  try {
    await ElMessageBox.confirm(
      `确认删除预案「${name}」？删掉就找不回来了。`,
      "删除预案",
      { type: "warning", confirmButtonText: "删除", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  planBusy.value = true;
  planError.value = null;
  const outcome = await deleteValvePlan(name);
  planBusy.value = false;
  if (isFailure(outcome)) {
    planError.value = outcome.message;
    await loadPlans();
    return;
  }
  ElMessage.success(`预案已删除：${name}`);
  if (analysis.value?.planSource?.name === name) {
    analysis.value = {
      ...analysis.value,
      planSource: null,
      planNotes: [
        `这条预案（${name}）已删除，屏上仍是当时回放出来的结果，刷新或重新点选就没了。`
      ]
    };
  }
  await loadPlans();
}
const planState = computed<ValvePlanUiState>(() => {
  const session = analysis.value;
  const sessionKind = session?.kind;
  const kind: ValvePlanKind | null =
    sessionKind && isPlanKind(sessionKind) ? sessionKind : null;
  const burst = session?.burst ?? null;
  return {
    enabled: !!kind,
    canSave: !!burst,
    defaultName: kind && burst ? defaultPlanName(kind, burst.edgeId) : "",
    busy: planBusy.value,
    error: planError.value,
    rows: kind ? planRowsOfKind(planRows.value, kind) : [],
    listLoading: planListLoading.value,
    listError: planListError.value,
    source: session?.planSource ?? null,
    notes: session?.planNotes ?? []
  };
});
function startAnalysisMode(kind: AnalysisKind): void {
  abortScopeDraw();
  mode.value = enterAnalysis(mode.value, kind);
  session.value = null;
  analysis.value = startAnalysis(kind);
  planError.value = null;
  dockTab.value = "analysis";
  handle?.map.doubleClickZoom.enable();
  if (needsTopology(kind)) {
    ensureTopology();
  }
  if (isPlanKind(kind)) void loadPlans();
  flushSessionSources();
  if (kind === "cover") beginCoverDraw();
  if (kind === "region") beginRegionDraw("rect");
  if (kind === "demolition") beginDemolitionDraw();
}
function resetAnalysisSession(): void {
  if (!analysis.value) return;
  analysis.value = resetAnalysis(analysis.value);
  flushSessionSources();
}
/**
 * 引擎调用一律是 Promise（社区版是内存计算，商业版要过网络），视图层不 await
 * 到底，改成"最后一次请求生效"：
 * - 连续拖半径滑块时，先发的请求晚回来不会覆盖后发的结果；
 * - 处理函数保持同步签名，模板里不用改成 async。
 */
let sessionRequestId = 0;
/** 分析失败只提示最新一次，旧请求的报错直接丢弃，避免刷屏并覆盖新提示。 */
function analysisFailureText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "分析失败，请稍后重试";
}
function applySession(
  pending: Promise<AnalysisSession>,
  after?: (session: AnalysisSession) => void
): void {
  const id = ++sessionRequestId;
  void pending
    .then(next => {
      if (id !== sessionRequestId) return;
      analysis.value = next;
      flushSessionSources();
      after?.(next);
    })
    .catch((error: unknown) => {
      if (id !== sessionRequestId) return;
      ElMessage.error(analysisFailureText(error));
    });
}
function handleToggleFailed(nodeId: string): void {
  const graph = topology.value;
  if (!analysis.value || !graph) return;
  analysis.value = toggleFailedValve(analysis.value, graph, nodeId);
  flushSessionSources();
}
function handleBufferRadius(radiusM: number): void {
  if (analysis.value?.kind !== "buffer") return;
  applySession(setBufferRadius(analysis.value, radiusM, analysisData()));
}
function handleBufferMembership(membership: BufferMembership): void {
  if (analysis.value?.kind !== "buffer") return;
  applySession(setBufferMembership(analysis.value, membership, analysisData()));
}
function handleBufferRoad(road: string): void {
  if (analysis.value?.kind !== "buffer") return;
  applySession(startBufferRoad(analysis.value, road, analysisData()));
}
function handleBatchRadius(radiusM: number): void {
  const session = analysis.value;
  if (!session || !isBatchKind(session.kind)) return;
  applySession(setBatchRadius(session, radiusM, analysisData()));
}
function frameFireZone(): void {
  const map = handle?.map;
  const session = analysis.value;
  if (!map || session?.kind !== "fire" || !session.fireCenter) return;
  const zone = bufferZoneBounds({
    lines: [],
    points: [session.fireCenter],
    radiusM: session.fireRadiusM
  });
  if (!zone) return;
  map.fitBounds(
    padBounds(
      [
        [zone.west, zone.south],
        [zone.east, zone.north]
      ],
      0.2
    ),
    {
      padding: { top: 80, bottom: 80, left: 80, right: 460 },
      duration: 600,
      maxZoom: 17
    }
  );
}
function handleFireRadius(radiusM: number): void {
  if (analysis.value?.kind !== "fire") return;
  applySession(
    setFireRadius(analysis.value, radiusM, analysisData(), ensureTopology()),
    frameFireZone
  );
}
function handleFireEdge(edgeId: string | null): void {
  if (analysis.value?.kind !== "fire") return;
  applySession(
    setFireEdge(analysis.value, edgeId, analysisData(), ensureTopology())
  );
}
function handleFireCenter(center: Position): void {
  if (analysis.value?.kind !== "fire") return;
  applySession(
    applyFirePoint(analysis.value, center, analysisData(), ensureTopology()),
    frameFireZone
  );
}
function handleCoverViewport(): void {
  if (analysis.value?.kind !== "cover") return;
  const box = viewBox.value;
  if (!box) {
    ElMessage.warning("视野还没就绪，稍等再试");
    return;
  }
  abortScopeDraw();
  const ring: Position[] = [
    [box.minX, box.minY],
    [box.maxX, box.minY],
    [box.maxX, box.maxY],
    [box.minX, box.maxY],
    [box.minX, box.minY]
  ];
  applySession(
    applyCoverScope(analysis.value, ring, "viewport", pipeData.value)
  );
}
function startMeasure(kind: MeasureKind): void {
  abortScopeDraw();
  abortCutDraw();
  mode.value = enterMeasure(mode.value, kind);
  session.value = startSession(kind);
  analysis.value = null;
  handle?.map.doubleClickZoom.disable();
  flushSessionSources();
}
function stopAnalysis(): void {
  abortScopeDraw();
  mode.value = exitMode(mode.value);
  session.value = null;
  analysis.value = null;
  handle?.map.doubleClickZoom.enable();
  flushSessionSources();
}
function setCursorMode(next: CursorMode): void {
  if (mode.value.mode === next) return;
  stopAnalysis();
  mode.value = setCursor(mode.value, next);
}
watch(
  () => mode.value.mode,
  () => {
    if (scopeDrawing.value || cutDrawing.value) return;
    const canvas = handle?.map.getCanvas();
    if (canvas) canvas.style.cursor = "";
  }
);
watch(sectionOpen, open => {
  if (open && mode.value.mode === "pan") setCursorMode("select");
  if (!open) clearSectionCut();
});
function leaveMode(): void {
  stopAnalysis();
}
function fitAllView(): void {
  handle?.map.fitBounds(DISTRICT_EXTENT, {
    padding: FULL_VIEW_PADDING,
    duration: 420
  });
}
function zoomBy(delta: number): void {
  const map = handle?.map;
  if (!map) return;
  map.zoomTo(map.getZoom() + delta, { duration: 220 });
}
function clearScreen(): void {
  leaveMode();
  clearSectionCut();
  selectFeature(null);
  clearRoadQuery();
}
function showSummaryCard(
  feature: Feature,
  spec: GisLayerSpec | null,
  point: Point
): void {
  const summary = summarizeSelected(
    feature as unknown as {
      geometry: {
        type: string;
      };
      properties: unknown;
    },
    spec?.id
  );
  if (!summary) return;
  const record = (feature.properties ?? {}) as Record<string, unknown>;
  const id = spec?.id === "devices" ? record.code : record.OBJECTID;
  const host = mapHost.value;
  popover.value = {
    summary,
    title: String(id ?? "—"),
    x: point.x,
    y: point.y,
    bounds: {
      width: host?.clientWidth ?? window.innerWidth,
      height: host?.clientHeight ?? window.innerHeight
    }
  };
}
function onMapClick(event: MapMouseEvent): void {
  const map = handle?.map;
  if (!map) return;
  if (pickTarget.value) {
    void submitPickedCoord(event.lngLat.lng, event.lngLat.lat);
    return;
  }
  if (cutDrawing.value) {
    onCutClick(event);
    return;
  }
  if (scopeDrawing.value) {
    onScopeClick(event);
    return;
  }
  if (selectionLive(mode.value)) {
    const hit = sectionOpen.value
      ? hitForSection(map, event.point)
      : hitAt(map, event.point);
    const feature = hit ? toPlainFeature(hit) : null;
    const spec = hit ? specOfHit(hit) : null;
    selectFeature(feature, spec);
    if (feature) showSummaryCard(feature, spec, event.point);
    return;
  }
  if (mode.value.mode === "analysis") {
    if (!analysis.value) return;
    const kind = analysis.value.kind;
    if (kind === "fire") {
      handleFireCenter([event.lngLat.lng, event.lngLat.lat]);
      return;
    }
    const hit = hitBusiness(map, event.point);
    if (!hit) return;
    const graphNeeded = needsTopology(kind);
    const graph = graphNeeded ? ensureTopology() : topology.value;
    if (!graph && graphNeeded) {
      ElMessage.warning("管线与管点还没装载完，分析暂不可用");
      return;
    }
    applySession(pickAnalysis(analysis.value, graph, hit, analysisData()));
    return;
  }
  const kind = mode.value.measure;
  if (!kind || !session.value) return;
  if (kind === "distance" || kind === "area") {
    session.value = addVertex(session.value, [
      event.lngLat.lng,
      event.lngLat.lat
    ]);
    flushSessionSources();
    return;
  }
  const hit = hitBusiness(map, event.point);
  if (!hit) return;
  session.value = pickSubject(session.value, subjectOf(hit));
  flushSessionSources();
}
function onMapDoubleClick(event: MapMouseEvent): void {
  if (scopeDrawing.value && scopeDraw.value?.shape === "polygon") {
    event.preventDefault();
    scopeDraw.value = finishScopeDraw(dropRepeatedTail(scopeDraw.value));
    finishScopeDrawIfDone();
    return;
  }
  const kind = mode.value.measure;
  if ((kind !== "distance" && kind !== "area") || !session.value) return;
  session.value = finishSession(session.value);
  flushSessionSources();
}
function wireMapEvents(map: LibreMap): void {
  map.on("click", onMapClick);
  map.on("dblclick", onMapDoubleClick);
  map.on("dragstart", () => {
    popover.value = null;
  });
  map.on("mousedown", onScopeMouseDown);
  map.on("mouseup", onScopeMouseUp);
  map.on("moveend", () => {
    refreshStats();
    void syncBasemap();
    syncBuildings();
  });
  map.on("mousemove", event => {
    if (cutDrawing.value) {
      onCutMove(event);
      return;
    }
    if (scopeDrawing.value) {
      onScopeMouseMove(event);
      return;
    }
    const canvas = map.getCanvas();
    if (!selectionLive(mode.value)) {
      canvas.style.cursor = "";
      return;
    }
    const hits = map.queryRenderedFeatures(event.point, {
      layers: hittable(map)
    });
    canvas.style.cursor = hits.length ? "pointer" : "";
  });
}
function mountMap(): void {
  if (!mapHost.value || disposed) return;
  try {
    handle = markRaw(
      createBaseMap(mapHost.value, {
        zoomControl: false,
        scaleControl: false,
        maxZoom: 20,
        onReady: async map => {
          if (disposed) return;
          updateScale(map);
          map.on("zoom", () => updateScale(map));
          map.on("move", () => updateScale(map));
          await registerPointIcons(map);
          if (!map.getLayer(LAYER_POINTS_ICON)) {
            map.addLayer(
              {
                id: LAYER_POINTS_ICON,
                type: "symbol",
                source: SOURCE_POINTS,
                filter: pointVisibleFilter(),
                layout: {
                  "icon-image": [
                    "case",
                    ["==", ["coalesce", ["get", "SCODE"], ""], "阀门"],
                    [
                      "match",
                      ["coalesce", ["get", "ONOFF"], ""],
                      "开启",
                      valveStateIconName("开启"),
                      "关闭",
                      valveStateIconName("关闭"),
                      "故障",
                      valveStateIconName("故障"),
                      valveStateIconName("")
                    ],
                    [
                      "match",
                      ["coalesce", ["get", "SCODE"], ""],
                      "水表",
                      pointIconName("水表"),
                      "消防栓",
                      pointIconName("消防栓"),
                      "排气阀",
                      pointIconName("排气阀"),
                      "测压点",
                      pointIconName("测压点"),
                      "用户",
                      pointIconName("用户"),
                      pointIconName("其它管点")
                    ]
                  ],
                  "icon-size": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    10,
                    0.4,
                    12,
                    0.55,
                    14,
                    0.8,
                    16,
                    1,
                    18,
                    1.2
                  ],
                  "icon-allow-overlap": true,
                  "icon-ignore-placement": false,
                  "icon-padding": 0
                },
                paint: {}
              },
              LAYER_DEVICES
            );
          }
          mapReady.value = true;
          bufferOverlay = new BufferZoneOverlay(map);
          wireMapEvents(map);
          applyVisibility();
          flushSources();
          refreshStats();
          void syncBasemap();
          syncBuildings();
        },
        onError: message => {
          mapError.value = message;
        },
        onFatal: message => {
          mapError.value = message;
          mapReady.value = false;
        }
      })
    );
    if (import.meta.env.DEV) {
      (
        window as unknown as {
          __l3map?: LibreMap;
        }
      ).__l3map = handle.map;
    }
  } catch (error) {
    mapError.value = `无法启动 WebGL 地图。请检查浏览器图形加速设置。${error instanceof Error ? `（${error.message}）` : ""}`;
  }
}
watch(visible, () => {
  applyVisibility();
  void syncBasemap();
});
watch(() => route.query.focus, consumeFocusQuery);
watch(() => route.query.road, consumeRoadQuery);
watch(() => route.query.pick, consumePickQuery);
onMounted(async () => {
  mountMap();
  window.addEventListener("keydown", onScopeKeydown, true);
  await loadAll();
  handle?.map.fitBounds(PIPE_EXTENT, {
    padding: FULL_VIEW_PADDING,
    duration: 0
  });
  refreshStats();
  consumeRoadQuery();
  consumePickQuery();
  consumeFocusQuery();
});
function onScopeKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  if (cutDrawing.value) {
    event.stopPropagation();
    event.preventDefault();
    abortCutDraw();
    return;
  }
  if (popover.value) {
    event.stopPropagation();
    popover.value = null;
    return;
  }
  if (!scopeDrawing.value) return;
  event.stopPropagation();
  event.preventDefault();
  abortScopeDraw();
}
onBeforeUnmount(() => {
  disposed = true;
  controller.abort();
  window.removeEventListener("keydown", onScopeKeydown, true);
  cancelFlash(handle?.map);
  bufferOverlay?.destroy();
  bufferOverlay = null;
  handle?.dispose();
  handle = null;
  if (import.meta.env.DEV) {
    delete (
      window as unknown as {
        __l3map?: LibreMap;
      }
    ).__l3map;
  }
});
</script>

<template>
  <div
    class="gis-workspace"
    :class="{
      'is-query-result': queryResultShown,
      'is-pan-mode': mode.mode === 'pan',
      'is-measure-mode': mode.mode === 'measure',
      'is-analysis-mode': mode.mode === 'analysis'
    }"
    :style="
      queryResultShown ? { '--query-drawer-w': `${drawerWidth}px` } : undefined
    "
  >
    <div ref="mapHost" class="gis-workspace__map" />

    <div v-if="mapError" class="gis-workspace__maperror" role="alert">
      {{ mapError }}
    </div>

    <header class="gis-bar">
      <TopNav current="/gis" brand="管网管理" brand-note="GIS分析" />

      <span class="gis-bar__hint">本页只回答"在哪里"，数量与态势在总览</span>

      <span v-if="mode.mode !== 'pan'" class="gis-mode" role="status">
        {{ modeLabel(mode) }}
      </span>
      <span class="gis-bar__spacer" />

      <div id="gis-bar-tabs" class="gis-bar-tabs" />

      <span class="tb-sep" aria-hidden="true" />
      <AccountMenu />
    </header>

    <MapTools
      :measure="mode.measure"
      :cursor="mode.mode === 'pan' ? 'pan' : 'select'"
      :can-clear="hasWorkTrace"
      @fit="fitAllView"
      @zoom="zoomBy"
      @cursor="setCursorMode"
      @measure="startMeasure"
      @leave="leaveMode"
      @clear="clearScreen"
    />

    <FeatureSummaryCard
      :summary="popover?.summary ?? null"
      :title="popover?.title ?? ''"
      :x="popover?.x ?? 0"
      :y="popover?.y ?? 0"
      :bounds="popover?.bounds ?? EMPTY_BOUNDS"
      @close="popover = null"
    />

    <MeasureCard :readout="measureView" @close="leaveMode" />

    <RoadQueryDrawer
      v-model:open="roadDrawerOpen"
      :state="roadQuery"
      :notice="findQueryMenuItem('road')?.notice"
      @search="runRoadQuery"
      @clear="clearRoadQuery"
      @focus="focusQueryRow"
      @update:kind="kind => (roadQuery.kind = kind)"
    />

    <AttributeQueryDrawer
      v-model:open="attrDrawerOpen"
      :state="attributeQuery"
      :facets="facets"
      :facets-error="facetsError"
      :notice="findQueryMenuItem('attribute')?.notice"
      :scope-rings="scopeRings"
      :scope-drawing="scopeDrawing"
      :scope-draw="scopeDraw"
      @search="runAttributeQuery"
      @clear="clearAttributeQuery"
      @focus="focusQueryRow"
      @update:kind="kind => (attributeQuery.kind = kind)"
      @draw="beginScopeDraw"
      @clear-scope="clearScope"
      @retry-facets="retryFacets"
    />

    <StatsQueryDrawer
      :open="statsMode !== null"
      :mode="statsMode ?? 'length'"
      :state="statsQuery"
      :view-box="viewBox"
      :scope-rings="scopeRings"
      :scope-drawing="scopeDrawing"
      :scope-draw="scopeDraw"
      :notice="findQueryMenuItem(statsMode ?? 'length')?.notice"
      @update:open="next => next || closeQueryDrawer()"
      @search="runStatsQuery"
      @clear="clearStatsQuery"
      @zoom="zoomStatsScope"
      @draw="beginScopeDraw"
      @clear-scope="clearScope"
    />

    <DeviceQueryDrawer
      :open="deviceMode !== null"
      :mode="deviceMode ?? 'deviceCount'"
      :state="deviceQuery"
      :rows="deviceQueryRows"
      :types="deviceTypes"
      :view-box="viewBox"
      :scope-rings="scopeRings"
      :scope-drawing="scopeDrawing"
      :scope-draw="scopeDraw"
      @update:open="next => next || closeQueryDrawer()"
      @search="runDeviceQuery"
      @clear="clearDeviceQuery"
      @focus="focusDeviceRow"
      @draw="beginScopeDraw"
      @clear-scope="clearScope"
      @zoom="zoomDeviceScope"
    />

    <RightDock
      v-model:active="dockTab"
      v-model:query-mode="queryMode"
      v-model:section-open="sectionOpen"
      :layers="GIS_LAYERS"
      :visible="visible"
      :basemap-note="basemapNote"
      :basemap-bar="basemapBar"
      :pipes-view="pipesView"
      :points-view="pointsView"
      :devices-view="devicesView"
      :district-view="districtView"
      :pipe-count="pipeData.length"
      :point-count="pointData.length"
      :device-count="deviceData.length"
      :device-note="deviceNote"
      :district-count="districtData?.features.length ?? 0"
      :stats="stats"
      :loading="loading"
      :mode="mode"
      :readout="analysisView"
      :roads="roadNames"
      :section-feature="sectionFeature"
      :section-cut="sectionCut"
      :pipes="pipeData"
      :topology="topology"
      :plan="planState"
      @cut-draw="beginSectionCut"
      @cut-clear="clearSectionCut"
      @toggle="(id, next) => (visible[id] = next)"
      @retry="loadAll"
      @reload="loadAll"
      @locate="(by, value) => locate(by, value)"
      @open-query="openQueryDrawer"
      @start="startAnalysisMode"
      @reset="resetAnalysisSession"
      @toggle-failed="handleToggleFailed"
      @radius="handleBufferRadius"
      @membership="handleBufferMembership"
      @buffer-road="handleBufferRoad"
      @cover-draw="beginCoverDraw"
      @cover-viewport="handleCoverViewport"
      @region-draw="beginRegionDraw"
      @fire-radius="handleFireRadius"
      @fire-edge="handleFireEdge"
      @fire-center="handleFireCenter"
      @demolition-draw="beginDemolitionDraw"
      @batch-radius="handleBatchRadius"
      @plan-save="handlePlanSave"
      @plan-open="handlePlanOpen"
      @plan-delete="handlePlanDelete"
      @plan-refresh="loadPlans"
      @stop="stopAnalysis"
    />

    <div class="gis-side-stack">
      <MapScale :scale="scaleInfo" />
      <LegendCard :query-hits="queryHitCount" />
    </div>

    <footer class="gis-foot">
      地图使用真实经纬度坐标，未做偏移处理；分档阈值按数据校准。
      <span class="gis-foot__hint">{{
        currentAnalysis?.hint ?? currentMeasure?.hint ?? ""
      }}</span>
    </footer>
  </div>
</template>

<style scoped lang="scss">
@use "./gisWorkspace" as *;
</style>
