<script setup lang="ts">
import { computed, ref } from "vue";
import AnalysisPanel from "./AnalysisPanel.vue";
import RegionPanel from "./RegionPanel.vue";
import FirePanel from "./FirePanel.vue";
import DemolitionPanel from "./DemolitionPanel.vue";
import AnalysisInfoCard from "@/modules/gis/console/AnalysisInfoCard.vue";
import SectionPanel from "@/modules/gis/panels/SectionPanel.vue";
import {
  PLANNED_ANALYSIS_ITEMS,
  type AnalysisMenuItem
} from "@/modules/gis/console/analysisMenu";
import { analysisSteps } from "./analysisSteps";
import type { AnalysisReadout } from "./analysisSession";
import type { ValvePlanUiState } from "./valvePlan";
import type { RawFeature, RawPipeProperties } from "@/api/gis";
import type { Topology } from "@/shared/gis/analysis/topology";
import type { CutLine } from "@/shared/gis/analysis/sectionNetwork";
import type { Position } from "@/shared/gis/analysis/measure";
import {
  ANALYSIS_ITEMS,
  type AnalysisItem,
  type AnalysisKind,
  type WorkspaceState
} from "./modes";
const props = defineProps<{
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
  (e: "close"): void;
  (e: "update:sectionOpen", next: boolean): void;
}>();
const running = computed<AnalysisKind | null>(() => props.mode.analysis);
const current = computed<AnalysisItem | null>(
  () => ANALYSIS_ITEMS.find(item => item.kind === running.value) ?? null
);
const sectionOn = computed(() => props.sectionOpen);
const planned = ref<AnalysisMenuItem | null>(null);
const steps = computed(() =>
  running.value
    ? analysisSteps(running.value, props.readout?.step ?? null)
    : null
);
function picks(kind: AnalysisKind): number {
  return analysisSteps(kind, null).labels.length - 1;
}
const SELECTION_KINDS: readonly AnalysisKind[] = [
  "connectivity",
  "burst",
  "valve",
  "buffer",
  "verticalBatch",
  "clearanceBatch",
  "fire"
];
const showsSelectionTip = computed(
  () => !!running.value && SELECTION_KINDS.includes(running.value)
);
function openSection(): void {
  planned.value = null;
  if (running.value) emit("stop");
  emit("update:sectionOpen", true);
}
function openPlanned(item: AnalysisMenuItem): void {
  if (running.value) emit("stop");
  if (sectionOn.value) emit("update:sectionOpen", false);
  planned.value = item;
}
function backToPicker(): void {
  planned.value = null;
  emit("update:sectionOpen", false);
  if (running.value) emit("stop");
}
const ICONS: Record<AnalysisKind | "section" | "planned", string> = {
  connectivity:
    `<circle cx="12" cy="5.4" r="2.4"/>` +
    `<circle cx="5.6" cy="17.6" r="2.4"/>` +
    `<circle cx="18.4" cy="17.6" r="2.4"/>` +
    `<path d="M10.6 7.5 7.1 15.3M13.4 7.5l3.5 7.8M8.2 16.4h7.6" stroke-width="1.4" opacity="0.85"/>`,
  burst:
    `<path d="M2.6 18.4h18.8" stroke-width="1.4" opacity="0.45"/>` +
    `<path d="M3.2 12.6h4.1M16.7 12.6h4.1" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M12 3.4 13.3 7.3 17.3 6.1 15.9 9.9 19.8 11.2 15.9 12.6 17.3 16.4 13.3 15.2 12 19.1 10.7 15.2 6.7 16.4 8.1 12.6 4.2 11.2 8.1 9.9 6.7 6.1 10.7 7.3Z"/>`,
  valve:
    `<path d="M4.1 6.6 12 12 4.1 17.4Z"/>` +
    `<path d="M19.9 6.6 12 12l7.9 5.4Z"/>` +
    `<path d="M12 11.9V4.4"/>` +
    `<path d="M9.5 4.4h5" stroke-width="1.6" stroke-linecap="round"/>`,
  cover:
    `<path d="M2.6 6.4h18.8" stroke-width="1.4" opacity="0.5"/>` +
    `<path d="M3.4 16.6h17.2" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M12 7.6v6.4" stroke-width="1.5"/>` +
    `<path d="m9.8 12 2.2 2.4L14.2 12" stroke-width="1.5"/>`,
  buffer:
    `<circle cx="12" cy="12" r="2.2"/>` +
    `<circle cx="12" cy="12" r="5.8" opacity="0.75"/>` +
    `<circle cx="12" cy="12" r="9.2" opacity="0.4" stroke-dasharray="2.6 2"/>`,
  verticalBatch:
    `<path d="M3 7.6h18" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M3 17.4h18" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>` +
    `<path d="M12 9.4v5.4" stroke-width="1.5"/>` +
    `<path d="m9.9 11.1 2.1-2.1 2.1 2.1M9.9 13.1l2.1 2.1 2.1-2.1" stroke-width="1.4"/>`,
  clearanceBatch:
    `<path d="M7.4 3v18" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M16.6 3v18" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>` +
    `<path d="M9.2 12h5.6" stroke-width="1.5"/>` +
    `<path d="m10.9 9.9-2.1 2.1 2.1 2.1M13.1 9.9l2.1 2.1-2.1 2.1" stroke-width="1.4"/>`,
  region:
    `<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="3" stroke-dasharray="2.6 2" opacity="0.7"/>` +
    `<path d="M5.6 9.4h12.8" stroke-width="2.1" stroke-linecap="round"/>` +
    `<path d="M12 5.6v12.8" stroke-width="2.1" stroke-linecap="round" opacity="0.55"/>`,
  fire:
    `<circle cx="12" cy="12" r="9.2" opacity="0.4" stroke-dasharray="2.6 2"/>` +
    `<path d="M12 5.4c2.4 2.7 3.9 4.5 3.9 6.7a3.9 3.9 0 0 1-7.8 0c0-1.3.6-2.5 1.6-3.7.5 1 1.1 1.6 1.8 1.8-.3-1.7-.1-3.3.5-4.8Z"/>`,
  demolition:
    `<path d="M4.2 7.8 10.6 3.2l7.2 2.8 2.6 6.9-5.1 6.5-8.3.6-3.6-6.2Z" stroke-dasharray="2.6 2" opacity="0.65"/>` +
    `<path d="M8.6 16v-4.3h6.8V16" stroke-width="1.8"/>` +
    `<path d="m7.4 11.9 5.5-3.7 4.2 3.7" stroke-width="1.5"/>` +
    `<path d="M11.1 16v-2.3h1.8V16" stroke-width="1.2" opacity="0.8"/>`,
  section:
    `<path d="M2.6 8.8h18.8" stroke-width="1.4" opacity="0.5"/>` +
    `<path d="M3.4 13.2 8.6 15.4l4.6-2.2 4 3 3.4-1.4" stroke-width="1.8"/>` +
    `<path d="M3.4 13.2v-4M3.4 13.2h2.4M18.2 15.2v3.4" stroke-width="1.2" opacity="0.7"/>`,
  planned:
    `<rect x="4.2" y="4.2" width="15.6" height="15.6" rx="2.6" stroke-dasharray="2.4 2"/>` +
    `<path d="M9.7 9.4a2.4 2.4 0 1 1 3.3 2.2c-.8.4-1 1-1 1.8" stroke-width="1.5"/>` +
    `<circle cx="12" cy="16.4" r="0.9" fill="currentColor" stroke="none"/>`
};
function iconSvg(kind: AnalysisKind | "section" | "planned"): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" ` +
    `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" ` +
    `stroke-linecap="round">${ICONS[kind]}</svg>`
  );
}
</script>

<template>
  <div class="gis-analysis" role="region" aria-label="管线分析">
    <div v-if="!current && !sectionOn && !planned" class="gis-analysis__picker">
      <div class="gis-analysis__picker-head">
        <span>选择一项分析 <em>或按 Esc 退出</em></span>
        <button
          type="button"
          class="gis-analysis__exit"
          title="退出分析（Esc）"
          @click="emit('close')"
        >
          × 退出
        </button>
      </div>
      <button
        v-for="item in ANALYSIS_ITEMS"
        :key="item.kind"
        type="button"
        class="pick"
        :class="`is-${item.kind}`"
        :data-analysis-kind="item.kind"
        :disabled="!item.delivered"
        @click="emit('start', item.kind)"
      >
        <span class="pick__icon" v-html="iconSvg(item.kind)" />
        <span class="pick__body">
          <span class="pick__title">
            {{ item.label }}
            <em>{{ picks(item.kind) }} 次选点</em>
          </span>
          <span class="pick__hint">{{ item.hint }}</span>
        </span>
        <span class="pick__go" aria-hidden="true">▸</span>
      </button>

      <button
        type="button"
        class="pick is-section"
        data-analysis-kind="section"
        @click="openSection"
      >
        <span class="pick__icon" v-html="iconSvg('section')" />
        <span class="pick__body">
          <span class="pick__title">
            横纵断面
            <em>1 次选点</em>
          </span>
          <span class="pick__hint">
            在图上点一根管段，出纵断面（沿管轴）与横断面（过中点 ±15 m）。
          </span>
        </span>
        <span class="pick__go" aria-hidden="true">▸</span>
      </button>

      <p class="gis-analysis__group-label">
        待接入 · 方案 4.1.6 余 {{ PLANNED_ANALYSIS_ITEMS.length }} 项 ·
        点开看前置条件
      </p>
      <button
        v-for="item in PLANNED_ANALYSIS_ITEMS"
        :key="item.code"
        type="button"
        class="pick is-planned"
        :data-analysis-code="item.code"
        @click="openPlanned(item)"
      >
        <span class="pick__icon" v-html="iconSvg('planned')" />
        <span class="pick__body">
          <span class="pick__title">
            {{ item.code }} {{ item.title }}
            <em>待接入</em>
          </span>
          <span class="pick__hint">{{ item.blocker }}</span>
        </span>
        <span class="pick__go" aria-hidden="true">▸</span>
      </button>
    </div>

    <div v-else-if="planned" class="gis-analysis__run">
      <div class="sect-head">
        <strong>{{ planned.code }} {{ planned.title }}</strong>
        <button
          type="button"
          class="gis-analysis__swap-inline"
          @click="backToPicker"
        >
          ← 换一项
        </button>
      </div>
      <AnalysisInfoCard :item="planned" />
    </div>

    <div v-else-if="sectionOn" class="gis-analysis__run">
      <div class="sect-head">
        <strong>横纵断面</strong>
        <button
          type="button"
          class="gis-analysis__swap-inline"
          @click="backToPicker"
        >
          ← 换一项
        </button>
      </div>

      <p v-if="!sectionFeature" class="gis-analysis__note">
        在图上点选一根管段，断面会按它的两端点、埋深与相邻管段直接算出来。
      </p>
      <SectionPanel
        v-else
        :feature="sectionFeature"
        :pipes="props.pipes"
        :topology="props.topology"
        :cut-line="props.sectionCut"
        @cut-draw="emit('cut-draw')"
        @cut-clear="emit('cut-clear')"
      />
    </div>

    <div v-else class="gis-analysis__run">
      <ol v-if="steps" class="steps" :data-step-index="steps.index">
        <li
          v-for="(label, index) in steps.labels"
          :key="label"
          class="steps__item"
          :class="{
            'is-done': index < steps.index,
            'is-active': index === steps.index
          }"
        >
          <span class="steps__num">{{ index + 1 }}</span>
          <span class="steps__label">{{ label }}</span>
        </li>
      </ol>

      <p v-if="showsSelectionTip" class="selected-tip">
        白色光晕 = 你在图上点选的那一个，其余颜色是分析结果
      </p>

      <RegionPanel
        v-if="running === 'region'"
        :readout="props.readout"
        @region-draw="shape => emit('region-draw', shape)"
        @reset="emit('reset')"
      />

      <FirePanel
        v-else-if="running === 'fire'"
        :readout="props.readout"
        @fire-radius="radiusM => emit('fire-radius', radiusM)"
        @fire-edge="edgeId => emit('fire-edge', edgeId)"
        @fire-center="center => emit('fire-center', center)"
        @reset="emit('reset')"
      />

      <DemolitionPanel
        v-else-if="running === 'demolition'"
        :readout="props.readout"
        @demolition-draw="emit('demolition-draw')"
        @reset="emit('reset')"
      />

      <AnalysisPanel
        v-else
        :readout="props.readout"
        :roads="props.roads"
        :plan="props.plan"
        @reset="emit('reset')"
        @toggle-failed="nodeId => emit('toggle-failed', nodeId)"
        @radius="radiusM => emit('radius', radiusM)"
        @membership="membership => emit('membership', membership)"
        @buffer-road="road => emit('buffer-road', road)"
        @cover-draw="emit('cover-draw')"
        @cover-viewport="emit('cover-viewport')"
        @batch-radius="radiusM => emit('batch-radius', radiusM)"
        @plan-save="name => emit('plan-save', name)"
        @plan-open="name => emit('plan-open', name)"
        @plan-delete="name => emit('plan-delete', name)"
        @plan-refresh="emit('plan-refresh')"
      />

      <button type="button" class="gis-analysis__swap" @click="emit('stop')">
        ← 换一项分析
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.gis-analysis {
  display: flex;
  flex-direction: column;
  min-height: 0;
  font-size: 12px;

  &__picker,
  &__run {
    min-height: 0;
    padding: 8px 6px;
    overflow-y: auto;
  }

  &__note {
    margin: 10px 2px 0;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }

  &__picker-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 0 2px 8px;
    padding-bottom: 7px;
    color: var(--muted);
    font-size: var(--fs-meta);
    border-bottom: 1px solid var(--line);

    em {
      margin-left: 6px;
      font-style: normal;
      opacity: 0.8;
    }
  }

  &__exit {
    flex: none;
    padding: 2px 8px;
    color: var(--muted);
    font-size: var(--fs-meta);
    background: transparent;
    border: 1px solid var(--line);
    border-radius: 6px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 14%);
      border-color: var(--accent);
    }

    &:focus-visible {
      outline: 1px solid var(--accent);
      outline-offset: 1px;
    }
  }

  &__group-label {
    margin: 12px 2px 6px;
    padding-top: 9px;
    font-size: 10.5px;
    color: var(--muted);
    border-top: 1px solid var(--line);
  }

  &__swap {
    width: 100%;
    margin-top: 10px;
    padding: 6px 0;
    color: var(--muted);
    font-size: 11px;
    background: rgb(38 54 92 / 30%);
    border: 1px solid var(--line);
    border-radius: 7px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 14%);
    }
  }

  &__swap-inline {
    margin-left: auto;
    padding: 2px 8px;
    color: var(--muted);
    font-size: 11px;
    background: transparent;
    border: 1px solid var(--line);
    border-radius: 6px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 14%);
    }
  }
}

.selected-tip {
  margin: 0 2px 8px;
  color: var(--muted);
  font-size: var(--fs-meta);
  line-height: 1.5;
}

.sect-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 2px 8px;

  strong {
    font-size: 12px;
    font-weight: 600;
    color: var(--ink);
  }
}

.pick {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  width: 100%;
  padding: 9px;
  text-align: left;
  color: var(--ink);
  background: rgb(24 32 50 / 78%);
  border: 1px solid transparent;
  border-radius: 9px;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;

  & + & {
    margin-top: 7px;
  }

  &:hover:not(:disabled) {
    background: rgb(77 127 255 / 12%);
    border-color: rgb(77 127 255 / 45%);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &__icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    background: rgb(38 54 92 / 55%);
  }

  &.is-connectivity &__icon {
    color: #6ea0ff;
    background: rgb(77 127 255 / 18%);
  }

  &.is-burst &__icon {
    color: #ff9375;
    background: rgb(210 86 60 / 20%);
  }

  &.is-valve &__icon {
    color: #f2b45c;
    background: rgb(210 150 60 / 18%);
  }

  &.is-cover &__icon {
    color: #ff9f43;
    background: rgb(255 159 67 / 16%);
  }

  &.is-buffer &__icon {
    color: #4dd0e1;
    background: rgb(77 208 225 / 14%);
  }

  &.is-verticalBatch &__icon,
  &.is-clearanceBatch &__icon {
    color: #b48cf2;
    background: rgb(180 140 242 / 16%);
  }

  &.is-region &__icon {
    color: #ffd166;
    background: rgb(255 209 102 / 14%);
  }

  &.is-fire &__icon {
    color: #ff5a5f;
    background: rgb(255 90 95 / 16%);
  }

  &.is-section &__icon {
    color: #4fc7b0;
    background: rgb(60 190 168 / 18%);
  }

  &.is-planned &__icon {
    color: #8b93a7;
    background: rgb(139 147 167 / 14%);
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  &__title {
    display: flex;
    align-items: baseline;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 600;

    em {
      color: var(--muted);
      font-size: 10.5px;
      font-style: normal;
      font-weight: 400;
    }
  }

  &__hint {
    color: var(--muted);
    font-size: 11px;
    line-height: 1.55;
  }

  &__go {
    margin-left: auto;
    color: var(--muted);
    font-size: 11px;
    align-self: center;
  }
}

.steps {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 0 10px;
  padding: 0;
  list-style: none;

  &__item {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    min-width: 0;
    color: var(--muted);
    font-size: 10.5px;
    white-space: nowrap;

    &:not(:last-child)::after {
      content: "";
      flex: 1;
      height: 1px;
      margin-left: 2px;
      background: var(--line);
    }

    &.is-done {
      color: #8fb4ff;

      .steps__num {
        color: #fff;
        background: rgb(77 127 255 / 75%);
        border-color: transparent;
      }
    }

    &.is-active {
      color: var(--ink);

      .steps__num {
        color: #fff;
        background: var(--accent);
        border-color: transparent;
        box-shadow: 0 0 0 2px rgb(77 127 255 / 22%);
      }
    }
  }

  &__num {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 15px;
    height: 15px;
    font-size: 9.5px;
    border: 1px solid var(--line);
    border-radius: 50%;
  }

  &__label {
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
