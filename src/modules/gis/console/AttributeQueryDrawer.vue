<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import QueryDrawerShell from "./QueryDrawerShell.vue";
import type { AttributeQueryParams, RawStatsFacets } from "@/api/gis";
import {
  LIMIT_PRESETS,
  LIMIT_MAX,
  MAX_DIAMETER,
  appliedLabels,
  attributeCsvName,
  attributeRows,
  defaultKindFor,
  diameterRangeError,
  filterRows,
  hasAnyCondition,
  kindCounts,
  kindOptions,
  normalizeAttributeFilters,
  rowsToCsv,
  switchTarget,
  truncated,
  truncationNotes,
  type AttributeFilters,
  type AttributeQueryState,
  type AttributeTarget
} from "@/modules/query/attribute/attributeQuery";
import {
  kindLabel,
  type QueryKindFilter,
  type QueryRow
} from "@/modules/query/shared/rows";
import {
  SCOPE_SHAPES,
  scopeHint,
  scopeInfoOf,
  type ScopeDraw,
  type ScopeShape
} from "@/modules/query/shared/scopeDraw";
const props = defineProps<{
  open: boolean;
  state: AttributeQueryState;
  facets: RawStatsFacets | null;
  facetsError?: string;
  notice?: string;
  scopeRings?: number[][][] | null;
  scopeDrawing?: boolean;
  scopeDraw?: ScopeDraw | null;
}>();
const emit = defineEmits<{
  (e: "update:open", next: boolean): void;
  (e: "search", params: AttributeQueryParams): void;
  (e: "clear"): void;
  (e: "focus", row: QueryRow): void;
  (e: "update:kind", kind: QueryKindFilter): void;
  (e: "draw", shape: ScopeShape): void;
  (e: "clear-scope"): void;
  (e: "retry-facets"): void;
}>();
const draft = ref<AttributeFilters>({ ...props.state.filters });
watch(
  () => props.state.filters,
  next => {
    draft.value = { ...next };
  },
  { deep: true }
);
watch(
  () => props.open,
  next => {
    if (next) draft.value = { ...props.state.filters };
  }
);
const rows = computed(() => attributeRows(props.state.result));
const counts = computed(() => kindCounts(rows.value));
const filters = computed(() => kindOptions(draft.value.target, counts.value));
const effectiveKind = computed<QueryKindFilter>(() => {
  const available = filters.value.map(item => item.key);
  if (!available.length) return "line";
  return available.includes(props.state.kind)
    ? props.state.kind
    : defaultKindFor(draft.value.target);
});
const filtered = computed(() => filterRows(rows.value, effectiveKind.value));
const pageNo = ref(1);
const pageSize = ref(20);
const paged = computed(() =>
  filtered.value.slice(
    (pageNo.value - 1) * pageSize.value,
    pageNo.value * pageSize.value
  )
);
watch(
  () => props.state.result,
  () => {
    pageNo.value = 1;
  }
);
watch(
  () => props.state.kind,
  () => {
    pageNo.value = 1;
  }
);
watch(pageSize, () => {
  pageNo.value = 1;
});
const summary = computed(() => props.state.result?.summary ?? null);
const conditions = computed(() => appliedLabels(props.state.result?.applied));
const isTruncated = computed(() => truncated(props.state.result));
const truncationList = computed(() => truncationNotes(props.state.result));
const hitCount = computed<number | null>(() => {
  const s = props.state.result?.summary;
  if (!props.state.searched || !s) return null;
  return s.lineCount + s.pointCount;
});
const hitSummary = computed(() => {
  const s = props.state.result?.summary;
  if (!s) return "";
  const km = (s.totalLength / 1000).toFixed(2);
  return `${s.lineCount} 段 / ${s.pointCount} 点 · 总长 ${km} km`;
});
const isLine = computed(() => draft.value.target === "line");
const isPoint = computed(() => draft.value.target === "point");
const facetLoading = computed(() => !props.facets);
const facetName = computed(() =>
  isLine.value ? "材质" : "管点类型 / 节点类型 / 状态"
);
const metaText = computed(() =>
  isLine.value ? "材质 · 管径区间" : "管点类型 · 节点类型 · 状态"
);
const targetHint = computed(() =>
  isLine.value ? "按材质 / 管径筛选管段" : "按类型 / 节点类型 / 状态筛选管点"
);
const drawButtonText = computed(() => {
  if (props.scopeDrawing) return "重新开始";
  return props.scopeRings ? "重新绘制" : "在地图上绘制";
});
function numberText(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString("zh-CN") : "—";
}
function lengthText(meters: number): string {
  if (!Number.isFinite(meters)) return "—";
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${meters.toFixed(0)} m`;
}
const diameterError = computed(() =>
  isLine.value
    ? diameterRangeError(draft.value.minDiameter, draft.value.maxDiameter)
    : ""
);
const readyToSearch = computed(() =>
  hasAnyCondition(draft.value, props.scopeRings ?? null)
);
function onTargetChange(next: string | number | boolean | undefined): void {
  draft.value = switchTarget(draft.value, next as AttributeTarget);
  pageNo.value = 1;
}
const shape = ref<ScopeShape>("rect");
const scopeInfo = computed(() => scopeInfoOf(props.scopeRings ?? null));
const scopeStateText = computed(() => {
  if (props.scopeDrawing) return scopeHint(props.scopeDraw ?? null);
  const info = scopeInfo.value;
  if (info) return `已画 ${info.areaText} · ${info.vertices} 个顶点`;
  return SCOPE_SHAPES.find(item => item.key === shape.value)?.hint ?? "";
});
function pickShape(): void {
  if (props.scopeDrawing) return;
  emit("draw", shape.value);
}
function onShapeChange(next: string | number | boolean | undefined): void {
  shape.value = next as ScopeShape;
  if (props.scopeRings?.length) emit("clear-scope");
}
function submit(): void {
  const checked = normalizeAttributeFilters(
    draft.value,
    props.scopeRings ?? null
  );
  if (!checked.ok) {
    ElMessage.warning(checked.error);
    return;
  }
  emit("search", checked.value);
}
function reset(): void {
  emit("clear");
}
function focusRow(row: QueryRow): void {
  emit("focus", row);
}
function clearFilter(
  key: "material" | "pointType" | "feature" | "onoff"
): void {
  draft.value[key] = "";
}
function exportCsv(): void {
  if (!filtered.value.length) {
    ElMessage.warning("当前没有可导出的行");
    return;
  }
  const blob = new Blob([`\uFEFF${rowsToCsv(filtered.value)}`], {
    type: "text/csv;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = attributeCsvName(draft.value.target);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  ElMessage.success(`已导出 ${filtered.value.length} 行`);
}
</script>

<template>
  <QueryDrawerShell
    :open="open"
    title="按要素属性查询"
    :meta="metaText"
    variant="attribute-drawer"
    :result-count="hitCount"
    :result-summary="hitSummary"
    result-unit="条"
    result-idle="选好条件后点「查询」，结果会自动展开"
    result-empty="没有符合条件的要素，放宽条件再试"
    @update:open="next => emit('update:open', next)"
  >
    <template #form>
      <form class="attr-form" @submit.prevent="submit">
        <div class="attr-form__target">
          <el-radio-group
            v-model="draft.target"
            size="small"
            class="attr-form__segmented"
            @change="onTargetChange"
          >
            <el-radio-button value="line">管段</el-radio-button>
            <el-radio-button value="point">管点</el-radio-button>
          </el-radio-group>
          <span class="attr-form__target-hint">{{ targetHint }}</span>
        </div>

        <section class="attr-form__group">
          <p class="attr-form__legend">属性条件</p>

          <div class="attr-form__grid">
            <template v-if="isLine">
              <label class="attr-form__label" for="attr-material">材质</label>
              <el-select
                id="attr-material"
                v-model="draft.material"
                size="small"
                placeholder="不限"
                clearable
                filterable
                :disabled="facetLoading"
                @clear="clearFilter('material')"
              >
                <el-option
                  v-for="item in facets?.materials ?? []"
                  :key="item"
                  :label="item"
                  :value="item"
                />
              </el-select>

              <label class="attr-form__label">管径区间</label>
              <div
                class="attr-form__diameter"
                :class="{ 'is-invalid': diameterError }"
              >
                <el-input-number
                  v-model="draft.minDiameter"
                  size="small"
                  :min="0"
                  :max="MAX_DIAMETER"
                  :step="50"
                  :controls="false"
                  placeholder="不限"
                  aria-label="管径下限"
                />
                <span class="attr-form__tilde">~</span>
                <el-input-number
                  v-model="draft.maxDiameter"
                  size="small"
                  :min="0"
                  :max="MAX_DIAMETER"
                  :step="50"
                  :controls="false"
                  placeholder="不限"
                  aria-label="管径上限"
                />
                <span class="attr-form__unit">mm</span>
              </div>
            </template>

            <template v-else>
              <label class="attr-form__label" for="attr-point-type">
                管点类型
              </label>
              <el-select
                id="attr-point-type"
                v-model="draft.pointType"
                size="small"
                placeholder="不限"
                clearable
                filterable
                :disabled="facetLoading"
                @clear="clearFilter('pointType')"
              >
                <el-option
                  v-for="item in facets?.pointTypes ?? []"
                  :key="item"
                  :label="item"
                  :value="item"
                />
              </el-select>

              <label class="attr-form__label" for="attr-feature">
                节点类型
              </label>
              <el-select
                id="attr-feature"
                v-model="draft.feature"
                size="small"
                placeholder="不限"
                clearable
                filterable
                :disabled="facetLoading"
                @clear="clearFilter('feature')"
              >
                <el-option
                  v-for="item in facets?.features ?? []"
                  :key="item"
                  :label="item"
                  :value="item"
                />
              </el-select>

              <label class="attr-form__label" for="attr-onoff">状态</label>
              <el-select
                id="attr-onoff"
                v-model="draft.onoff"
                size="small"
                placeholder="不限"
                clearable
                :disabled="facetLoading"
                @clear="clearFilter('onoff')"
              >
                <el-option
                  v-for="item in facets?.onoffs ?? []"
                  :key="item"
                  :label="item"
                  :value="item"
                />
              </el-select>
            </template>
          </div>

          <p v-if="diameterError" class="attr-form__inline-err">
            {{ diameterError }}
          </p>
        </section>

        <section class="attr-form__group">
          <p class="attr-form__legend">
            空间范围<em>可选，与属性条件同时生效</em>
          </p>

          <div class="attr-form__grid">
            <label class="attr-form__label">框选形态</label>
            <div class="attr-form__inline">
              <el-radio-group
                v-model="shape"
                size="small"
                :disabled="scopeDrawing"
                @change="onShapeChange"
              >
                <el-radio-button
                  v-for="item in SCOPE_SHAPES"
                  :key="item.key"
                  :value="item.key"
                >
                  {{ item.label }}
                </el-radio-button>
              </el-radio-group>
            </div>

            <label class="attr-form__label">范围</label>
            <div class="attr-form__inline">
              <el-button size="small" type="primary" plain @click="pickShape">
                {{ drawButtonText }}
              </el-button>
              <el-button
                size="small"
                :disabled="!scopeRings || scopeDrawing"
                @click="emit('clear-scope')"
              >
                清除
              </el-button>
              <span
                class="attr-form__scope"
                :class="{ 'is-live': scopeDrawing }"
                :title="scopeStateText"
              >
                {{ scopeStateText }}
              </span>
            </div>
          </div>
        </section>

        <section class="attr-form__group attr-form__group--compact">
          <p class="attr-form__legend">单层上限<em>管段 / 管点各自计数</em></p>
          <div class="attr-form__grid">
            <label class="attr-form__label">上限</label>
            <el-radio-group v-model="draft.limit" size="small">
              <el-radio-button
                v-for="preset in LIMIT_PRESETS"
                :key="preset"
                :value="preset"
              >
                {{ numberText(preset) }}
              </el-radio-button>
            </el-radio-group>
          </div>
        </section>

        <details class="attr-form__more">
          <summary>口径说明</summary>
          <p>
            管点状态为空表示「未知」，不是「关闭」。
            至少填一个条件，否则无法查询。 单层结果最多
            {{ numberText(LIMIT_MAX) }} 条，到顶会在结果里标「可能不完整」。
          </p>
        </details>

        <div v-if="facetsError" class="attr-form__err" role="alert">
          <span>{{ facetsError }}。{{ facetName }}下拉暂时不可用。</span>
          <el-button
            link
            size="small"
            type="primary"
            @click="emit('retry-facets')"
          >
            重新获取
          </el-button>
        </div>

        <div class="attr-form__actions">
          <el-button
            size="small"
            type="primary"
            :loading="state.loading"
            :disabled="!readyToSearch"
            @click="submit"
          >
            查询
          </el-button>
          <el-button size="small" text @click="reset">清空结果</el-button>
          <span class="attr-form__spacer" />
          <span v-if="!readyToSearch" class="attr-form__status is-idle">
            先填一个条件
          </span>
          <span v-else-if="state.loading" class="attr-form__status">
            正在检索…
          </span>
          <span v-else-if="hitCount !== null" class="attr-form__status is-idle">
            图上已高亮 {{ numberText(hitCount) }} 条
          </span>
        </div>
      </form>
    </template>

    <div v-if="!state.searched" class="attr-panel__hint">
      在上方选条件后点「查询」，命中的管段与管点会同时在主图上红色高亮。
    </div>

    <div v-if="state.searched && conditions.length" class="attr-panel__cond">
      <span>条件</span>
      <em v-for="label in conditions" :key="label">{{ label }}</em>
    </div>

    <div v-if="summary" class="attr-panel__cards">
      <div>
        <span>管段</span><b>{{ numberText(summary.lineCount) }}</b>
      </div>
      <div>
        <span>管点</span><b>{{ numberText(summary.pointCount) }}</b>
        <i v-if="summary.valveCount > 0">
          其中阀门 {{ numberText(summary.valveCount) }}
        </i>
      </div>
      <div>
        <span>总长</span><b>{{ lengthText(summary.totalLength) }}</b>
      </div>
    </div>

    <ul v-if="isTruncated" class="attr-panel__truncated">
      <li v-for="note in truncationList" :key="note">
        {{ note }}，收窄条件后再查一次。
      </li>
    </ul>

    <div v-if="!state.searched" class="attr-panel__hint">
      在上方选条件后点「查询」，命中的管段与管点会同时在主图上红色高亮。
    </div>
    <L3State v-else :view="state.view" min-height="140px" @retry="submit">
      <div class="attr-panel__toolbar">
        <el-radio-group
          v-if="filters.length > 1"
          :model-value="effectiveKind"
          size="small"
          @update:model-value="
            next => emit('update:kind', next as QueryKindFilter)
          "
        >
          <el-radio-button
            v-for="item in filters"
            :key="item.key"
            :value="item.key"
          >
            {{ item.label }} {{ numberText(item.count) }}
          </el-radio-button>
        </el-radio-group>
        <span v-else-if="filters.length === 1" class="attr-panel__single">
          {{ filters[0].label }} {{ numberText(filters[0].count) }}
        </span>
        <span class="attr-panel__spacer" />
        <el-button size="small" :disabled="!filtered.length" @click="exportCsv">
          导出 CSV
        </el-button>
      </div>

      <el-table
        class="attr-panel__table"
        :data="paged"
        size="small"
        row-key="key"
        highlight-current-row
        @row-click="focusRow"
      >
        <el-table-column label="类型" width="56">
          <template #default="{ row }">
            <el-tag
              :type="
                row.kind === 'line'
                  ? 'primary'
                  : row.isValve
                    ? 'danger'
                    : 'success'
              "
              size="small"
              effect="dark"
            >
              {{ kindLabel(row) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="objectid" label="OBJECTID" width="88" />
        <el-table-column prop="material" label="材质" min-width="72" />
        <el-table-column prop="diameter" label="管径" width="64" />
        <el-table-column prop="status" label="状态" width="64" />
        <el-table-column label="长度(米)" width="76" align="right">
          <template #default="{ row }">
            <span class="attr-panel__num">
              {{ row.length === null ? "—" : row.length.toFixed(1) }}
            </span>
          </template>
        </el-table-column>
      </el-table>

      <p
        v-if="effectiveKind === 'valve' && filters.length"
        class="attr-panel__subset"
      >
        阀门是管点的子集（{{ numberText(counts.valve) }} /
        {{ numberText(counts.point) }}），两个数不能相加。
      </p>

      <el-pagination
        v-model:current-page="pageNo"
        v-model:page-size="pageSize"
        class="attr-panel__pager"
        background
        small
        layout="total, sizes, prev, pager, next"
        :page-sizes="[20, 50, 100]"
        :total="filtered.length"
      />
    </L3State>

    <details v-if="notice" class="attr-panel__notice">
      <summary>数据口径</summary>
      <p>{{ notice }}</p>
    </details>
  </QueryDrawerShell>
</template>

<style scoped lang="scss">
.attr-form {
  --attr-label: 76px;
  --attr-gap: 6px;

  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 42svh;
  padding-right: 2px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;

  &__target {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--line);
  }

  &__segmented {
    flex: none;
    width: 160px;

    :deep(.el-radio-button) {
      flex: 1;
    }

    :deep(.el-radio-button__inner) {
      width: 100%;
      padding: 0 8px;
      font-size: var(--fs-body);
    }
  }

  &__target-hint {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-meta);
    color: var(--muted);
  }

  &__group {
    & + & {
      padding-top: 2px;
    }
  }

  &__legend {
    display: flex;
    gap: 6px;
    align-items: baseline;
    margin: 0 0 5px;
    font-size: var(--fs-text);
    font-weight: 600;
    color: var(--ink);

    &::before {
      content: "";
      flex: none;
      width: 2px;
      height: 11px;
      background: var(--accent);
      border-radius: 1px;
      transform: translateY(1px);
    }

    em {
      font-style: normal;
      font-weight: 400;
      font-size: var(--fs-code);
      color: var(--muted);
    }
  }

  &__grid {
    display: grid;
    grid-template-columns: var(--attr-label) minmax(0, 1fr);
    gap: var(--attr-gap) 10px;
    align-items: center;
    padding-right: 18px;
  }

  &__grid > :deep(.el-select),
  &__grid > :deep(.el-input) {
    width: 100%;
    max-width: 220px;
  }

  &__label {
    font-size: var(--fs-text);
    line-height: 1.3;
    color: var(--muted);
    text-align: right;
    white-space: nowrap;
  }

  &__inline {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    min-width: 0;
  }

  &__diameter {
    display: flex;
    gap: 5px;
    align-items: center;
    min-width: 0;

    :deep(.el-input-number) {
      width: 86px;
    }

    :deep(.el-input__inner) {
      text-align: left;
    }

    &.is-invalid :deep(.el-input__wrapper) {
      box-shadow: 0 0 0 1px #ff9f87 inset;
    }
  }

  &__tilde,
  &__unit {
    font-size: var(--fs-text);
    color: var(--muted);
    white-space: nowrap;
  }

  &__scope {
    flex: 1;
    min-width: 90px;
    overflow: hidden;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--muted);
    text-overflow: ellipsis;
    white-space: nowrap;

    &.is-live {
      color: #2ec9a8;
    }
  }

  &__more {
    font-size: var(--fs-meta);
    line-height: 1.7;
    color: var(--muted);

    summary {
      width: fit-content;
      color: var(--muted);
      cursor: pointer;
      user-select: none;

      &:hover {
        color: var(--ink);
      }
    }

    p {
      margin: 5px 0 0;
      padding: 7px 9px;
      background: rgb(38 54 92 / 32%);
      border-radius: 6px;
    }

    code {
      padding: 0 3px;
      font-size: var(--fs-code);
      background: rgb(38 54 92 / 60%);
      border-radius: 3px;
    }
  }

  &__err {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: baseline;
    padding: 6px 9px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: #ff9f87;
    background: rgb(255 107 107 / 10%);
    border-radius: 6px;
  }

  &__inline-err {
    margin: 5px 0 0;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: #ff9f87;
  }

  &__actions {
    position: sticky;
    bottom: 0;
    z-index: 1;
    display: flex;
    gap: 8px;
    align-items: center;
    padding-top: 8px;
    padding-bottom: 2px;
    background: var(--panel);
    border-top: 1px solid var(--line);
  }

  &__spacer {
    flex: 1;
  }

  &__status {
    font-size: var(--fs-meta);
    color: var(--accent);

    &.is-idle {
      color: var(--muted);
    }
  }
}

.attr-panel {
  &__notice {
    margin-bottom: 8px;
    font-size: var(--fs-meta);
    line-height: 1.7;
    color: var(--muted);

    summary {
      width: fit-content;
      font-weight: 600;
      color: var(--ink);
      cursor: pointer;
      user-select: none;

      &:hover {
        color: var(--accent);
      }
    }

    p {
      margin: 5px 0 0;
      padding: 7px 9px;
      background: rgb(77 127 255 / 8%);
      border-left: 2px solid rgb(77 127 255 / 55%);
      border-radius: 0 6px 6px 0;
    }
  }

  &__cond {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
    margin-bottom: 8px;
    font-size: var(--fs-meta);
    color: var(--muted);

    > span {
      padding-left: 7px;
      border-left: 2px solid var(--accent);
    }

    em {
      padding: 1px 7px;
      font-style: normal;
      color: var(--ink);
      background: rgb(38 54 92 / 55%);
      border: 1px solid var(--line);
      border-radius: 20px;
    }
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 7px;

    > div {
      display: flex;
      flex-direction: column;
      gap: 0;
      padding: 5px 8px;
      background: rgb(38 54 92 / 38%);
      border: 1px solid var(--line);
      border-radius: 7px;
    }

    span {
      font-size: var(--fs-code);
      line-height: 1.3;
      color: var(--muted);
    }

    b {
      font-size: var(--fs-num);
      font-weight: 600;
      line-height: 1.25;
      font-variant-numeric: tabular-nums;
    }

    i {
      font-size: var(--fs-code);
      font-style: normal;
      line-height: 1.3;
      color: var(--muted);
    }
  }

  &__truncated {
    padding: 6px 9px 6px 22px;
    margin: 0 0 8px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: #ffbb66;
    background: rgb(255 159 67 / 12%);
    border-left: 2px solid #ff9f43;
    border-radius: 0 6px 6px 0;

    li + li {
      margin-top: 2px;
    }
  }

  &__hint {
    padding: 14px 12px;
    font-size: var(--fs-label);
    line-height: 1.7;
    color: var(--muted);
    background: rgb(38 54 92 / 26%);
    border: 1px dashed var(--line);
    border-radius: 8px;
  }

  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-bottom: 8px;
  }

  &__spacer {
    flex: 1;
  }

  &__single {
    font-size: var(--fs-text);
    color: var(--muted);
  }

  &__table {
    --el-table-bg-color: transparent;
    --el-table-tr-bg-color: transparent;
    --el-table-header-bg-color: transparent;
    --el-table-text-color: var(--ink);
    --el-table-header-text-color: var(--muted);
    --el-table-border-color: var(--line);
    --el-table-row-hover-bg-color: rgb(77 127 255 / 14%);
    --el-table-current-row-bg-color: rgb(77 127 255 / 20%);

    background: transparent;

    :deep(.el-table__inner-wrapper::before) {
      display: none;
    }

    :deep(tr) {
      background-color: transparent;
    }

    :deep(th.el-table__cell) {
      font-size: var(--fs-meta);
      font-weight: 600;
      white-space: nowrap;
      background-color: rgb(38 54 92 / 35%);
    }

    :deep(td.el-table__cell) {
      font-size: var(--fs-text);
    }

    :deep(.el-table__row) {
      cursor: pointer;
    }

    :deep(.el-table__empty-text) {
      color: var(--muted);
    }
  }

  &__num {
    font-variant-numeric: tabular-nums;
  }

  &__subset {
    margin: 6px 0 0;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);
  }

  &__pager {
    justify-content: flex-end;
    margin-top: 8px;
  }
}
</style>
