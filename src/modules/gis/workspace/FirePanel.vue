<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { CLEARANCE_LIMITS } from "@/shared/gis/analysis/measure";
import type { Position } from "@/shared/gis/analysis/measure";
import {
  MAX_BUFFER_RADIUS_M,
  MIN_BUFFER_RADIUS_M
} from "@/shared/gis/analysis/spi";
import {
  buildCsv,
  csvBlob,
  csvFileName,
  type CsvColumn,
  type CsvRow
} from "@/shared/gis/export/csv";
import { saveBlob } from "@/api/adapters/binary";
import type { AnalysisReadout, AnalysisValveLine } from "./analysisSession";
const props = defineProps<{
  readout: AnalysisReadout | null;
}>();
const emit = defineEmits<{
  (e: "fire-radius", radiusM: number): void;
  (e: "fire-edge", edgeId: string | null): void;
  (e: "fire-center", center: Position): void;
  (e: "reset"): void;
}>();
const PAGE_SIZE = CLEARANCE_LIMITS.recordByDist;
const HYDRANT_COLUMNS: readonly CsvColumn[] = [
  { key: "id", label: "ID" },
  { key: "scode", label: "设施类别" },
  { key: "expNo", label: "点号" },
  { key: "distanceM", label: "距火灾点(m)" }
];
const AFFECTED_COLUMNS: readonly CsvColumn[] = [
  { key: "id", label: "管段OBJECTID" },
  { key: "road", label: "道路" },
  { key: "material", label: "材质" },
  { key: "diameterMm", label: "管径(mm)" },
  { key: "lengthM", label: "长度(m)" },
  { key: "distanceM", label: "距火灾点(m)" },
  { key: "mark", label: "标记" }
];
const CSV_NAMES = {
  hydrants: "火灾分析-消防栓",
  affected: "火灾分析-受影响管段"
} as const;
const fire = computed(() => props.readout?.fire ?? null);
const result = computed(() => fire.value?.result ?? null);
const tab = ref<"hydrants" | "affected">("hydrants");
const pageNo = ref(1);
watch([result, tab], () => {
  pageNo.value = 1;
});
const lngText = ref("");
const latText = ref("");
watch(
  () => result.value?.center,
  center => {
    if (!center) return;
    lngText.value = center[0].toFixed(6);
    latText.value = center[1].toFixed(6);
  },
  { immediate: true }
);
const centerDraft = computed<Position | null>(() => {
  const lng = Number(lngText.value.trim());
  const lat = Number(latText.value.trim());
  if (!lngText.value.trim() || !latText.value.trim()) return null;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
  return [lng, lat];
});
const centerError = computed<string | null>(() => {
  if (centerDraft.value) return null;
  if (!lngText.value.trim() || !latText.value.trim()) return null;
  return "经纬度要填 -180~180 / -90~90 之间的数字（WGS84，不是投影坐标）。";
});
function onRadius(value: number | undefined): void {
  if (typeof value !== "number" || !Number.isFinite(value)) return;
  if (value === fire.value?.radiusM) return;
  emit("fire-radius", value);
}
function onEdge(value: unknown): void {
  if (typeof value === "string" && value.length > 0) emit("fire-edge", value);
}
function applyCenter(): void {
  const center = centerDraft.value;
  if (center) emit("fire-center", center);
}
function fixed2(value: number): string {
  return value.toFixed(2);
}
const hydrantRows = computed<CsvRow[]>(() =>
  (result.value?.hydrants ?? []).map(row => ({
    id: row.id,
    scode: row.scode ?? "—",
    expNo: row.expNo ?? "—",
    distanceM: fixed2(row.distanceM)
  }))
);
const affectedRows = computed<CsvRow[]>(() =>
  (result.value?.affectedPipes ?? []).map(row => ({
    id: row.id,
    road: row.road ?? "—",
    material: row.material ?? "—",
    diameterMm: row.diameterMm ?? "—",
    lengthM: row.lengthM === null ? "缺采" : fixed2(row.lengthM),
    distanceM: row.distanceM === null ? "—" : fixed2(row.distanceM),
    mark: row.isBurstEdge ? "爆管段" : row.inRadius ? "半径内" : "半径外"
  }))
);
const columns = computed<readonly CsvColumn[]>(() =>
  tab.value === "hydrants" ? HYDRANT_COLUMNS : AFFECTED_COLUMNS
);
const rows = computed<CsvRow[]>(() =>
  tab.value === "hydrants" ? hydrantRows.value : affectedRows.value
);
const visibleRows = computed<CsvRow[]>(() =>
  rows.value.slice((pageNo.value - 1) * PAGE_SIZE, pageNo.value * PAGE_SIZE)
);
const edgeOptions = computed(() =>
  (result.value?.pipes ?? []).map(pipe => ({
    value: pipe.id,
    label: `${pipe.id} · ${pipe.road ?? "无路名"} · ${fixed2(pipe.distanceM)} m`
  }))
);
const affectedEmptyText = computed(() => {
  const current = result.value;
  if (!current) return "";
  if (!current.burst) {
    return (
      current.burstReason ??
      "半径内没有管段，算不出影响域：放大半径或换个火灾点。"
    );
  }
  return "影响域里没有可列的管段。";
});
function valveTag(line: AnalysisValveLine): string {
  return line.alreadyClosed ? "已关闭" : "待关闭";
}
function exportCsv(): void {
  if (!rows.value.length) return;
  const csv = buildCsv(columns.value, rows.value);
  saveBlob(csvBlob(csv), csvFileName(CSV_NAMES[tab.value]));
}
</script>

<template>
  <section
    v-if="props.readout"
    class="fire-panel"
    data-analysis="fire-panel"
    :data-step="props.readout.step"
  >
    <p class="fire-panel__title">{{ props.readout.title }}</p>
    <p class="fire-panel__hint" data-analysis="hint">
      {{ props.readout.hint }}
    </p>
    <p v-if="props.readout.error" class="fire-panel__error" role="alert">
      {{ props.readout.error }}
    </p>

    <div class="fire-panel__controls" data-analysis="fire-controls">
      <div class="field">
        <label>半径(m)</label>
        <el-input-number
          :model-value="fire?.radiusM ?? 100"
          size="small"
          :min="MIN_BUFFER_RADIUS_M"
          :max="MAX_BUFFER_RADIUS_M"
          :step="10"
          controls-position="right"
          data-fire="radius"
          @change="onRadius"
        />
      </div>
      <div class="field">
        <label>经度</label>
        <el-input
          v-model="lngText"
          size="small"
          placeholder="116.xxxxxx"
          data-fire="center-lng"
        />
      </div>
      <div class="field">
        <label>纬度</label>
        <el-input
          v-model="latText"
          size="small"
          placeholder="39.xxxxxx"
          data-fire="center-lat"
        />
      </div>
      <el-button
        size="small"
        type="primary"
        :disabled="!centerDraft"
        data-fire="apply-center"
        @click="applyCenter"
      >
        按坐标分析
      </el-button>
      <p v-if="centerError" class="fire-panel__error" data-fire="center-error">
        {{ centerError }}
      </p>
    </div>

    <dl v-if="props.readout.lines.length" class="fire-panel__stats">
      <div v-for="item in props.readout.lines" :key="item.label" class="row">
        <dt>{{ item.label }}</dt>
        <dd :class="`is-${item.level}`">{{ item.value }}</dd>
      </div>
    </dl>

    <template v-if="result">
      <div v-if="edgeOptions.length" class="fire-panel__edge">
        <div class="field is-wide">
          <label>爆管段</label>
          <el-select
            :model-value="result.edgeId ?? ''"
            size="small"
            filterable
            placeholder="半径内管段"
            popper-class="gis-analysis-popper"
            data-fire="edge"
            @change="onEdge"
          >
            <el-option
              v-for="option in edgeOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </div>
        <el-button
          v-if="result.edgePickedBy === 'user'"
          size="small"
          data-fire="edge-reset"
          @click="emit('fire-edge', null)"
        >
          回到最近管
        </el-button>
        <p class="fire-panel__note" data-fire="edge-note">
          {{
            result.edgePickedBy === "user"
              ? `当前按手选管段 ${result.edgeId} 算影响域。`
              : `当前按半径内最近管段 ${result.edgeId} 算影响域，可换一根重算。`
          }}
        </p>
      </div>

      <div class="fire-panel__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'hydrants' }"
          :aria-selected="tab === 'hydrants'"
          data-fire-tab="hydrants"
          @click="tab = 'hydrants'"
        >
          消防栓
          <em data-fire="hydrant-count">{{ result.hydrants.length }} 个</em>
        </button>
        <button
          type="button"
          role="tab"
          class="tab"
          :class="{ 'is-on': tab === 'affected' }"
          :aria-selected="tab === 'affected'"
          data-fire-tab="affected"
          @click="tab = 'affected'"
        >
          受影响管段
          <em data-fire="affected-count"
            >{{ result.affectedPipes.length }} 段</em
          >
        </button>
      </div>

      <div class="fire-panel__head">
        <span class="fire-panel__count" data-fire="count">
          {{ rows.length }} 行
        </span>
        <el-button
          size="small"
          class="fire-panel__export"
          data-fire="export"
          :disabled="!rows.length"
          @click="exportCsv"
        >
          导出 CSV
        </el-button>
      </div>

      <p v-if="!rows.length" class="fire-panel__note" data-fire="empty">
        {{
          tab === "hydrants"
            ? `半径 ${fire?.radiusM ?? 0} m 内没有消防栓（只算 SCODE='消防栓'，水库不计）：放大半径或换个火灾点。`
            : affectedEmptyText
        }}
      </p>
      <div v-else class="fire-panel__table-wrap" data-fire="table">
        <table class="result-table">
          <thead>
            <tr>
              <th v-for="col in columns" :key="col.key">{{ col.label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, index) in visibleRows"
              :key="index"
              :class="{ 'is-burst': row['mark'] === '爆管段' }"
            >
              <td v-for="col in columns" :key="col.key">{{ row[col.key] }}</td>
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
      <p v-if="rows.length" class="fire-panel__note" data-fire="page-note">
        每页 {{ PAGE_SIZE }} 行（老 config recordByDist），共 {{ rows.length }}
        行；导出 CSV 含全部。
      </p>

      <template v-if="result.burst">
        <div class="fire-panel__head">
          <h4>围界阀（关阀依据）</h4>
          <span class="fire-panel__count" data-fire="boundary-count">
            {{ props.readout.valves.length }} 个
          </span>
        </div>
        <p v-if="!props.readout.valves.length" class="fire-panel__note">
          围界搜索没有遇到阀门：该连通块无法用阀门隔离。
        </p>
        <ul v-else class="valves">
          <li v-for="line in props.readout.valves" :key="line.nodeId">
            <span class="valves__name">{{ line.label }}</span>
            <span
              class="valves__tag"
              :class="line.alreadyClosed ? 'is-muted' : 'is-warn'"
            >
              {{ valveTag(line) }}
            </span>
            <span class="valves__state">{{ line.stateText }}</span>
          </li>
        </ul>

        <template v-if="props.readout.ineffectiveValves.length">
          <div class="fire-panel__head">
            <h4>已穿透阀门</h4>
            <span class="fire-panel__count">
              {{ props.readout.ineffectiveValves.length }} 个
            </span>
          </div>
          <ul class="valves">
            <li
              v-for="line in props.readout.ineffectiveValves"
              :key="`bad-${line.nodeId}`"
            >
              <span class="valves__name">{{ line.label }}</span>
              <span class="valves__tag is-bad">
                {{ line.faulty ? "库内故障" : "人工标记失效" }}
              </span>
              <span class="valves__state">{{ line.stateText }}</span>
            </li>
          </ul>
        </template>
      </template>

      <ul
        v-if="props.readout.warnings.length"
        class="warnings"
        data-fire="warnings"
      >
        <li v-for="warning in props.readout.warnings" :key="warning">
          {{ warning }}
        </li>
      </ul>
      <p v-if="props.readout.disclaimer" class="fire-panel__disclaimer">
        {{ props.readout.disclaimer }}
      </p>

      <el-button
        size="small"
        class="fire-panel__reset"
        data-fire="reset"
        @click="emit('reset')"
      >
        重新选择
      </el-button>
    </template>
  </section>
</template>

<style scoped lang="scss">
.fire-panel {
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
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    margin: 0 0 8px;
  }

  &__edge {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 0 0 8px;
    padding-top: 8px;
    border-top: 1px solid var(--line);

    .fire-panel__note {
      flex: 1 1 100%;
      margin: 0;
    }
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

    h4 {
      margin: 0;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
    }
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

  .field {
    display: flex;
    gap: 6px;
    align-items: center;

    > label {
      flex: none;
      width: 48px;
      color: var(--muted);
      font-size: 11px;
    }

    &.is-wide {
      flex: 1 1 100%;

      :deep(.el-select) {
        flex: 1;
        min-width: 0;
      }
    }

    :deep(.el-input-number) {
      width: 130px;
    }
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

    td {
      color: var(--ink);
    }

    tr.is-burst td {
      color: #ffb0a0;
      background: rgb(120 46 30 / 30%);
    }
  }

  .valves {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 4px 0;
      border-bottom: 1px dashed rgb(38 54 92 / 60%);
    }

    &__name {
      color: var(--ink);
    }

    &__tag {
      padding: 1px 5px;
      font-size: 10px;
      border-radius: 5px;

      &.is-warn {
        color: #ffd0c4;
        background: rgb(120 46 30 / 45%);
      }

      &.is-muted {
        color: var(--muted);
        background: rgb(38 54 92 / 45%);
      }

      &.is-bad {
        color: #cdd3e0;
        background: rgb(70 76 92 / 55%);
      }
    }

    &__state {
      color: var(--muted);
      font-size: 11px;
    }
  }

  .warnings {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;

    li {
      margin-top: 4px;
      padding: 3px 6px;
      color: #ffd0c4;
      font-size: 11px;
      line-height: 1.6;
      background: rgb(120 46 30 / 35%);
      border-radius: 6px;
    }
  }
}
</style>
