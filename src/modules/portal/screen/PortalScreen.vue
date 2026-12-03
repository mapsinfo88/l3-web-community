<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch
} from "vue";
import type { Map as LibreMap } from "maplibre-gl";
import type { RawAlarmRow } from "@/api/alarm";
import type { RawFeature, RawPipeProperties } from "@/api/gis";
import type { AuthTodoRow } from "@/api/portal";
import type { RawWaterCell } from "@/api/monitor";
import { todoTimeText } from "../todoMetrics";
import {
  YUNYING_NO_SENSOR_KEYS,
  YUNYING_NO_SENSOR_REASON,
  YUNYING_STRUCTURAL_NULL_KEYS,
  buildYunyingView
} from "../yunyingMetrics";
import ScreenHeader from "./components/ScreenHeader.vue";
import OpsBand from "./components/OpsBand.vue";
import ListDropdown from "./components/ListDropdown.vue";
import FactCard from "./components/FactCard.vue";
import MapStage from "./components/MapStage.vue";
import DeviceOverlay from "./components/DeviceOverlay.vue";
import AlarmPanel from "./components/AlarmPanel.vue";
import TrendDrawer from "./components/TrendDrawer.vue";
import { useOverviewData } from "./useOverviewData";
import {
  RUN_STATE_LABEL,
  RUN_STATE_TONE,
  asNumber,
  asText,
  formatMillis,
  readMillis
} from "./overviewViewModel";
import { rectsOf, type Rect } from "./map/labelLayout";
import { pipeChainStats, pipeFactRows, fitToDistrict } from "./map/pipeLayers";
import type { TerrainStatus } from "./map/terrain3d";
import {
  PIPE_EXAGGERATION_DEFAULT,
  PIPE_EXAGGERATION_TRUE,
  PIPE_MAX_LIFT_PER_FACTOR,
  type Pipe3dStatus
} from "./map/pipe3d";
import type {
  DevicePoint,
  FactTarget,
  HeroView,
  ListRow,
  TagAnchor
} from "./types";
import "./screen.scss";
defineOptions({ name: "PortalScreen" });
const {
  blocks,
  model,
  statusModel,
  wells,
  todos,
  alarms,
  yunying,
  asOf,
  boundary,
  pipes,
  pipeCount,
  yunyingRefreshedAt,
  yunyingRefreshError,
  refresh
} = useOverviewData();
const rootRef = ref<HTMLElement | null>(null);
const stageRef = ref<HTMLElement | null>(null);
const map = shallowRef<LibreMap | null>(null);
const fatal = ref("");
const mapError = ref("");
const narrow = ref(false);
const activeChip = ref("");
const drawerOpen = ref(false);
const selectedHero = ref<HeroView | null>(null);
const selectedAlarmCode = ref<string | null>(null);
const fact = ref<FactTarget | null>(null);
const factPos = ref<{
  x: number;
  y: number;
} | null>(null);
function openFact(target: FactTarget, anchor?: TagAnchor) {
  fact.value = target;
  if (!anchor) {
    factPos.value = null;
    return;
  }
  factPos.value = { x: anchor.x + 12, y: anchor.y + 10 };
  const settle = () => {
    const card = document.querySelector(".ov-card");
    if (!(card instanceof HTMLElement) || !factPos.value) return;
    const tag = anchor.code
      ? document.querySelector(`.ov-device-layer [data-code="${anchor.code}"]`)
      : null;
    if (tag instanceof HTMLElement) {
      const layer = document
        .querySelector(".ov-device-layer")
        ?.getBoundingClientRect();
      const rect = tag.getBoundingClientRect();
      if (layer) {
        factPos.value = {
          x: rect.right - layer.left + 12,
          y: rect.bottom - layer.top + 10
        };
      }
    }
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    factPos.value = {
      x: Math.max(8, Math.min(factPos.value.x, stageSize.value.w - w - 8)),
      y: Math.max(8, Math.min(factPos.value.y, stageSize.value.h - h - 8))
    };
  };
  void nextTick(() => requestAnimationFrame(settle));
  window.setTimeout(settle, 760);
}
function closeFact() {
  fact.value = null;
  factPos.value = null;
}
const hiddenLabels = ref(0);
const safeRects = ref<Rect[]>([]);
const stageSize = ref({ w: 0, h: 0 });
const viewMode = ref<"2d" | "3d">("2d");
const terrainStatus = ref<TerrainStatus>({ state: "off" });
const exaggeration = ref(PIPE_EXAGGERATION_DEFAULT);
const pipe3d = ref<Pipe3dStatus>({
  active: false,
  overlay: false,
  counts: { total: 0, value: 0, missing: 0, bad: 0, invalid: 0 },
  elevation: null,
  exaggeration: PIPE_EXAGGERATION_DEFAULT,
  baseElevation: 0,
  maxLift: PIPE_MAX_LIFT_PER_FACTOR * PIPE_EXAGGERATION_DEFAULT
});
const degraded = computed(() => narrow.value || fatal.value !== "");
const viewNote = computed(() => {
  if (viewMode.value !== "3d") return "";
  if (terrainStatus.value.state === "loading") return "地形与建筑面加载中";
  if (terrainStatus.value.state === "error")
    return terrainStatus.value.message ?? "地形不可用";
  if (terrainStatus.value.buildings)
    return `地形已就位，建筑 ${terrainStatus.value.buildings.toLocaleString()} 栋`;
  return "地形已就位";
});
const srSummary = computed(
  () =>
    `总览态势摘要：图上设备 ${model.value.mapCount} 台，常显 ${model.value.heroes.length}，` +
    `聚合 ${model.value.clustered.length}，设备状态 故障 ${statusModel.value.summary.fault} · 停止 ${statusModel.value.summary.stop}，` +
    `报警最新批次 ${alarms.value.length} 条，待办 ${todos.value.length} 条，` +
    `标签避让隐藏 ${hiddenLabels.value} 枚，` +
    `视角 ${viewMode.value === "3d" ? "三维地形" : "二维正射"}。`
);
interface DropState {
  title: string;
  note: string;
  rows: ListRow[];
  searchable: boolean;
  x: number;
  y: number;
  maxHeight: number;
  countText: string;
}
const drop = reactive<DropState>({
  title: "",
  note: "",
  rows: [],
  searchable: true,
  x: 8,
  y: 52,
  maxHeight: 320,
  countText: ""
});
function fmt(value: unknown): string {
  const n = asNumber(value);
  return n === null ? "—" : n.toFixed(2);
}
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
function positionOf(rect?: DOMRect): Pick<DropState, "x" | "y" | "maxHeight"> {
  const stage = stageRef.value?.getBoundingClientRect();
  if (!stage) return { x: 8, y: 52, maxHeight: 320 };
  if (!rect)
    return {
      x: Math.max(8, stage.width - 336),
      y: 52,
      maxHeight: Math.max(120, stage.height - 68)
    };
  const x = clamp(rect.left - stage.left - 120, 8, stage.width - 330);
  const below = rect.bottom - stage.top + 6;
  const spaceBelow = stage.height - below - 16;
  const spaceAbove = rect.top - stage.top - 12;
  if (spaceBelow < 220 && spaceAbove > spaceBelow) {
    const maxHeight = Math.min(420, Math.max(120, spaceAbove));
    return { x, y: Math.max(8, spaceAbove - maxHeight + 12), maxHeight };
  }
  return { x, y: below, maxHeight: Math.max(120, spaceBelow) };
}
function todoRows(): ListRow[] {
  return todos.value.map((row: AuthTodoRow, index: number) => ({
    key: `todo-${index}`,
    label:
      asText(row?.taskName) || asText(row?.taskDefKey) || `任务 ${index + 1}`,
    value: row?.assignee ? "已指派" : "未指派",
    note: todoTimeText(row),
    factKey: `todo:${index}`
  }));
}
function alarmRows(): ListRow[] {
  return alarms.value.map((row: RawAlarmRow, index: number) => ({
    key: `alarm-${index}`,
    label:
      asText(row?.alarmName) ||
      asText(row?.alarmItem) ||
      asText(row?.alarmCode),
    value: fmt(row?.alarmValue),
    note: formatMillis(readMillis(row?.alarmTime)) ?? "—",
    factKey: `alarm:${index}`
  }));
}
function heroListRows(): ListRow[] {
  return model.value.heroes.map(hero => ({
    key: `hero-${hero.code}`,
    label: `${hero.type} ${hero.name}`,
    value: hero.hasReading ? fmt(hero.value) : "—",
    note: hero.valueDate ?? "无时刻",
    stale: hero.stale,
    factKey: `hero:${hero.code}`
  }));
}
function clusterListRows(): ListRow[] {
  return model.value.clustered.map(point => ({
    key: `device-${point.code}`,
    label: `${point.type} ${point.name}`,
    value: point.value === null ? "—" : fmt(point.value),
    note: point.valueDate ?? "无时刻",
    stale: point.stale,
    factKey: `device:${point.code}`
  }));
}
function wellListRows(): ListRow[] {
  const onMap = new Set(model.value.clustered.map(point => point.code));
  return wells.value
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => !onMap.has(asText(row?.code)))
    .map(({ row, index }) => {
      const name = asText(row?.deviceName) || asText(row?.code);
      const code = asText(row?.code);
      return {
        key: `well-${index}`,
        label:
          code && code !== name ? `水源井 ${name} · ${code}` : `水源井 ${name}`,
        value: fmt(row?.outPress ?? row?.waterLevel ?? row?.outInstantFlow),
        note: formatMillis(readMillis(row?.valueDate)) ?? "无时刻",
        factKey: `well:${index}`
      };
    });
}
function statusRows(): ListRow[] {
  return statusModel.value.devices.map(device => ({
    key: `status-${device.code}`,
    label: device.name.startsWith(device.type)
      ? device.name
      : `${device.type} ${device.name}`,
    value: RUN_STATE_LABEL[device.state],
    tone: RUN_STATE_TONE[device.state],
    note: [device.parentName, device.valueDate ?? "无采集时刻"]
      .filter(Boolean)
      .join(" · "),
    stale: device.stale
  }));
}
function pipeRows(): ListRow[] {
  const counts = new Map<string, number>();
  for (const feature of pipes.value?.features ?? []) {
    const key = asText(feature?.properties?.MATERIAL) || "空/其它";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      key: `pipe-${key}`,
      label: `材质 · ${key}`,
      value: `${count} 段`,
      note: "按 MATERIAL 真值分组",
      factKey: ""
    }));
}
function opsRows(): ListRow[] {
  const view = buildYunyingView(yunying.value);
  const structural = new Set<string>(YUNYING_STRUCTURAL_NULL_KEYS);
  const noSensor = new Set<string>(YUNYING_NO_SENSOR_KEYS);
  function describe(cell: { key: string; text: string }): {
    value: string;
    note: string;
  } {
    if (structural.has(cell.key))
      return { value: "未接入", note: "结果集无此列（结构性缺失）" };
    if (noSensor.has(cell.key))
      return {
        value: "无测点",
        note:
          YUNYING_NO_SENSOR_REASON[
            cell.key as keyof typeof YUNYING_NO_SENSOR_REASON
          ] ?? "没有这个测点"
      };
    return { value: cell.text, note: cell.text === "—" ? "本刻无值" : "有值" };
  }
  const singles = view.singles.map(cell => ({
    key: `ops-${cell.key}`,
    label: cell.label,
    ...describe(cell),
    factKey: ""
  }));
  const pairs = view.pairs.flatMap(group =>
    group.cells.map(cell => ({
      key: `ops-${cell.key}`,
      label: `${group.label}·${cell.label}`,
      ...describe(cell),
      factKey: ""
    }))
  );
  return [...singles, ...pairs];
}
function showDrop(
  kind: string,
  rect: DOMRect | undefined,
  payload: Partial<DropState>
) {
  activeChip.value = kind;
  Object.assign(drop, {
    title: "",
    note: "",
    rows: [],
    searchable: true,
    countText: "",
    ...positionOf(rect),
    ...payload
  });
  void nextTick(measureSafe);
}
function setView(mode: "2d" | "3d") {
  if (viewMode.value === mode) return;
  viewMode.value = mode;
  if (mode === "2d") terrainStatus.value = { state: "off" };
}
function setExaggeration(value: number) {
  exaggeration.value =
    value === PIPE_EXAGGERATION_TRUE
      ? PIPE_EXAGGERATION_TRUE
      : PIPE_EXAGGERATION_DEFAULT;
}
function fitAll() {
  if (map.value) fitToDistrict(map.value);
}
function onChip(kind: string, rect: DOMRect) {
  if (activeChip.value === kind) {
    activeChip.value = "";
    return;
  }
  if (kind === "todo")
    showDrop(kind, rect, {
      title: "待办",
      rows: todoRows(),
      note: ""
    });
  else if (kind === "alarm")
    showDrop(kind, rect, {
      title: "报警 · 最新批次",
      rows: alarmRows(),
      note: ""
    });
  else if (kind === "status") {
    const summary = statusModel.value.summary;
    showDrop(kind, rect, {
      title: "设备状态 · 逐台",
      rows: statusRows(),
      countText: `${summary.total} 台`,
      note: ""
    });
  } else if (kind === "pipe") {
    showDrop(kind, rect, {
      title: `管网管段 · ${pipeCount.value} 段`,
      rows: pipeRows(),
      searchable: false,
      note: ""
    });
  } else
    showDrop(kind, rect, {
      title: "图上设备",
      rows: [...heroListRows(), ...clusterListRows(), ...wellListRows()],
      note: ""
    });
}
function todoFact(row: AuthTodoRow, index: number): FactTarget {
  return {
    kind: "todo",
    key: `todo-${index}`,
    title: `待办 · ${asText(row?.taskName) || asText(row?.taskDefKey)}`,
    subtitle: "",
    rows: [
      { label: "节点", value: asText(row?.taskDefKey) || "—" },
      { label: "到达", value: todoTimeText(row) },
      {
        label: "指派",
        value: row?.assignee ? "已指派（姓名不进总览）" : "未指派"
      }
    ],
    warning: undefined
  };
}
function alarmFact(row: RawAlarmRow, index: number): FactTarget {
  return {
    kind: "alarm",
    key: `alarm-${index}`,
    title: `报警批次命中 · ${asText(row?.alarmName) || asText(row?.alarmCode)}`,
    subtitle: "",
    rows: [
      { label: "设备 code", value: asText(row?.alarmCode) || "—" },
      { label: "项目", value: asText(row?.alarmItem) || "—" },
      { label: "Alarm_Value", value: fmt(row?.alarmValue) },
      {
        label: "批次时刻",
        value: formatMillis(readMillis(row?.alarmTime)) ?? "—"
      }
    ],
    warning: undefined
  };
}
function thresholdText(hero: HeroView): string {
  if (!hero.thresholdKnown) return "阈值未知（阈值接口不可用）";
  return hero.threshold
    ? `已配 ${hero.threshold.lower} – ${hero.threshold.upper}`
    : "未配阈值（不判健康）";
}
function heroFact(hero: HeroView): FactTarget {
  return {
    kind: "device",
    key: `hero-${hero.code}`,
    title: `${hero.type} ${hero.name} · ${hero.code}`,
    subtitle: "",
    rows: [
      { label: "类型", value: hero.type },
      { label: "code", value: hero.code },
      {
        label: "坐标",
        value: `${hero.lon.toFixed(6)}, ${hero.lat.toFixed(6)}`
      },
      {
        label: hero.fieldLabel,
        value: hero.hasReading ? fmt(hero.value) : "—"
      },
      { label: "读数时刻", value: hero.valueDate ?? "—" },
      { label: "阈值", value: thresholdText(hero) }
    ],
    warning: undefined
  };
}
function wellFact(row: RawWaterCell, index: number): FactTarget {
  const value = row?.outPress ?? row?.waterLevel ?? row?.outInstantFlow ?? null;
  const name = asText(row?.deviceName) || asText(row?.code);
  const code = asText(row?.code);
  return {
    kind: "device",
    key: `well-${index}`,
    title:
      code && code !== name ? `水源井 ${name} · ${code}` : `水源井 ${name}`,
    subtitle: "",
    rows: [
      { label: "code", value: asText(row?.code) || "—" },
      { label: "父节点", value: asText(row?.parentcode) || "—" },
      { label: "读数", value: value === null ? "—" : fmt(value) },
      {
        label: "读数时刻",
        value: formatMillis(readMillis(row?.valueDate)) ?? "—"
      }
    ]
  };
}
function deviceFact(point: DevicePoint): FactTarget {
  return {
    kind: "device",
    key: `device-${point.code}`,
    title: `${point.type} ${point.name} · ${point.code}`,
    subtitle: "",
    rows: [
      { label: "类型", value: point.type },
      { label: "code", value: point.code },
      {
        label: "坐标",
        value: `${point.lon.toFixed(6)}, ${point.lat.toFixed(6)}`
      },
      {
        label: point.fieldLabel,
        value: point.value === null ? "—" : fmt(point.value)
      },
      { label: "读数时刻", value: point.valueDate ?? "—" }
    ],
    warning: undefined
  };
}
function onSelectRow(row: ListRow) {
  activeChip.value = "";
  const key = row.factKey ?? "";
  if (key.startsWith("todo:")) {
    const index = Number(key.slice(5));
    if (todos.value[index]) openFact(todoFact(todos.value[index], index));
    return;
  }
  if (key.startsWith("alarm:")) {
    const index = Number(key.slice(6));
    if (alarms.value[index]) openFact(alarmFact(alarms.value[index], index));
    return;
  }
  if (key.startsWith("hero:")) {
    const code = key.slice(5);
    const hero = model.value.heroes.find(item => item.code === code);
    if (hero) onSelectHero(hero);
    return;
  }
  if (key.startsWith("device:")) {
    const code = key.slice(7);
    const point = model.value.clustered.find(item => item.code === code);
    if (point) openFact(deviceFact(point));
    return;
  }
  if (key.startsWith("well:")) {
    const index = Number(key.slice(5));
    if (wells.value[index]) openFact(wellFact(wells.value[index], index));
  }
}
function onSelectHero(hero: HeroView, anchor?: TagAnchor) {
  selectedHero.value = hero;
  openFact(heroFact(hero), anchor);
  drawerOpen.value = true;
  void nextTick(measureSafe);
}
function onSelectAlarm(row: RawAlarmRow, anchor?: TagAnchor) {
  const code = asText(row?.alarmCode);
  selectedAlarmCode.value = code || null;
  openFact(alarmFact(row, alarms.value.indexOf(row)), anchor);
  const target = [...model.value.heroes, ...model.value.clustered].find(
    item => item.code === code
  );
  if (target && map.value) {
    map.value.flyTo({
      center: [target.lon, target.lat],
      zoom: Math.max(map.value.getZoom(), 13),
      duration: 700
    });
  }
  void nextTick(measureSafe);
}
function onSelectCluster(items: DevicePoint[], anchor?: TagAnchor) {
  if (items.length === 1) {
    openFact(deviceFact(items[0]), anchor);
    return;
  }
  showDrop("cluster-cell", undefined, {
    title: `这一格 · ${items.length} 台设备`,
    rows: items.map(point => ({
      key: `cell-${point.code}`,
      label: `${point.type} ${point.name}`,
      value: point.value === null ? "—" : fmt(point.value),
      note: point.valueDate ?? "无时刻",
      stale: point.stale,
      factKey: `device:${point.code}`
    })),
    note: ""
  });
}
function onPipeClick(feature: RawFeature<RawPipeProperties>) {
  const objectId = asText(feature?.properties?.OBJECTID) || "—";
  fact.value = {
    kind: "pipe",
    key: `pipe-${objectId}`,
    title: `管段 OBJECTID ${objectId}`,
    subtitle: "",
    rows: pipeFactRows(feature),
    warning: undefined
  };
  void nextTick(measureSafe);
}
function measureSafe() {
  const root = rootRef.value;
  const stage = stageRef.value;
  if (!root || !stage) return;
  const rect = stage.getBoundingClientRect();
  stageSize.value = { w: rect.width, h: rect.height };
  safeRects.value = rectsOf(
    [
      root.querySelector(".ov-ops"),
      root.querySelector(".ov-alarm-panel"),
      root.querySelector(".ov-drawer.open"),
      root.querySelector(".ov-card")
    ],
    rect
  );
}
function onOpsToggle() {
  void nextTick(measureSafe);
}
function onResize() {
  narrow.value = window.innerWidth < 1280;
  void nextTick(measureSafe);
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  activeChip.value = "";
  closeFact();
  drawerOpen.value = false;
  void nextTick(() => {
    rootRef.value?.querySelector<HTMLElement>(".gis-topnav__trigger")?.focus();
    measureSafe();
  });
}
function onDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (
    !target.closest(".ov-drop") &&
    !target.closest(".ov-chip") &&
    !target.closest(".ov-ops") &&
    !target.closest(".ov-btn")
  )
    activeChip.value = "";
}
watch([drawerOpen, fact, degraded], () => void nextTick(measureSafe));
onMounted(() => {
  onResize();
  window.addEventListener("resize", onResize);
  window.addEventListener("keydown", onKeydown);
  document.addEventListener("click", onDocumentClick);
  void nextTick(measureSafe);
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", onResize);
  window.removeEventListener("keydown", onKeydown);
  document.removeEventListener("click", onDocumentClick);
});
</script>

<template>
  <div
    ref="rootRef"
    class="ov-screen"
    :class="{ 'drawer-open': drawerOpen, 'view-3d': viewMode === '3d' }"
  >
    <ScreenHeader
      :as-of="asOf"
      :stale-count="model.staleCount"
      :todo-count="todos.length"
      :device-count="model.mapCount"
      :active-chip="activeChip"
      :todo-unavailable="blocks.todo.state === 'error'"
      :status-summary="statusModel.summary"
      :pipe-count="pipeCount"
      :pipe-block="blocks.pipes"
      @chip="onChip"
      @refresh="refresh"
    />

    <div ref="stageRef" class="ov-stage">
      <template v-if="!degraded">
        <MapStage
          :boundary="boundary"
          :pipes="pipes"
          :mode="viewMode"
          :exaggeration="exaggeration"
          @ready="value => (map = value)"
          @fatal="value => (fatal = value)"
          @error="value => (mapError = value)"
          @pipe-click="onPipeClick"
          @blank="fact = null"
          @terrain="value => (terrainStatus = value)"
          @pipes3d="value => (pipe3d = value)"
        />

        <div class="ov-ui">
          <AlarmPanel
            :alarms="alarms"
            :selected-code="selectedAlarmCode"
            :unavailable="blocks.alarm.state === 'error'"
            @select="onSelectAlarm"
          />

          <OpsBand
            :row="yunying"
            :block="blocks.yunying"
            :as-of-ops="asOf.ops"
            :refresh-error="yunyingRefreshError"
            @toggle="onOpsToggle"
            @detail="
              showDrop('ops', undefined, {
                title: '运营 13 格 · 逐格状态',
                rows: opsRows(),
                searchable: false,
                note:
                  '「未接入」表示该指标在当前版本没有接入，等也不会来；' +
                  '「无测点」表示设备上没有装这个传感器，刷新多少次也不会有值；' +
                  '「—」表示有这一项、此刻为空。三者都不补 0，也不臆造单位。'
              })
            "
          />

          <DeviceOverlay
            :map="map"
            :model="model"
            :alarms="alarms"
            :selected-code="selectedHero?.code ?? null"
            :selected-alarm-code="selectedAlarmCode"
            :safe="safeRects"
            :stage-size="stageSize"
            :visible="Boolean(map)"
            @select-hero="onSelectHero"
            @select-cluster="onSelectCluster"
            @select-alarm="onSelectAlarm"
            @hidden-change="value => (hiddenLabels = value)"
          />

          <div class="ov-view" role="group" aria-label="视角切换">
            <button
              type="button"
              class="vb"
              :class="{ on: viewMode === '2d' }"
              :aria-pressed="viewMode === '2d'"
              @click="setView('2d')"
            >
              2D 正射
            </button>
            <button
              type="button"
              class="vb"
              :class="{ on: viewMode === '3d' }"
              :aria-pressed="viewMode === '3d'"
              @click="setView('3d')"
            >
              3D 地形
            </button>
            <span class="vsep" aria-hidden="true" />
            <button
              type="button"
              class="vb"
              title="回到首屏取景（区界全图）；三维态下同时复位俯仰与旋转"
              @click="fitAll"
            >
              全图
            </button>
            <template v-if="viewMode === '3d'">
              <span class="vsep" aria-hidden="true" />
              <button
                type="button"
                class="vb"
                :class="{ on: exaggeration === 6 }"
                :aria-pressed="exaggeration === 6"
                title="垂直夸张 ×6（默认）"
                @click="setExaggeration(6)"
              >
                夸张 ×6
              </button>
              <button
                type="button"
                class="vb"
                :class="{ on: exaggeration === 1 }"
                :aria-pressed="exaggeration === 1"
                title="×1 等比"
                @click="setExaggeration(1)"
              >
                ×1 等比
              </button>
            </template>
            <span v-if="viewNote" class="vn" role="status">{{ viewNote }}</span>
          </div>

          <FactCard :fact="fact" :pos="factPos" @close="closeFact" />

          <TrendDrawer
            :hero="selectedHero"
            :anchor="model.anchorMillis"
            :open="drawerOpen"
            @toggle="drawerOpen = !drawerOpen"
            @close="drawerOpen = false"
          />

          <ListDropdown
            v-if="activeChip"
            :title="drop.title"
            :note="drop.note"
            :rows="drop.rows"
            :searchable="drop.searchable"
            :x="drop.x"
            :y="drop.y"
            :max-height="drop.maxHeight"
            :count-text="drop.countText"
            @close="activeChip = ''"
            @select="onSelectRow"
          />

          <p v-if="mapError" class="ov-map-error" role="status">
            {{ mapError }}
          </p>
        </div>
      </template>

      <div v-else class="ov-degraded">
        <h2>态势清单（地图降级）</h2>
        <p class="why">
          {{
            fatal
              ? `地图不可用：${fatal}。`
              : "视口宽度小于 1280，地图暂不渲染，改用可读的清单页。"
          }}
        </p>

        <section>
          <h3>设备计数</h3>
          <div class="row">
            <span>图上设备 / 常显 / 聚合散点 / 无坐标</span>
            <b>
              {{ model.mapCount }} / {{ model.heroes.length }} /
              {{ model.clustered.length }} / {{ model.offmapCount }}
            </b>
          </div>
          <div class="row">
            <span>读数 as-of / 早于批次</span>
            <b>{{ asOf.reading || "—" }} / {{ model.staleCount }} 台</b>
          </div>
          <div class="row">
            <span>报警最新批次 / 当前登录人待办</span>
            <b>{{ alarms.length }} / {{ todos.length }}</b>
          </div>
        </section>

        <section>
          <h3>常显设备读数（{{ model.heroes.length }} 台）</h3>
          <div v-for="hero in model.heroes" :key="hero.code" class="row">
            <span>{{ hero.type }} {{ hero.name }} · {{ hero.code }}</span>
            <b>
              {{ hero.hasReading ? fmt(hero.value) : "—" }}
              · {{ hero.valueDate || "无时刻"
              }}{{ hero.stale ? " · 陈旧" : "" }}
            </b>
          </div>
          <p v-if="model.heroes.length === 0" class="why">
            {{ blocks.devices.message || "设备台账尚未返回。" }}
          </p>
        </section>

        <section>
          <h3>报警 · 最新批次（{{ alarms.length }} 条）</h3>
          <div v-for="(row, index) in alarms" :key="index" class="row">
            <span>
              {{ asText(row.alarmName) || asText(row.alarmCode) }} ·
              {{ asText(row.alarmItem) }}
            </span>
            <b>
              {{ fmt(row.alarmValue) }} ·
              {{ formatMillis(readMillis(row.alarmTime)) || "—" }}
            </b>
          </div>
          <p class="why">
            原值带数据质量存疑声明；本页不判异常、不写「今日报警」。
          </p>
        </section>

        <section>
          <h3>我的待办（{{ todos.length }} 条）</h3>
          <div
            v-for="(row, index) in todos.slice(0, 8)"
            :key="index"
            class="row"
          >
            <span>{{ asText(row.taskName) || asText(row.taskDefKey) }}</span>
            <b
              >{{ todoTimeText(row) }} ·
              {{ row.assignee ? "已指派" : "未指派" }}</b
            >
          </div>
          <p class="why">
            空列表有歧义（可能引擎不可达）；不含姓名与用户主键。
          </p>
        </section>

        <section>
          <h3>运营 13 格</h3>
          <div v-for="row in opsRows()" :key="row.key" class="row">
            <span>{{ row.label }}</span>
            <b>{{ row.value }}</b>
          </div>
        </section>

        <div class="inline-drawer">
          <TrendDrawer
            :hero="selectedHero"
            :anchor="model.anchorMillis"
            :open="drawerOpen"
            @toggle="drawerOpen = !drawerOpen"
            @close="drawerOpen = false"
          />
        </div>
      </div>
    </div>

    <p class="ov-sr" role="status">{{ srSummary }}</p>
  </div>
</template>
