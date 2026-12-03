<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import {
  bufferText,
  extentLabel,
  extentText,
  filterRows,
  roadKindCounts,
  roadRowKindLabel,
  roadTableRows,
  type RoadKindFilter,
  type RoadQueryState,
  type RoadRow
} from "./roadQuery";
defineOptions({ name: "RoadQueryPanel" });
const props = defineProps<{
  state: RoadQueryState;
  notice?: string;
}>();
const emit = defineEmits<{
  (e: "search", keyword: string): void;
  (e: "clear"): void;
  (e: "focus", row: RoadRow): void;
  (e: "update:kind", kind: RoadKindFilter): void;
}>();
const activeKind = computed<RoadKindFilter>({
  get: () => props.state.kind,
  set: value => emit("update:kind", value)
});
const pageNo = ref(1);
const pageSize = 12;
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
const rows = computed(() => roadTableRows(props.state.result));
const kindCounts = computed(() => roadKindCounts(rows.value));
const filteredRows = computed(() => filterRows(rows.value, activeKind.value));
const pagedRows = computed(() =>
  filteredRows.value.slice(
    (pageNo.value - 1) * pageSize,
    pageNo.value * pageSize
  )
);
const summary = computed(() => props.state.result?.summary ?? null);
const groups = computed(() => props.state.result?.roadGroups ?? []);
const rangeSource = computed(() => extentLabel(props.state.result));
const rangeBox = computed(() => extentText(props.state.result));
const buffer = computed(() =>
  bufferText(props.state.result?.bufferKm ?? props.state.bufferKm)
);
const bufferIgnored = computed(
  () => props.state.result?.bufferApplied === false
);
function reset(): void {
  emit("clear");
}
function drillRoad(road: string): void {
  if (road === "（未标注道路）") return;
  emit("search", road);
}
function focusRow(row: RoadRow): void {
  emit("focus", row);
}
function exportCsv(): void {
  const source = filteredRows.value;
  if (source.length === 0) {
    ElMessage.warning("当前筛选下没有可导出的结果");
    return;
  }
  const header = [
    "类型",
    "OBJECTID",
    "道路",
    "材质",
    "管径/规格",
    "长度(米)",
    "状态",
    "起止点/类型"
  ];
  const body = source.map(row => [
    roadRowKindLabel(row),
    row.objectid,
    row.road,
    row.material,
    row.diameter,
    row.length === null ? "" : String(row.length),
    row.status,
    row.detail
  ]);
  const csv = [header, ...body]
    .map(cols =>
      cols.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `道路查询_${props.state.keyword || "结果"}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="road-panel">
    <div v-if="notice" class="road-panel__notice">
      <b>数据口径</b>
      <p>{{ notice }}</p>
    </div>

    <div class="road-panel__cond">
      <span>道路</span>
      <b>{{ state.keyword || "—" }}</b>
      <span>缓冲</span>
      <b>{{ buffer }}</b>
      <el-tag v-if="bufferIgnored" size="small" type="info">未参与检索</el-tag>
      <span class="road-panel__cond-spacer" />
      <el-button size="small" text @click="reset">清空结果</el-button>
    </div>

    <div v-if="summary" class="road-panel__cards">
      <div>
        <span>命中道路</span><b>{{ summary.roadCount }}</b>
      </div>
      <div>
        <span>管段</span><b>{{ summary.lineCount }}</b>
      </div>
      <div>
        <span>节点</span><b>{{ summary.pointCount }}</b>
      </div>
      <div>
        <span>阀门</span><b>{{ summary.valveCount }}</b>
      </div>
      <div>
        <span>总长(米)</span><b>{{ summary.totalLength.toFixed(1) }}</b>
      </div>
    </div>

    <p v-if="summary && rangeSource" class="road-panel__extent">
      <span>定位范围</span>
      <b>{{ rangeSource }}</b>
      <em v-if="rangeBox">{{ rangeBox }}</em>
    </p>

    <div v-if="groups.length" class="road-panel__groups">
      <h4>命中的道路（点名称精确再查）</h4>
      <el-table :data="groups" border size="small" max-height="170">
        <el-table-column
          prop="road"
          label="道路"
          min-width="120"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <el-link
              type="primary"
              :underline="false"
              @click="drillRoad(row.road)"
            >
              {{ row.road }}
            </el-link>
          </template>
        </el-table-column>
        <el-table-column prop="lineCount" label="管段" width="58" />
        <el-table-column prop="pointCount" label="节点" width="58" />
        <el-table-column label="长度(米)" width="86">
          <template #default="{ row }">{{ row.length.toFixed(1) }}</template>
        </el-table-column>
      </el-table>
    </div>

    <div v-if="!state.searched" class="road-panel__hint">
      在上方填道路名与缓冲范围，点「查询」后结果在这里展开；
      命中的管段与节点会同时在主图上红色高亮。
    </div>
    <L3State
      v-else
      :view="state.view"
      min-height="140px"
      @retry="emit('search', state.keyword)"
    >
      <div class="road-panel__filter">
        <el-radio-group v-model="activeKind" size="small">
          <el-radio-button value="all">
            全部 {{ kindCounts.all }}
          </el-radio-button>
          <el-radio-button value="line">
            管段 {{ kindCounts.line }}
          </el-radio-button>
          <el-radio-button value="point">
            节点 {{ kindCounts.point }}
          </el-radio-button>
          <el-radio-button value="valve">
            阀门 {{ kindCounts.valve }}
          </el-radio-button>
        </el-radio-group>
      </div>
      <el-table
        class="road-panel__table"
        :data="pagedRows"
        border
        size="small"
        row-key="key"
        highlight-current-row
        @row-click="focusRow"
      >
        <el-table-column label="类型" width="62">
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
            >
              {{ roadRowKindLabel(row) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="objectid" label="OBJECTID" width="92" />
        <el-table-column
          prop="road"
          label="道路"
          min-width="120"
          show-overflow-tooltip
        />
        <el-table-column prop="diameter" label="管径/规格" width="94" />
        <el-table-column label="长度(米)" width="88">
          <template #default="{ row }">
            {{ row.length === null ? "—" : row.length.toFixed(1) }}
          </template>
        </el-table-column>
      </el-table>
      <el-pagination
        v-model:current-page="pageNo"
        class="road-panel__pager"
        background
        layout="total, prev, pager, next"
        :page-size="pageSize"
        :total="filteredRows.length"
      />
    </L3State>

    <div class="road-panel__foot">
      <el-button
        size="small"
        text
        :disabled="filteredRows.length === 0"
        :title="`导出当前筛选（${filteredRows.length} 行）`"
        @click="exportCsv"
      >
        导出 CSV（{{ filteredRows.length }}）
      </el-button>
      <span>点结果行在主图闪烁定位</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.road-panel {
  &__notice {
    display: flex;
    gap: 6px;
    align-items: flex-start;
    margin-bottom: 8px;
    padding: 5px 8px;
    font-size: 10.5px;
    line-height: 1.55;
    color: var(--muted);
    background: rgb(181 138 60 / 8%);
    border-left: 2px solid #b58a3c;
    border-radius: 0 5px 5px 0;

    b {
      flex: none;
      font-weight: 600;
      color: #d8b06a;
    }

    p {
      margin: 0;
    }
  }

  &__cond {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-bottom: 10px;
    padding: 6px 8px;
    font-size: 11px;
    line-height: 1.5;
    border: 1px solid var(--line);
    border-radius: 6px;

    span {
      color: var(--muted);
    }

    b {
      font-weight: 600;
      color: var(--ink);
      font-variant-numeric: tabular-nums;
    }

    &-spacer {
      flex: 1;
    }
  }

  &__cards {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 5px;
    margin: 10px 0;

    > div {
      padding: 6px 4px;
      text-align: center;
      border: 1px solid var(--line);
      border-radius: 5px;
    }

    span {
      display: block;
      font-size: 10px;
      color: var(--muted);
      white-space: nowrap;
    }

    b {
      font-size: 15px;
      line-height: 1.5;
    }
  }

  &__extent {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
    margin: 0 0 10px;
    font-size: 10px;
    line-height: 1.5;
    color: var(--muted);

    span {
      color: var(--muted);
    }

    b {
      font-weight: 600;
      color: var(--ink);
    }

    em {
      font-style: normal;
      font-variant-numeric: tabular-nums;
      opacity: 0.75;
    }
  }

  &__groups {
    margin-bottom: 10px;

    h4 {
      margin: 0 0 6px;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
    }
  }

  &__filter {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }

  &__pager {
    justify-content: flex-end;
    margin-top: 8px;
  }

  &__hint {
    padding: 16px 10px;
    font-size: 11px;
    line-height: 1.7;
    color: var(--muted);
    text-align: center;
    border: 1px dashed var(--line);
    border-radius: 6px;
  }

  &__foot {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    margin-top: 8px;
    font-size: 10.5px;
    color: var(--muted);
  }
}
</style>
