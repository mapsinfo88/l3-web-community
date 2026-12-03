<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { hasPerms } from "@/utils/auth";
import LayerPanel from "./LayerPanel.vue";
import QueryPanel from "./QueryPanel.vue";
import AnalysisWorkbench from "@/modules/gis/workspace/AnalysisWorkbench.vue";
import type { GisLayerSpec } from "@/shared/gis/spec/layerManifest";
import type { BasemapGroup } from "@/shared/gis/layers/basemapProgress";
import type { StateView } from "@/api/adapters/uiState";
import type { FocusField } from "@/shared/gis/layers/focus";
import type { ExtentStats } from "./extentStats";
import type { RawFeature, RawPipeProperties } from "@/api/gis";
import type { Topology } from "@/shared/gis/analysis/topology";
import type { CutLine } from "@/shared/gis/analysis/sectionNetwork";
import type { Position } from "@/shared/gis/analysis/measure";
import type {
  AnalysisKind,
  WorkspaceState
} from "@/modules/gis/workspace/modes";
import type { AnalysisReadout } from "@/modules/gis/workspace/analysisSession";
import type { ValvePlanUiState } from "@/modules/gis/workspace/valvePlan";
import {
  groupedQueryMenu,
  isDrawerMode,
  type QueryIconKey,
  type QueryMenuItem,
  type QueryMode
} from "./queryMenu";
const props = defineProps<{
  active: "layers" | "query" | "analysis" | null;
  queryMode: QueryMode;
  layers: readonly GisLayerSpec[];
  visible: Record<string, boolean>;
  basemapNote: string;
  basemapBar: {
    group: BasemapGroup;
    ratio: number;
    text: string;
  } | null;
  pipesView: StateView;
  pointsView: StateView;
  devicesView: StateView;
  districtView: StateView;
  pipeCount: number;
  pointCount: number;
  deviceCount: number;
  deviceNote: string;
  districtCount: number;
  stats: ExtentStats;
  loading: boolean;
  mode: WorkspaceState;
  readout: AnalysisReadout | null;
  sectionFeature: RawFeature<RawPipeProperties> | null;
  sectionCut: CutLine | null;
  pipes: readonly RawFeature<RawPipeProperties>[];
  topology: Topology | null;
  sectionOpen: boolean;
  roads: readonly string[];
  plan: ValvePlanUiState;
}>();
const emit = defineEmits<{
  (e: "update:active", next: "layers" | "query" | "analysis" | null): void;
  (e: "update:queryMode", next: QueryMode): void;
  (e: "update:sectionOpen", next: boolean): void;
  (e: "toggle", layerId: string, next: boolean): void;
  (e: "retry"): void;
  (e: "reload"): void;
  (e: "locate", by: FocusField, value: string): void;
  (e: "open-query", id: QueryMode): void;
  (e: "start", kind: AnalysisKind): void;
  (e: "reset"): void;
  (e: "toggle-failed", nodeId: string): void;
  (e: "radius", radiusM: number): void;
  (e: "membership", membership: "intersects" | "contains"): void;
  (e: "buffer-road", road: string): void;
  (e: "cover-draw"): void;
  (e: "cover-viewport"): void;
  (e: "region-draw", shape: "rect" | "polygon"): void;
  (e: "fire-radius", radiusM: number): void;
  (e: "fire-edge", edgeId: string | null): void;
  (e: "fire-center", center: Position): void;
  (e: "demolition-draw"): void;
  (e: "batch-radius", radiusM: number): void;
  (e: "plan-save", name: string): void;
  (e: "plan-open", name: string): void;
  (e: "plan-delete", name: string): void;
  (e: "plan-refresh"): void;
  (e: "cut-draw"): void;
  (e: "cut-clear"): void;
  (e: "stop"): void;
}>();
type DockTab = "layers" | "query" | "analysis";
const TAB_ICONS: Record<DockTab, string> = {
  layers:
    `<path d="M12 3.6 3.6 8l8.4 4.4L20.4 8Z"/>` +
    `<path d="m3.6 12.3 8.4 4.4 8.4-4.4" opacity="0.6"/>` +
    `<path d="m3.6 16.5 8.4 4.4 8.4-4.4" opacity="0.34"/>`,
  query:
    `<circle cx="10.6" cy="10.6" r="6.2"/>` +
    `<path d="M15.4 15.4 20.4 20.4" stroke-width="1.9"/>` +
    `<path d="M7.6 11.4h5.4M7.6 9h3.6" stroke-width="1.2" opacity="0.72"/>`,
  analysis:
    `<path d="M4.2 12h5"/>` +
    `<path d="M9.2 12 13.8 7.2h5.2M9.2 12l4.6 4.8h5.2" stroke-width="1.5"/>` +
    `<circle cx="3.9" cy="12" r="1.9"/>` +
    `<circle cx="20.4" cy="7.2" r="1.9"/>` +
    `<circle cx="20.4" cy="16.8" r="1.9"/>`
};
function tabIcon(id: DockTab): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" ` +
    `stroke-linecap="round">${TAB_ICONS[id]}</svg>`
  );
}
const QUERY_ICONS: Record<QueryIconKey, string> = {
  road:
    `<path d="M9.4 4.6 6.6 19.4M14.6 4.6l2.8 14.8"/>` +
    `<path d="M12 5.6v2.6M12 10.9v2.6M12 16.2v2.2" stroke-width="1.3" opacity="0.72"/>`,
  filter:
    `<path d="M4.6 7.5h14.8M4.6 12h14.8M4.6 16.5h14.8" opacity="0.5"/>` +
    `<circle cx="9.4" cy="7.5" r="1.9"/><circle cx="15" cy="12" r="1.9"/><circle cx="7.6" cy="16.5" r="1.9"/>`,
  ruler:
    `<path d="M4 14.6 14.6 4l5.4 5.4L9.4 20Z"/>` +
    `<path d="m5.8 12.8 1.8 1.8M8.6 10l1.8 1.8M11.4 7.2l1.8 1.8" stroke-width="1.3"/>`,
  bars:
    `<path d="M4.4 19.6h15.2" opacity="0.6"/>` +
    `<path d="M8 19.6v-5.2M12.4 19.6V8.4M16.8 19.6v-7.6" stroke-width="2"/>`,
  gauge:
    `<path d="M4.6 16.4a7.4 7.4 0 1 1 14.8 0"/>` +
    `<path d="m12 16.4 3.6-5"/><circle cx="12" cy="16.4" r="1.5"/>`,
  "region-ruler":
    `<path d="M12 3.6 20.4 9.4l-3.2 10H6.8L3.6 9.4Z" opacity="0.55"/>` +
    `<path d="m8.8 14.6 6.4-5.8"/><circle cx="8.8" cy="14.6" r="1.3"/><circle cx="15.2" cy="8.8" r="1.3"/>`,
  "region-bars":
    `<path d="M12 3.6 20.4 9.4l-3.2 10H6.8L3.6 9.4Z" opacity="0.55"/>` +
    `<path d="M9.4 16.4v-2.4M12 16.4v-5.4M14.6 16.4v-3.4" stroke-width="1.8"/>`,
  "region-dots":
    `<path d="M12 3.6 20.4 9.4l-3.2 10H6.8L3.6 9.4Z" opacity="0.55"/>` +
    `<circle cx="9.6" cy="11.4" r="1.3"/><circle cx="14.4" cy="12.6" r="1.3"/><circle cx="11.6" cy="16" r="1.3"/>`
};
function queryIcon(key: QueryIconKey): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" ` +
    `stroke-linecap="round" aria-hidden="true">${QUERY_ICONS[key]}</svg>`
  );
}
function switchTo(id: "layers" | "analysis"): void {
  emit("update:active", props.active === id ? null : id);
}
const hasQueryPerms = computed(() => hasPerms("查询统计"));
const hasAnalysisPerms = computed(() => hasPerms("空间分析"));
const queryMenuOpen = ref(false);
const queryRoot = ref<HTMLElement | null>(null);
const queryGroups = groupedQueryMenu();
function toggleQueryMenu(): void {
  queryMenuOpen.value = !queryMenuOpen.value;
  if (!queryMenuOpen.value) return;
  if (isDrawerMode(props.queryMode)) {
    emit("update:active", null);
    return;
  }
  if (props.active !== "query") emit("update:active", "query");
}
function pickQuery(item: QueryMenuItem): void {
  queryMenuOpen.value = false;
  emit("update:queryMode", item.id);
  if (isDrawerMode(item.id)) {
    emit("update:active", null);
    emit("open-query", item.id);
    return;
  }
  emit("update:active", "query");
}
function onDocPointerDown(event: PointerEvent): void {
  if (!queryMenuOpen.value) return;
  const el = queryRoot.value;
  if (el && !el.contains(event.target as Node)) queryMenuOpen.value = false;
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  if (queryMenuOpen.value) {
    queryMenuOpen.value = false;
    return;
  }
  if (props.active === "analysis") closeAnalysis();
}
onMounted(() => {
  document.addEventListener("pointerdown", onDocPointerDown);
  document.addEventListener("keydown", onKeydown, true);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocPointerDown);
  document.removeEventListener("keydown", onKeydown, true);
});
function closeAnalysis(): void {
  emit("stop");
  emit("update:active", null);
}
</script>

<template>
  <div class="gis-dock-right">
    <Teleport to="#gis-bar-tabs" defer>
      <div class="gis-dock-right__tabs" role="tablist" aria-label="地图配置">
        <button
          type="button"
          role="tab"
          class="tb-btn"
          :class="{ 'is-active': active === 'layers' }"
          :aria-selected="active === 'layers'"
          @click="switchTo('layers')"
        >
          <span class="gis-dock-tab__icon" v-html="tabIcon('layers')" />
          图层管理
        </button>

        <div v-if="hasQueryPerms" ref="queryRoot" class="gis-dock-drop">
          <button
            type="button"
            class="tb-btn"
            :class="{ 'is-active': active === 'query' || queryMenuOpen }"
            aria-haspopup="menu"
            :aria-expanded="queryMenuOpen"
            @click="toggleQueryMenu"
          >
            <span class="gis-dock-tab__icon" v-html="tabIcon('query')" />
            查询统计
            <span class="gis-dock-caret">{{ queryMenuOpen ? "▴" : "▾" }}</span>
          </button>

          <div
            v-if="queryMenuOpen"
            class="gis-dock-menu"
            role="menu"
            aria-label="查询菜单"
          >
            <div v-for="group in queryGroups" :key="group.group">
              <button
                v-for="item in group.items"
                :key="item.id"
                type="button"
                role="menuitem"
                class="gis-dock-menu__item"
                :class="{ 'is-current': queryMode === item.id }"
                @click="pickQuery(item)"
              >
                <span
                  class="gis-dock-menu__icon"
                  :title="item.code"
                  v-html="queryIcon(item.icon)"
                />
                <span class="gis-dock-menu__title">{{ item.title }}</span>
                <span
                  v-if="item.status === 'planned'"
                  class="gis-dock-menu__badge"
                >
                  待接入
                </span>
                <span
                  v-else-if="queryMode === item.id"
                  class="gis-dock-menu__check"
                  >✓</span
                >
              </button>
            </div>
            <p class="gis-dock-menu__foot">
              选一项即在左侧抽屉里填条件；道路、属性两项命中的要素在图上标红
            </p>
          </div>
        </div>

        <button
          v-if="hasAnalysisPerms"
          type="button"
          role="tab"
          class="tb-btn"
          :class="{ 'is-active': active === 'analysis' }"
          :aria-selected="active === 'analysis'"
          title="再点一次收起分析"
          @click="switchTo('analysis')"
        >
          <span class="gis-dock-tab__icon" v-html="tabIcon('analysis')" />
          管网分析
        </button>
      </div>
    </Teleport>

    <section
      v-if="active && !(active === 'query' && isDrawerMode(props.queryMode))"
      class="gis-dock-card"
      :class="`is-${active}`"
      role="tabpanel"
    >
      <LayerPanel
        v-if="active === 'layers'"
        :layers="props.layers"
        :visible="props.visible"
        :basemap-note="props.basemapNote"
        :basemap-bar="props.basemapBar"
        @toggle="(id, next) => emit('toggle', id, next)"
      />

      <QueryPanel
        v-else-if="active === 'query' && !isDrawerMode(props.queryMode)"
        :mode="props.queryMode"
        :pipes-view="props.pipesView"
        :points-view="props.pointsView"
        :devices-view="props.devicesView"
        :district-view="props.districtView"
        :pipe-count="props.pipeCount"
        :point-count="props.pointCount"
        :device-count="props.deviceCount"
        :device-note="props.deviceNote"
        :district-count="props.districtCount"
        :stats="props.stats"
        :loading="props.loading"
        @retry="emit('retry')"
        @reload="emit('reload')"
        @locate="(by, value) => emit('locate', by, value)"
      />

      <AnalysisWorkbench
        v-else
        :mode="props.mode"
        :readout="props.readout"
        :section-feature="props.sectionFeature"
        :section-cut="props.sectionCut"
        :pipes="props.pipes"
        :topology="props.topology"
        :section-open="props.sectionOpen"
        :roads="props.roads"
        :plan="props.plan"
        @start="kind => emit('start', kind)"
        @reset="emit('reset')"
        @toggle-failed="nodeId => emit('toggle-failed', nodeId)"
        @radius="radiusM => emit('radius', radiusM)"
        @membership="membership => emit('membership', membership)"
        @buffer-road="road => emit('buffer-road', road)"
        @cover-draw="emit('cover-draw')"
        @cover-viewport="emit('cover-viewport')"
        @region-draw="shape => emit('region-draw', shape)"
        @fire-radius="radiusM => emit('fire-radius', radiusM)"
        @fire-edge="edgeId => emit('fire-edge', edgeId)"
        @fire-center="center => emit('fire-center', center)"
        @demolition-draw="emit('demolition-draw')"
        @batch-radius="radiusM => emit('batch-radius', radiusM)"
        @plan-save="name => emit('plan-save', name)"
        @plan-open="name => emit('plan-open', name)"
        @plan-delete="name => emit('plan-delete', name)"
        @plan-refresh="emit('plan-refresh')"
        @cut-draw="emit('cut-draw')"
        @cut-clear="emit('cut-clear')"
        @stop="emit('stop')"
        @close="closeAnalysis"
        @update:section-open="next => emit('update:sectionOpen', next)"
      />
    </section>
  </div>
</template>

<style scoped lang="scss">
.gis-dock-right {
  position: absolute;
  top: calc(var(--tb-h, 43px) + 8px);
  right: calc(var(--dock) + 12px);
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  pointer-events: none;
  transition: right 0.2s ease;

  &__tabs {
    position: relative;
    z-index: 5;
    display: flex;
    gap: 6px;
    pointer-events: auto;
  }
}

.gis-dock-tab__icon {
  display: inline-flex;

  :deep(svg) {
    display: block;
  }
}

.gis-dock-drop {
  position: relative;
  display: inline-flex;
}

.gis-dock-caret {
  font-size: var(--fs-code);
  opacity: 0.8;
}

.gis-dock-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 20;
  width: 296px;
  max-height: min(560px, calc(100vh - 120px));
  overflow-y: auto;
  padding: 6px;
  color: var(--ink);
  font-size: var(--fs-label);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 14px 32px rgb(0 0 0 / 44%);
  backdrop-filter: blur(8px);
  pointer-events: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;

  &__item {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    padding: 6px 8px;
    color: var(--ink);
    font-size: var(--fs-label);
    text-align: left;
    background: transparent;
    border: 0;
    border-radius: 7px;
    cursor: pointer;
    transition:
      background 0.12s ease,
      box-shadow 0.12s ease;

    &:hover {
      background: rgb(77 127 255 / 16%);
    }

    &:focus-visible {
      outline: 1px solid var(--accent);
      outline-offset: 1px;
    }

    &.is-current {
      background: rgb(77 127 255 / 10%);
      box-shadow: inset 2px 0 0 var(--accent);

      .gis-dock-menu__icon {
        color: var(--accent);
        opacity: 1;
      }
    }
  }

  &__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 16px;
    height: 16px;
    color: var(--muted);
    opacity: 0.82;
  }

  &__title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__badge {
    flex: none;
    padding: 1px 6px;
    color: var(--muted);
    font-size: var(--fs-code);
    border: 1px solid var(--line);
    border-radius: 999px;
  }

  &__check {
    flex: none;
    color: var(--accent);
    font-weight: 700;
  }

  &__foot {
    margin: 8px 8px 2px;
    padding-top: 7px;
    color: var(--muted);
    font-size: var(--fs-meta);
    line-height: 1.5;
    border-top: 1px solid var(--line);
  }
}

.gis-dock-card {
  max-height: calc(100vh - 46px - 46px);
  overflow-y: auto;
  padding: 8px 10px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 12px 28px rgb(0 0 0 / 34%);
  backdrop-filter: blur(6px);
  pointer-events: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 2px;
    background: var(--line);
  }

  &.is-layers {
    width: 232px;
  }

  &.is-query {
    width: 306px;
  }

  &.is-analysis {
    width: 440px;
  }
}
</style>
