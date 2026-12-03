<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import QueryDrawerShell from "./QueryDrawerShell.vue";
import {
  DIMENSION_LABELS,
  barWidth,
  bucketDetail,
  bucketValue,
  bucketsOf,
  emptyNote,
  isComprehensive,
  totalsCards,
  type StatsDimension,
  type StatsFilters,
  type StatsMode,
  type StatsQueryState,
  type StatsScopeKind,
  type StatsScopeRequest
} from "@/modules/query/stats/statsQuery";
import {
  SCOPE_SHAPES,
  scopeHint,
  scopeInfoOf,
  type ScopeDraw,
  type ScopeShape
} from "@/modules/query/shared/scopeDraw";
const props = defineProps<{
  open: boolean;
  mode: StatsMode;
  state: StatsQueryState;
  viewBox?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null;
  scopeRings?: number[][][] | null;
  scopeDrawing?: boolean;
  scopeDraw?: ScopeDraw | null;
  notice?: string;
}>();
const emit = defineEmits<{
  (e: "update:open", next: boolean): void;
  (e: "search", scope: StatsScopeRequest): void;
  (e: "clear"): void;
  (e: "zoom", scope: StatsScopeRequest): void;
  (e: "draw", shape: ScopeShape): void;
  (e: "clear-scope"): void;
}>();
const draft = ref<StatsFilters>({ ...props.state.filters });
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
const comprehensive = computed(() => isComprehensive(props.mode));
const result = computed(() => props.state.result);
const dimensionOptions = computed<
  Array<{
    key: StatsDimension;
    label: string;
  }>
>(() => {
  const all = (
    Object.entries(DIMENSION_LABELS) as Array<[StatsDimension, string]>
  ).map(([key, label]) => ({ key, label }));
  if (props.mode === "regionLength") {
    return all.filter(item => item.key !== "status");
  }
  return all;
});
watch(
  () => props.mode,
  mode => {
    if (mode === "regionLength" && draft.value.dimension === "status") {
      draft.value.dimension = "material";
    }
  },
  { immediate: true }
);
const metaText = computed(
  () => `按 ${dimensionOptions.value.map(item => item.label).join(" / ")} 聚合`
);
const hintText = computed(
  () =>
    `选好范围后点「统计」。结果按 ${dimensionOptions.value
      .map(item => item.label)
      .join(" / ")} 聚合；可再点「框到地图」把统计范围画到图上。`
);
const cards = computed(() => totalsCards(result.value?.totals));
const note = computed(() => emptyNote(result.value));
const scopeNote = computed(() => result.value?.scopeNote ?? "");
const hitCount = computed<number | null>(() => {
  const totals = result.value?.totals;
  if (!props.state.searched || !totals) return null;
  return totals.lineCount + totals.pointCount;
});
const hitSummary = computed(() => {
  const totals = result.value?.totals;
  if (!totals) return "";
  const km = (totals.totalLength / 1000).toFixed(1);
  return `${totals.lineCount} 段 / ${totals.pointCount} 点 · 总长 ${km} km`;
});
const scopeOptions = computed(() => {
  const list: Array<{
    value: StatsScopeKind;
    label: string;
  }> = [
    { value: "all", label: "全网" },
    { value: "view", label: "当前视野" },
    { value: "draw", label: "地图框选" }
  ];
  return list;
});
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
  if (props.scopeRings) emit("clear-scope");
}
function buildScope(): StatsScopeRequest | null {
  const picked = {
    scope: draft.value.scope,
    dimension: draft.value.dimension
  };
  if (draft.value.scope === "view") {
    const box = props.viewBox;
    if (
      !box ||
      ![box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite)
    ) {
      ElMessage.warning("地图还没就绪，拿不到当前视野；换成全网或地图框选试试");
      return null;
    }
    return { ...picked, bbox: box };
  }
  if (draft.value.scope === "draw") {
    const rings = props.scopeRings;
    if (!rings?.length) {
      ElMessage.warning("还没画范围：先点「在地图上绘制」圈一块");
      return null;
    }
    return { ...picked, rings };
  }
  return picked;
}
function submit(): void {
  const scope = buildScope();
  if (!scope) return;
  emit("search", scope);
}
function zoomScope(): void {
  const scope = buildScope();
  if (!scope) return;
  emit("zoom", scope);
}
function reset(): void {
  emit("clear");
}
function dimensionBuckets(dimension: StatsDimension) {
  const list = bucketsOf(result.value, dimension);
  const max = list.reduce((m, item) => Math.max(m, bucketValue(item)), 0);
  return list.map(item => ({
    key: item.key,
    detail: bucketDetail(item),
    width: barWidth(bucketValue(item), max)
  }));
}
const mainRows = computed(() => dimensionBuckets(draft.value.dimension));
const materialRows = computed(() => dimensionBuckets("material"));
const diameterRows = computed(() => dimensionBuckets("diameter"));
const statusRows = computed(() => dimensionBuckets("status"));
const addressRows = computed(() => dimensionBuckets("address"));
const pointTypeRows = computed(() =>
  (result.value?.byPointType ?? []).map(item => ({
    key: item.key,
    detail: `${item.count ?? 0} 个 · ${(item.share * 100).toFixed(1)}%`,
    width: barWidth(
      item.count ?? 0,
      (result.value?.byPointType ?? []).reduce(
        (max, row) => Math.max(max, row.count ?? 0),
        0
      )
    )
  }))
);
const pointFeatureRows = computed(() =>
  (result.value?.byPointFeature ?? []).map(item => ({
    key: item.key,
    detail: `${item.count ?? 0} 个 · ${(item.share * 100).toFixed(1)}%`,
    width: barWidth(
      item.count ?? 0,
      (result.value?.byPointFeature ?? []).reduce(
        (max, row) => Math.max(max, row.count ?? 0),
        0
      )
    )
  }))
);
const title = computed(() =>
  props.mode === "regionLength"
    ? "区域内管线长度统计"
    : props.mode === "regionComprehensive"
      ? "区域内管线综合统计"
      : props.mode === "comprehensive"
        ? "管线综合统计"
        : "管线长度统计"
);
const code = computed(() =>
  props.mode === "regionLength"
    ? "4.1.3.6"
    : props.mode === "regionComprehensive"
      ? "4.1.3.7"
      : props.mode === "comprehensive"
        ? "4.1.3.4"
        : "4.1.3.3"
);
</script>

<template>
  <QueryDrawerShell
    :open="open"
    :code="code"
    :title="title"
    :meta="metaText"
    variant="stats-drawer"
    :width="580"
    :result-count="hitCount"
    :result-summary="hitSummary"
    result-unit="条"
    result-idle="选好范围后点「统计」，结果会自动展开"
    result-empty="这个范围内没有要素，换成全网或放大视野再试"
    @update:open="next => emit('update:open', next)"
  >
    <template #form>
      <form class="stats-form" @submit.prevent="submit">
        <div class="stats-form__row">
          <label>统计范围</label>
          <el-radio-group v-model="draft.scope" size="small">
            <el-radio-button
              v-for="item in scopeOptions"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio-button>
          </el-radio-group>
        </div>

        <template v-if="draft.scope === 'draw'">
          <div class="stats-form__row">
            <label>框选形态</label>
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
          <div class="stats-form__row stats-form__row--scope">
            <label />
            <el-button size="small" type="primary" plain @click="pickShape">
              {{
                scopeDrawing
                  ? "重新开始"
                  : scopeRings
                    ? "重新绘制"
                    : "在地图上绘制"
              }}
            </el-button>
            <el-button
              size="small"
              :disabled="!scopeRings || scopeDrawing"
              @click="emit('clear-scope')"
            >
              清除范围
            </el-button>
            <span
              class="stats-form__scope"
              :class="{ 'is-live': scopeDrawing }"
            >
              {{ scopeStateText }}
            </span>
          </div>
        </template>

        <div v-if="!comprehensive" class="stats-form__row">
          <label>主维度</label>
          <el-radio-group v-model="draft.dimension" size="small">
            <el-radio-button
              v-for="item in dimensionOptions"
              :key="item.key"
              :value="item.key"
            >
              {{ item.label }}
            </el-radio-button>
          </el-radio-group>
        </div>

        <p class="stats-form__tip">
          区域统计按<strong>要素代表点</strong>归属：管段取中点，跨边界不按长度切分。
        </p>

        <div class="stats-form__actions">
          <el-button
            size="small"
            type="primary"
            :loading="state.loading"
            @click="submit"
          >
            统计
          </el-button>
          <el-button
            size="small"
            :disabled="!state.searched"
            @click="zoomScope"
          >
            框到地图
          </el-button>
          <el-button size="small" @click="reset">清空结果</el-button>
          <span class="stats-form__spacer" />
          <span v-if="state.loading" class="stats-form__status">正在统计…</span>
        </div>
      </form>
    </template>

    <div v-if="notice" class="stats-panel__notice">
      <b>数据口径</b>
      <p>{{ notice }}</p>
    </div>

    <div v-if="!state.searched" class="stats-panel__hint">
      {{ hintText }}
    </div>

    <L3State v-else :view="state.view" min-height="160px" @retry="submit">
      <p v-if="scopeNote" class="stats-panel__scope">{{ scopeNote }}</p>

      <div class="stats-panel__cards">
        <div v-for="card in cards" :key="card.label">
          <span>{{ card.label }}</span>
          <b>{{ card.value }}</b>
          <em>{{ card.hint }}</em>
        </div>
      </div>

      <p v-if="note" class="stats-panel__empty">{{ note }}</p>

      <template v-if="!note">
        <section v-if="!comprehensive" class="stats-panel__block">
          <h4>{{ DIMENSION_LABELS[draft.dimension] }}分布</h4>
          <ul class="stats-bar">
            <li v-for="row in mainRows" :key="row.key">
              <span class="stats-bar__key">{{ row.key }}</span>
              <span class="stats-bar__track">
                <i :style="{ width: `${row.width}%` }" />
              </span>
              <span class="stats-bar__detail">{{ row.detail }}</span>
            </li>
          </ul>
          <p
            v-if="draft.dimension === 'address' && result?.byAddressOmitted"
            class="stats-panel__foot-note"
          >
            另有 {{ result.byAddressOmitted }} 个地址未展示（按长度取前 15）。
          </p>
        </section>

        <template v-else>
          <section class="stats-panel__block">
            <h4>材质</h4>
            <ul class="stats-bar">
              <li v-for="row in materialRows" :key="row.key">
                <span class="stats-bar__key">{{ row.key }}</span>
                <span class="stats-bar__track"
                  ><i :style="{ width: `${row.width}%` }"
                /></span>
                <span class="stats-bar__detail">{{ row.detail }}</span>
              </li>
            </ul>
          </section>
          <section class="stats-panel__block">
            <h4>管径（mm）</h4>
            <ul class="stats-bar">
              <li v-for="row in diameterRows" :key="row.key">
                <span class="stats-bar__key">DN{{ row.key }}</span>
                <span class="stats-bar__track"
                  ><i :style="{ width: `${row.width}%` }"
                /></span>
                <span class="stats-bar__detail">{{ row.detail }}</span>
              </li>
            </ul>
          </section>
          <section class="stats-panel__block">
            <h4>状态</h4>
            <ul class="stats-bar">
              <li v-for="row in statusRows" :key="row.key">
                <span class="stats-bar__key">{{ row.key }}</span>
                <span class="stats-bar__track"
                  ><i :style="{ width: `${row.width}%` }"
                /></span>
                <span class="stats-bar__detail">{{ row.detail }}</span>
              </li>
            </ul>
          </section>
          <section class="stats-panel__block">
            <h4>管点类型</h4>
            <ul class="stats-bar">
              <li v-for="row in pointTypeRows" :key="row.key">
                <span class="stats-bar__key">{{ row.key }}</span>
                <span class="stats-bar__track"
                  ><i :style="{ width: `${row.width}%` }"
                /></span>
                <span class="stats-bar__detail">{{ row.detail }}</span>
              </li>
            </ul>
          </section>
          <section class="stats-panel__block">
            <h4>地址（ROAD 列全空，按 ADDRESS 归组）</h4>
            <ul class="stats-bar">
              <li v-for="row in addressRows" :key="row.key">
                <span class="stats-bar__key">{{ row.key }}</span>
                <span class="stats-bar__track"
                  ><i :style="{ width: `${row.width}%` }"
                /></span>
                <span class="stats-bar__detail">{{ row.detail }}</span>
              </li>
            </ul>
            <p v-if="result?.byAddressOmitted" class="stats-panel__foot-note">
              另有 {{ result.byAddressOmitted }} 个地址未展示（按长度取前 15）。
            </p>
          </section>
          <section class="stats-panel__block">
            <h4>节点类型（细分）</h4>
            <ul class="stats-bar">
              <li v-for="row in pointFeatureRows" :key="row.key">
                <span class="stats-bar__key">{{ row.key }}</span>
                <span class="stats-bar__track"
                  ><i :style="{ width: `${row.width}%` }"
                /></span>
                <span class="stats-bar__detail">{{ row.detail }}</span>
              </li>
            </ul>
          </section>
        </template>
      </template>
    </L3State>
  </QueryDrawerShell>
</template>

<style scoped lang="scss">
.stats-form {
  &__row {
    display: flex;
    gap: 8px;
    align-items: center;

    & + & {
      margin-top: 8px;
    }

    > label {
      flex: none;
      width: 60px;
      font-size: var(--fs-label);
      color: var(--muted);
    }
  }

  &__row--scope {
    flex-wrap: wrap;
  }

  &__scope {
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--muted);

    &.is-live {
      color: #2ec9a8;
    }
  }

  &__tip {
    margin: 8px 0 0 68px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);

    code {
      padding: 0 3px;
      font-size: var(--fs-code);
      background: rgb(38 54 92 / 60%);
      border-radius: 3px;
    }
  }

  &__actions {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 10px;
    padding-left: 68px;
  }

  &__spacer {
    flex: 1;
  }

  &__status {
    font-size: var(--fs-meta);
    color: var(--accent);
  }
}

.stats-panel {
  &__notice {
    padding: 7px 9px;
    margin-bottom: 8px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);
    background: rgb(77 127 255 / 10%);
    border-left: 2px solid rgb(77 127 255 / 60%);
    border-radius: 0 6px 6px 0;

    b {
      display: block;
      margin-bottom: 2px;
      color: var(--ink);
    }

    p {
      margin: 0;
    }
  }

  &__hint {
    padding: 14px 12px;
    font-size: var(--fs-label);
    line-height: 1.7;
    color: var(--muted);
    background: rgb(38 54 92 / 30%);
    border: 1px dashed var(--line);
    border-radius: 8px;
  }

  &__scope {
    margin: 0 0 8px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 10px;

    > div {
      display: flex;
      flex-direction: column;
      gap: 1px;
      padding: 6px 8px;
      background: rgb(38 54 92 / 45%);
      border: 1px solid var(--line);
      border-radius: 7px;
    }

    span {
      font-size: var(--fs-code);
      color: var(--muted);
    }

    b {
      font-size: var(--fs-num);
      font-variant-numeric: tabular-nums;
    }

    em {
      font-size: var(--fs-code);
      font-style: normal;
      color: var(--muted);
    }
  }

  &__empty {
    padding: 10px;
    margin: 0;
    font-size: var(--fs-label);
    color: var(--muted);
  }

  &__block {
    & + & {
      padding-top: 10px;
      margin-top: 10px;
      border-top: 1px dashed var(--line);
    }

    h4 {
      margin: 0 0 6px;
      font-size: var(--fs-label);
      font-weight: 600;
      color: var(--ink);
    }
  }

  &__foot-note {
    margin: 5px 0 0;
    font-size: var(--fs-code);
    color: var(--muted);
  }
}

.stats-bar {
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr) 132px;
    gap: 8px;
    align-items: center;
    padding: 2px 0;
  }

  &__key {
    overflow: hidden;
    font-size: var(--fs-text);
    color: var(--ink);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__track {
    height: 8px;
    overflow: hidden;
    background: rgb(38 54 92 / 60%);
    border-radius: 4px;

    i {
      display: block;
      height: 100%;
      background: linear-gradient(90deg, #4d7fff, #7aa2ff);
      border-radius: 4px;
    }
  }

  &__detail {
    font-size: var(--fs-code);
    color: var(--muted);
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
}
</style>
