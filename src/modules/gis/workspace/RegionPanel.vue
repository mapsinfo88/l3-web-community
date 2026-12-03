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
  (e: "region-draw", shape: "rect" | "polygon"): void;
  (e: "reset"): void;
}>();
const PAGE_SIZE = CLEARANCE_LIMITS.recordByDist;
const PAIR_COLUMNS: readonly CsvColumn[] = [
  { key: "idA", label: "管线A" },
  { key: "idB", label: "管线B" },
  { key: "horActual", label: "水平实际净距(m)" },
  { key: "horStandard", label: "水平规范净距(m)" },
  { key: "horError", label: "水平误差(m)" },
  { key: "verActual", label: "垂直实际净距(m)" },
  { key: "verStandard", label: "垂直规范净距(m)" },
  { key: "verError", label: "垂直误差(m)" }
];
const COVER_COLUMNS: readonly CsvColumn[] = [
  { key: "id", label: "ID" },
  { key: "material", label: "材质" },
  { key: "diameterMm", label: "管径(mm)" },
  { key: "startCoverM", label: "起点埋深(m)" },
  { key: "endCoverM", label: "终点埋深(m)" },
  { key: "coverDepthM", label: "实际覆土深(m)" },
  { key: "standardM", label: "规范覆土深(m)" },
  { key: "deficitM", label: "误差(m)" }
];
const CSV_NAMES = { pairs: "区域综合-净距", covers: "区域综合-覆土" } as const;
const region = computed(() => props.readout?.region ?? null);
const tab = ref<"pairs" | "covers">("pairs");
const pageNo = ref(1);
watch([region, tab], () => {
  pageNo.value = 1;
});
function fixed2(value: number): string {
  return value.toFixed(2);
}
function errorText(deficitM: number | null): string {
  if (deficitM === null) return "—";
  return deficitM > 0 ? fixed2(deficitM) : "无误差";
}
const pairRows = computed<CsvRow[]>(() =>
  (region.value?.pairs ?? []).map(row => ({
    idA: row.idA,
    idB: row.idB,
    horActual: `${fixed2(row.horizontalM)}${row.horizontalOverlapping ? "（交叠）" : ""}`,
    horStandard: fixed2(CLEARANCE_LIMITS.horizontalM),
    horError: errorText(row.horizontalDeficitM),
    verActual:
      row.verticalM === null
        ? "缺采"
        : `${fixed2(row.verticalM)}${row.verticalOverlapping ? "（重叠）" : ""}`,
    verStandard: fixed2(CLEARANCE_LIMITS.verticalM),
    verError: errorText(row.verticalDeficitM)
  }))
);
const coverRows = computed<CsvRow[]>(() =>
  (region.value?.covers ?? []).map(row => ({
    id: row.id,
    material: row.material ?? "—",
    diameterMm: row.diameterMm,
    startCoverM: fixed2(row.startCoverM),
    endCoverM: fixed2(row.endCoverM),
    coverDepthM: fixed2(row.coverDepthM),
    standardM: fixed2(CLEARANCE_LIMITS.depthM),
    deficitM: fixed2(row.deficitM)
  }))
);
const columns = computed<readonly CsvColumn[]>(() =>
  tab.value === "pairs" ? PAIR_COLUMNS : COVER_COLUMNS
);
const rows = computed<CsvRow[]>(() =>
  tab.value === "pairs" ? pairRows.value : coverRows.value
);
const visibleRows = computed<CsvRow[]>(() =>
  rows.value.slice((pageNo.value - 1) * PAGE_SIZE, pageNo.value * PAGE_SIZE)
);
function exportCsv(): void {
  if (!rows.value.length) return;
  const csv = buildCsv(columns.value, rows.value);
  saveBlob(csvBlob(csv), csvFileName(CSV_NAMES[tab.value]));
}
</script>

<template>
  <section
    v-if="props.readout"
    class="region-panel"
    data-analysis="region-panel"
    :data-step="props.readout.step"
  >
    <p class="region-panel__title">{{ props.readout.title }}</p>
    <p class="region-panel__hint" data-analysis="hint">
      {{ props.readout.hint }}
    </p>
    <p v-if="props.readout.error" class="region-panel__error" role="alert">
      {{ props.readout.error }}
    </p>

    <div class="region-panel__controls" data-analysis="region-controls">
      <el-button
        size="small"
        type="primary"
        data-analysis="region-draw-rect"
        @click="emit('region-draw', 'rect')"
      >
        拉框
      </el-button>
      <el-button
        size="small"
        data-analysis="region-draw-polygon"
        @click="emit('region-draw', 'polygon')"
      >
        手绘多边形
      </el-button>
    </div>

    <dl v-if="props.readout.lines.length" class="region-panel__stats">
      <div v-for="item in props.readout.lines" :key="item.label" class="row">
        <dt>{{ item.label }}</dt>
        <dd :class="`is-${item.level}`">{{ item.value }}</dd>
      </div>
    </dl>

    <template v-if="region">
      <div class="region-panel__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'pairs' }"
          :aria-selected="tab === 'pairs'"
          data-region-tab="pairs"
          @click="tab = 'pairs'"
        >
          净距违规
          <em data-region="pair-count">{{ region.stats.pairRows }} 对</em>
        </button>
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'covers' }"
          :aria-selected="tab === 'covers'"
          data-region-tab="covers"
          @click="tab = 'covers'"
        >
          覆土不达标
          <em data-region="cover-count">{{ region.stats.coverRows }} 段</em>
        </button>
      </div>

      <div class="region-panel__head">
        <span class="region-panel__count" data-region="count">
          {{ rows.length }} 行
        </span>
        <el-button
          size="small"
          class="region-panel__export"
          data-region="export"
          :disabled="!rows.length"
          @click="exportCsv"
        >
          导出 CSV
        </el-button>
      </div>

      <p v-if="!rows.length" class="region-panel__note" data-region="empty">
        {{
          tab === "pairs"
            ? "范围内没有净距违规的管对：水平净距都 ≥1 m，且垂直净距 ≥0.15 m（或水平已超出 10 m 判定窗口）。"
            : "范围内没有覆土不达标管段：可核算的管段覆土都 ≥0.7 m。"
        }}
      </p>
      <div v-else class="region-panel__table-wrap" data-region="table">
        <table v-if="tab === 'pairs'" class="result-table">
          <thead>
            <tr>
              <th rowspan="2">管线A</th>
              <th rowspan="2">管线B</th>
              <th colspan="3">水平净距状态（米）</th>
              <th colspan="3">垂直净距状态（米）</th>
            </tr>
            <tr>
              <th>实际净距</th>
              <th>规范净距</th>
              <th>误差</th>
              <th>实际净距</th>
              <th>规范净距</th>
              <th>误差</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in visibleRows" :key="index">
              <td v-for="col in PAIR_COLUMNS" :key="col.key">
                {{ row[col.key] }}
              </td>
            </tr>
          </tbody>
        </table>

        <table v-else class="result-table">
          <thead>
            <tr>
              <th rowspan="2">ID</th>
              <th rowspan="2">材质</th>
              <th rowspan="2">管径</th>
              <th rowspan="2">起点埋深</th>
              <th rowspan="2">终点埋深</th>
              <th colspan="3">覆土深度状态（米）</th>
            </tr>
            <tr>
              <th>实际覆土深</th>
              <th>规范覆土深</th>
              <th>误差</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in visibleRows" :key="index">
              <td v-for="col in COVER_COLUMNS" :key="col.key">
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
      <p v-if="rows.length" class="region-panel__note" data-region="page-note">
        每页 {{ PAGE_SIZE }} 行（老 config recordByDist），共 {{ rows.length }}
        行；导出 CSV 含全部。
      </p>

      <p v-if="props.readout.disclaimer" class="region-panel__disclaimer">
        {{ props.readout.disclaimer }}
      </p>

      <el-button
        size="small"
        class="region-panel__reset"
        data-region="reset"
        @click="emit('reset')"
      >
        重新选择
      </el-button>
    </template>
  </section>
</template>

<style scoped lang="scss">
.region-panel {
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
      width: 104px;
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

    thead tr:nth-child(2) th {
      top: 21px;
    }

    td {
      color: var(--ink);
    }
  }
}
</style>
