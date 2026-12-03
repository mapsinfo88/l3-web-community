<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { CLEARANCE_LIMITS } from "@/shared/gis/analysis/measure";
import {
  buildCsv,
  csvBlob,
  csvFileName,
  type CsvColumn,
  type CsvRow
} from "@/shared/gis/export/csv";
import { saveBlob } from "@/api/adapters/binary";
import type { AnalysisReadout } from "./analysisSession";
const props = defineProps<{
  readout: AnalysisReadout | null;
}>();
const emit = defineEmits<{
  (e: "demolition-draw"): void;
  (e: "reset"): void;
}>();
const PAGE_SIZE = CLEARANCE_LIMITS.recordByDist;
type DemolitionTab = "stats" | "points" | "pipes" | "basemap";
const SCODE_COLUMNS: readonly CsvColumn[] = [
  { key: "scode", label: "设施类别" },
  { key: "count", label: "数量(个)" }
];
const POINT_COLUMNS: readonly CsvColumn[] = [
  { key: "id", label: "ID" },
  { key: "scode", label: "设施类别" },
  { key: "expNo", label: "点号" }
];
const PIPE_COLUMNS: readonly CsvColumn[] = [
  { key: "id", label: "ID" },
  { key: "material", label: "材质" },
  { key: "startCover", label: "起点埋深" },
  { key: "endCover", label: "终点埋深" },
  { key: "clippedLengthM", label: "环内长度(m)" },
  { key: "scopeNote", label: "与范围关系" }
];
const CSV_NAMES: Record<Exclude<DemolitionTab, "basemap">, string> = {
  stats: "范围拆迁-分项",
  points: "范围拆迁-管点",
  pipes: "范围拆迁-管线"
};
const demolition = computed(() => props.readout?.demolition ?? null);
const tab = ref<DemolitionTab>("stats");
const pageNo = ref(1);
watch([demolition, tab], () => {
  pageNo.value = 1;
});
function fixed2(value: number): string {
  return value.toFixed(2);
}
function rawText(value: number | string | null): string {
  if (value === null || value === "") return "—";
  return String(value);
}
const pointSummary = computed<string>(() => {
  const counts = demolition.value?.scodeCounts ?? [];
  const total = demolition.value?.stats.pointTotal ?? 0;
  if (!counts.length) return `管点总记录：${total} 个（范围内没有管点）`;
  const parts = counts.map(
    (item, index) =>
      `${index === 0 ? "其中：" : ""}${item.scode ?? "类别未填"} ${item.count} 个`
  );
  return `管点总记录：${total} 个；${parts.join("，")}`;
});
const scodeRows = computed<CsvRow[]>(() =>
  (demolition.value?.scodeCounts ?? []).map(item => ({
    scode: item.scode ?? "类别未填",
    count: item.count
  }))
);
const pointRows = computed<CsvRow[]>(() =>
  (demolition.value?.points ?? []).map(row => ({
    id: row.id,
    scode: row.scode ?? "—",
    expNo: row.expNo ?? "—"
  }))
);
const pipeRows = computed<CsvRow[]>(() =>
  (demolition.value?.pipes ?? []).map(row => ({
    id: row.id,
    material: row.material ?? "—",
    startCover: rawText(row.startCover),
    endCover: rawText(row.endCover),
    clippedLengthM: fixed2(row.clippedLengthM),
    scopeNote: row.fullyInside
      ? "整根在环内"
      : row.pieces.length > 1
        ? `穿环 ${row.pieces.length} 段`
        : row.pieces.length === 1
          ? "裁到环内"
          : "几何不可用"
  }))
);
const columns = computed<readonly CsvColumn[]>(() =>
  tab.value === "points"
    ? POINT_COLUMNS
    : tab.value === "pipes"
      ? PIPE_COLUMNS
      : SCODE_COLUMNS
);
const rows = computed<CsvRow[]>(() =>
  tab.value === "points"
    ? pointRows.value
    : tab.value === "pipes"
      ? pipeRows.value
      : scodeRows.value
);
const visibleRows = computed<CsvRow[]>(() =>
  rows.value.slice((pageNo.value - 1) * PAGE_SIZE, pageNo.value * PAGE_SIZE)
);
function exportCsv(): void {
  if (!rows.value.length) return;
  const csv = buildCsv(columns.value, rows.value);
  const base = tab.value === "basemap" ? null : CSV_NAMES[tab.value];
  if (!base) return;
  saveBlob(csvBlob(csv), csvFileName(base));
}
</script>

<template>
  <section
    v-if="props.readout"
    class="demolition-panel"
    data-analysis="demolition-panel"
    :data-step="props.readout.step"
  >
    <p class="demolition-panel__title">{{ props.readout.title }}</p>
    <p class="demolition-panel__hint" data-analysis="hint">
      {{ props.readout.hint }}
    </p>
    <p v-if="props.readout.error" class="demolition-panel__error" role="alert">
      {{ props.readout.error }}
    </p>

    <div class="demolition-panel__controls" data-analysis="demolition-controls">
      <el-button
        size="small"
        type="primary"
        data-analysis="demolition-draw"
        @click="emit('demolition-draw')"
      >
        手绘多边形
      </el-button>
    </div>

    <template v-if="demolition">
      <div class="demolition-panel__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'stats' }"
          :aria-selected="tab === 'stats'"
          data-demo-tab="stats"
          @click="tab = 'stats'"
        >
          分析结果
          <em data-demo="scode-count"
            >{{ demolition.scodeCounts.length }} 类</em
          >
        </button>
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'points' }"
          :aria-selected="tab === 'points'"
          data-demo-tab="points"
          @click="tab = 'points'"
        >
          管点数据
          <em data-demo="point-count">{{ demolition.stats.pointTotal }} 个</em>
        </button>
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'pipes' }"
          :aria-selected="tab === 'pipes'"
          data-demo-tab="pipes"
          @click="tab = 'pipes'"
        >
          管线数据
          <em data-demo="pipe-count">{{ demolition.stats.pipeTotal }} 段</em>
        </button>

        <button
          type="button"
          role="tab"
          class="tab tab--pending"
          :class="{ 'is-on': tab === 'basemap' }"
          :aria-selected="tab === 'basemap'"
          data-demo-tab="basemap"
          @click="tab = 'basemap'"
        >
          基础地理数据
          <em data-demo="basemap-state">暂未开放</em>
        </button>
      </div>

      <template v-if="tab === 'stats'">
        <dl
          v-if="props.readout.lines.length"
          class="demolition-panel__stats"
          data-demo="stats"
        >
          <div
            v-for="item in props.readout.lines"
            :key="item.label"
            class="row"
          >
            <dt>{{ item.label }}</dt>
            <dd :class="`is-${item.level}`">{{ item.value }}</dd>
          </div>
        </dl>
        <p class="demolition-panel__note" data-demo="point-summary">
          {{ pointSummary }}
        </p>
      </template>

      <div v-if="tab !== 'basemap'" class="demolition-panel__head">
        <span class="demolition-panel__count" data-demo="count">
          {{ rows.length }} 行
        </span>
        <el-button
          size="small"
          class="demolition-panel__export"
          data-demo="export"
          :disabled="!rows.length"
          @click="exportCsv"
        >
          导出 CSV
        </el-button>
      </div>

      <p
        v-if="tab === 'basemap'"
        class="demolition-panel__pending"
        data-demo="basemap-pending"
      >
        该页签暂未开放，后续版本提供。
      </p>

      <template v-else>
        <p v-if="!rows.length" class="demolition-panel__note" data-demo="empty">
          {{
            tab === "points"
              ? "范围内没有管点：环可能画在管网之外，或管点图层没勾选。"
              : tab === "pipes"
                ? "范围内没有管线：环可能画在管网之外，或管线图层没勾选。"
                : "范围内没有管点，所以没有按设施类别的分项计数。"
          }}
        </p>
        <div v-else class="demolition-panel__table-wrap" data-demo="table">
          <table class="result-table">
            <thead>
              <tr>
                <th v-for="col in columns" :key="col.key">{{ col.label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in visibleRows" :key="index">
                <td v-for="col in columns" :key="col.key">
                  {{ row[col.key] }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <PagerBar
          v-if="rows.length > PAGE_SIZE"
          :total="rows.length"
          :page-no="pageNo"
          :page-size="PAGE_SIZE"
          @current-change="(value: number) => (pageNo = value)"
        />
        <p
          v-if="rows.length"
          class="demolition-panel__note"
          data-demo="page-note"
        >
          每页 {{ PAGE_SIZE }} 行（老 config recordByDist），共
          {{ rows.length }}
          行；导出 CSV 含全部。
        </p>
      </template>

      <p
        v-if="props.readout.disclaimer"
        class="demolition-panel__disclaimer"
        data-demo="disclaimer"
      >
        {{ props.readout.disclaimer }}
      </p>

      <el-button
        size="small"
        class="demolition-panel__reset"
        data-demo="reset"
        @click="emit('reset')"
      >
        重新选择
      </el-button>
    </template>
  </section>
</template>

<style scoped lang="scss">
.demolition-panel {
  font-size: 12px;

  &__title {
    margin: 0 0 4px;
    color: var(--ink);
    font-size: 13px;
  }

  &__hint {
    margin: 0 0 8px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }

  &__error {
    margin: 0 0 8px;
    padding: 6px 8px;
    color: #ffd0c4;
    font-size: 11px;
    line-height: 1.6;
    background: rgb(120 46 30 / 45%);
    border-radius: 6px;
  }

  &__controls {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 0 0 8px;
  }

  &__stats {
    margin: 0 0 8px;
  }

  &__tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 10px 0 0;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }

  &__head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 8px 0 4px;
  }

  &__count {
    color: var(--muted);
    font-size: 11px;
  }

  &__export {
    margin-left: auto;
  }

  &__note {
    margin: 0 0 6px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }

  &__pending {
    margin: 8px 0 0;
    padding: 8px 10px;
    color: #ffe0a3;
    font-size: 11px;
    line-height: 1.7;
    background: rgb(92 68 24 / 38%);
    border: 1px dashed rgb(217 164 65 / 55%);
    border-radius: 6px;
  }

  &__table-wrap {
    max-height: 264px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: 6px;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;

    &::-webkit-scrollbar {
      width: 4px;
      height: 4px;
    }

    &::-webkit-scrollbar-thumb {
      border-radius: 2px;
      background: var(--line);
    }
  }

  &__disclaimer {
    margin: 8px 0 0;
    color: #d9a441;
    font-size: 11px;
    line-height: 1.6;
  }

  &__reset {
    margin-top: 10px;
  }

  .row {
    display: flex;
    gap: 8px;
    padding: 2px 0;
    font-size: 12px;
    border-bottom: 1px dashed rgb(38 54 92 / 60%);

    dt {
      flex: none;
      width: 128px;
      color: var(--muted);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .is-warn {
      color: #ff9f87;
    }

    .is-muted {
      color: var(--muted);
    }
  }

  .tab {
    display: flex;
    flex: 1;
    gap: 6px;
    align-items: baseline;
    justify-content: center;
    padding: 5px 8px;
    color: var(--muted);
    font-size: 11.5px;
    background: rgb(38 54 92 / 30%);
    border: 1px solid var(--line);
    border-radius: 7px;
    cursor: pointer;

    em {
      font-size: 10.5px;
      font-style: normal;
    }

    &:hover {
      color: var(--ink);
    }

    &--pending {
      border-style: dashed;

      em {
        color: #d9a441;
      }
    }

    &.is-on {
      color: var(--ink);
      background: rgb(77 127 255 / 18%);
      border-color: rgb(77 127 255 / 55%);

      em {
        color: #ffb27a;
      }
    }
  }

  .result-table {
    width: 100%;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    border-collapse: collapse;

    th,
    td {
      padding: 3px 6px;
      text-align: left;
      white-space: nowrap;
      border-bottom: 1px solid rgb(38 54 92 / 45%);
    }

    th {
      position: sticky;
      top: 0;
      z-index: 1;
      color: var(--muted);
      font-weight: 600;
      background: rgb(24 32 50 / 98%);
    }

    td {
      color: var(--ink);
    }
  }
}
</style>
