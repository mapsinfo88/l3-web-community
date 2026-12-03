<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import QueryDrawerShell from "./QueryDrawerShell.vue";
import {
  DEVICE_STATUS_NOTE,
  computeDeviceStats,
  type DeviceFilters,
  type DeviceQueryState,
  type DeviceRow,
  type DeviceScope
} from "@/modules/query/device/deviceStats";
import {
  SCOPE_SHAPES,
  scopeHint,
  scopeInfoOf,
  shapeLabel,
  type ScopeDraw,
  type ScopeShape
} from "@/modules/query/shared/scopeDraw";
const props = defineProps<{
  open: boolean;
  mode: "deviceCount" | "regionDeviceCount";
  state: DeviceQueryState;
  rows: DeviceRow[];
  types: string[];
  viewBox?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null;
  scopeRings?: number[][][] | null;
  scopeDrawing?: boolean;
  scopeDraw?: ScopeDraw | null;
}>();
const emit = defineEmits<{
  (e: "update:open", next: boolean): void;
  (e: "search", filters: DeviceFilters): void;
  (e: "clear"): void;
  (e: "focus", row: DeviceRow): void;
  (e: "zoom", filters: DeviceFilters): void;
  (e: "draw", shape: ScopeShape): void;
  (e: "clear-scope"): void;
}>();
const draft = ref<DeviceFilters>({
  ...props.state.filters,
  types: [...props.state.filters.types]
});
const shape = ref<ScopeShape>("rect");
watch(
  () => props.state.filters,
  next => {
    draft.value = { ...next, types: [...next.types] };
  },
  { deep: true }
);
watch(
  () => props.open,
  next => {
    if (next)
      draft.value = {
        ...props.state.filters,
        types: [...props.state.filters.types]
      };
  }
);
const isRegion = computed(() => props.mode === "regionDeviceCount");
const title = computed(() =>
  isRegion.value ? "区域内设备数量统计" : "设备数量统计"
);
const code = computed(() => (isRegion.value ? "4.1.3.8" : "4.1.3.5"));
const scopeOptions: Array<{
  value: DeviceScope;
  label: string;
}> = [
  { value: "all", label: "全网" },
  { value: "view", label: "当前视野" },
  { value: "draw", label: "地图框选" }
];
const result = computed(() => props.state.result);
const maxType = computed(() =>
  (result.value?.byType ?? []).reduce(
    (max, item) => Math.max(max, item.count),
    0
  )
);
const maxCategory = computed(() =>
  (result.value?.byCategory ?? []).reduce(
    (max, item) => Math.max(max, item.count),
    0
  )
);
const typeRows = computed(() =>
  (result.value?.byType ?? []).map(item => ({
    key: item.key,
    detail: `${item.count} 个 · ${(item.share * 100).toFixed(1)}%`,
    width:
      item.count === 0
        ? 0
        : maxType.value > 0
          ? Math.max(2, Math.round((item.count / maxType.value) * 100))
          : 0
  }))
);
const CATEGORY_LIMIT = 8;
const showAllCategories = ref(false);
const categoryAll = computed(() =>
  (result.value?.byCategory ?? []).map(item => ({
    key: item.key,
    detail: `${item.count} 个 · ${(item.share * 100).toFixed(1)}%`,
    width:
      maxCategory.value > 0
        ? Math.max(2, Math.round((item.count / maxCategory.value) * 100))
        : 0
  }))
);
const categoryRows = computed(() =>
  showAllCategories.value
    ? categoryAll.value
    : categoryAll.value.slice(0, CATEGORY_LIMIT)
);
const categoryHidden = computed(() =>
  Math.max(0, categoryAll.value.length - CATEGORY_LIMIT)
);
const categoryRestCount = computed(() =>
  (result.value?.byCategory ?? [])
    .slice(CATEGORY_LIMIT)
    .reduce((sum, item) => sum + item.count, 0)
);
const scopeInfo = computed(() => scopeInfoOf(props.scopeRings ?? null));
const scopeStateText = computed(() => {
  if (props.scopeDrawing) return scopeHint(props.scopeDraw ?? null);
  const info = scopeInfo.value;
  if (info) return `已画 ${info.areaText} · ${info.vertices} 个顶点`;
  return SCOPE_SHAPES.find(item => item.key === shape.value)?.hint ?? "";
});
const allTypesPicked = computed(
  () =>
    props.types.length > 0 && draft.value.types.length === props.types.length
);
function toggleAllTypes(): void {
  draft.value.types = allTypesPicked.value ? [] : [...props.types];
}
function pickShape(): void {
  if (props.scopeDrawing) return;
  emit("draw", shape.value);
}
function onShapeChange(next: string | number | boolean | undefined): void {
  shape.value = next as ScopeShape;
  if (props.scopeRings) emit("clear-scope");
}
function validate(): boolean {
  if (draft.value.scope === "view" && !props.viewBox) {
    ElMessage.warning("地图还没就绪，拿不到当前视野");
    return false;
  }
  if (draft.value.scope === "draw" && !props.scopeRings?.length) {
    ElMessage.warning("还没画范围：先点「在地图上绘制」圈一块");
    return false;
  }
  return true;
}
function payload(): DeviceFilters {
  return {
    scope: draft.value.scope,
    types: [...draft.value.types],
    rings:
      draft.value.scope === "draw" ? (props.scopeRings ?? undefined) : undefined
  };
}
function submit(): void {
  if (!validate()) return;
  emit("search", payload());
}
function zoomScope(): void {
  if (!validate()) return;
  emit("zoom", payload());
}
function focusRow(row: DeviceRow): void {
  emit("focus", row);
}
const preview = computed(() =>
  props.state.searched && result.value
    ? result.value
    : computeDeviceStats(
        props.rows,
        { ...props.state.filters, scope: "all", types: [] },
        { view: props.viewBox ?? null }
      )
);
const hitCount = computed<number | null>(() =>
  props.state.searched && result.value ? result.value.total : null
);
const TABLE_LIMIT = 200;
const previewRows = computed(() =>
  (preview.value?.rows ?? []).slice(0, TABLE_LIMIT)
);
const previewOmitted = computed(() =>
  Math.max(0, (preview.value?.total ?? 0) - previewRows.value.length)
);
const hitSummary = computed(() => {
  const data = result.value;
  if (!data) return "";
  return `${data.byType.length} 类 · ${data.byCategory.length} 个节点类型`;
});
</script>

<template>
  <QueryDrawerShell
    :open="open"
    :code="code"
    :title="title"
    meta="按管点类型统计，范围可在地图上圈"
    variant="device-drawer"
    :result-count="hitCount"
    :result-summary="hitSummary"
    result-unit="个"
    result-idle="选好范围与类型后点「统计」，结果会自动展开"
    result-empty="该范围内没有符合条件的管点"
    @update:open="next => emit('update:open', next)"
  >
    <template #form>
      <form class="dev-form" @submit.prevent="submit">
        <div class="dev-form__row">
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
          <div class="dev-form__row">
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
          <div class="dev-form__row dev-form__row--scope">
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
            <span class="dev-form__scope" :class="{ 'is-live': scopeDrawing }">
              {{ scopeStateText }}
            </span>
          </div>
        </template>

        <div class="dev-form__row">
          <label>设备类型</label>
          <el-select
            v-model="draft.types"
            size="small"
            multiple
            collapse-tags
            collapse-tags-tooltip
            placeholder="全部类型"
            class="dev-form__types"
          >
            <el-option
              v-for="item in types"
              :key="item"
              :label="item"
              :value="item"
            />
          </el-select>
          <el-button size="small" text @click="toggleAllTypes">
            {{ allTypesPicked ? "清空" : "全选" }}
          </el-button>
        </div>

        <p class="dev-form__tip">{{ DEVICE_STATUS_NOTE }}</p>

        <div class="dev-form__actions">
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
          <el-button size="small" @click="emit('clear')">清空结果</el-button>
          <span class="dev-form__spacer" />
          <span class="dev-form__count">图上共 {{ rows.length }} 个管点</span>
        </div>
      </form>
    </template>

    <p class="dev-panel__scope">{{ preview?.scopeNote }}</p>

    <div class="dev-panel__cards">
      <div>
        <span>命中管点</span>
        <b>{{ preview?.total ?? 0 }}</b>
        <em>个</em>
      </div>
      <div>
        <span>设备类型</span>
        <b>{{ preview?.byType.length ?? 0 }}</b>
        <em>类</em>
      </div>
      <div>
        <span>节点类型</span>
        <b>{{ preview?.byCategory.length ?? 0 }}</b>
        <em>种</em>
      </div>
    </div>

    <section v-if="typeRows.length" class="dev-panel__block">
      <h4>按设备类型</h4>
      <ul class="dev-bar">
        <li v-for="row in typeRows" :key="row.key">
          <span class="dev-bar__key">{{ row.key }}</span>
          <span class="dev-bar__track"
            ><i :style="{ width: `${row.width}%` }"
          /></span>
          <span class="dev-bar__detail">{{ row.detail }}</span>
        </li>
      </ul>
    </section>

    <section v-if="categoryRows.length" class="dev-panel__block">
      <h4>
        按节点类型
        <button
          v-if="categoryHidden > 0 || showAllCategories"
          type="button"
          class="dev-panel__more"
          @click="showAllCategories = !showAllCategories"
        >
          {{
            showAllCategories
              ? "只看前 8 项"
              : `展开全部（还有 ${categoryHidden} 种）`
          }}
        </button>
      </h4>
      <ul class="dev-bar">
        <li v-for="row in categoryRows" :key="row.key">
          <span class="dev-bar__key">{{ row.key }}</span>
          <span class="dev-bar__track"
            ><i :style="{ width: `${row.width}%` }"
          /></span>
          <span class="dev-bar__detail">{{ row.detail }}</span>
        </li>
        <li
          v-if="!showAllCategories && categoryHidden > 0"
          class="dev-bar__rest"
        >
          <span class="dev-bar__key">其余 {{ categoryHidden }} 种</span>

          <span />
          <span class="dev-bar__detail">共 {{ categoryRestCount }} 个</span>
        </li>
      </ul>
    </section>

    <section class="dev-panel__block">
      <h4>管点清单（点行定位）</h4>
      <el-table
        class="dev-panel__table"
        :data="previewRows"
        border
        size="small"
        max-height="260"
        row-key="key"
        highlight-current-row
        @row-click="focusRow"
      >
        <el-table-column prop="code" label="编号" width="112">
          <template #default="{ row }">{{ row.code || "—" }}</template>
        </el-table-column>
        <el-table-column prop="type" label="类型" width="88" />
        <el-table-column
          prop="category"
          label="节点类型"
          min-width="104"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.category || "—" }}</template>
        </el-table-column>
        <el-table-column prop="onoff" label="开关" width="72">
          <template #default="{ row }">{{ row.onoff || "未知" }}</template>
        </el-table-column>
      </el-table>
      <p v-if="!(preview?.total ?? 0)" class="dev-panel__empty">
        该范围内没有符合条件的管点。换个范围，或把设备类型放宽到「全部」。
      </p>
      <p v-else-if="previewOmitted > 0" class="dev-panel__empty">
        表格只列前 {{ TABLE_LIMIT }} 条，其余
        {{ previewOmitted }} 条已计入上方统计。
      </p>
    </section>
  </QueryDrawerShell>
</template>

<style scoped lang="scss">
.dev-form {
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

  &__types {
    flex: 1;
    min-width: 0;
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

  &__count {
    font-size: var(--fs-meta);
    color: var(--muted);
  }
}

.dev-panel {
  &__scope {
    margin: 0 0 8px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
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

  &__block {
    & + & {
      padding-top: 10px;
      margin-top: 10px;
      border-top: 1px dashed var(--line);
    }

    h4 {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin: 0 0 6px;
      font-size: var(--fs-label);
      font-weight: 600;
      color: var(--ink);
    }
  }

  &__more {
    padding: 0;
    font-size: var(--fs-meta);
    font-weight: 400;
    color: #2ec9a8;
    background: none;
    border: 0;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  &__empty {
    margin: 8px 0 0;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);
  }
}

.dev-bar {
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr) 118px;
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
      background: linear-gradient(90deg, #2ec9a8, #6ee7c8);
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

  &__rest {
    .dev-bar__key,
    .dev-bar__detail {
      color: var(--muted);
    }
  }
}
</style>
