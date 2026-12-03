<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { valvePage, updateValveState, type RawValvePage } from "@/api/gis";
const emit = defineEmits<{
  (e: "locate", objectid: string): void;
}>();
const PAGE_SIZE = 10;
const page = ref(1);
const data = ref<RawValvePage | null>(null);
const view = ref<StateView>(loadingView());
const busyId = ref<number | null>(null);
const rowError = ref<string | null>(null);
const controller = new AbortController();
let disposed = false;
interface ValveRow {
  objectid: number;
  pno: string;
  spec: string;
  material: string;
  road: string;
  onoff: string | null;
}
function text(value: unknown): string {
  return typeof value === "string"
    ? value
    : value === null || value === undefined
      ? ""
      : String(value);
}
function rowsOf(page_?: RawValvePage | null): ValveRow[] {
  return (page_?.dataList ?? []).map(row => ({
    objectid: Number(row.OBJECTID ?? 0),
    pno: text(row.PNO),
    spec: text(row.SPEC),
    material: text(row.MATERIAL),
    road: text(row.ROAD),
    onoff: text(row.ONOFF) || null
  }));
}
const rows = ref<ValveRow[]>([]);
async function load(): Promise<void> {
  view.value = loadingView();
  const outcome = await valvePage(
    { pageNo: page.value, pageSize: PAGE_SIZE },
    controller.signal
  );
  if (disposed) return;
  if (isFailure(outcome)) {
    rows.value = [];
    data.value = null;
    view.value = toStateView(outcome);
    return;
  }
  data.value = outcome.data;
  rows.value = rowsOf(outcome.data);
  view.value = toStateView(
    outcome,
    !outcome.data || outcome.data.dataList.length === 0
  );
}
function turn(next: number): void {
  if (next < 1) return;
  page.value = next;
  void load();
}
async function write(row: ValveRow, onoff: string): Promise<void> {
  if (busyId.value !== null) return;
  busyId.value = row.objectid;
  rowError.value = null;
  const outcome = await updateValveState(
    row.objectid,
    onoff,
    controller.signal
  );
  if (disposed) return;
  busyId.value = null;
  if (isFailure(outcome)) {
    rowError.value = outcome.message || "写入失败";
    ElMessage.error(
      `阀门 ${row.pno || row.objectid} 写入失败：${rowError.value}`
    );
    return;
  }
  row.onoff = onoff;
  ElMessage.success(`阀门 ${row.pno || row.objectid} 已写为「${onoff}」`);
}
onMounted(() => {
  void load();
});
onBeforeUnmount(() => {
  disposed = true;
  controller.abort();
});
</script>

<template>
  <section class="gis-valves">
    <h3>
      阀门
      <small v-if="data">共 {{ data.total }} 个</small>
    </h3>
    <L3State :view="view" min-height="120px" @retry="load">
      <ul class="valves">
        <li v-for="row in rows" :key="row.objectid" class="valves__row">
          <div class="valves__head">
            <strong>{{ row.pno || `OBJECTID ${row.objectid}` }}</strong>
            <span class="valves__state" :class="{ 'is-unknown': !row.onoff }">
              {{ row.onoff ?? "状态未知" }}
            </span>
          </div>
          <p class="valves__meta">
            {{ row.spec || "规格未知" }} · {{ row.material || "材质未知" }} ·
            {{ row.road || "道路未知" }}
          </p>
          <div class="valves__actions">
            <el-button
              size="small"
              link
              @click="emit('locate', String(row.objectid))"
            >
              定位
            </el-button>
            <el-button
              size="small"
              :loading="busyId === row.objectid"
              :disabled="busyId !== null"
              @click="write(row, '开启')"
            >
              开启
            </el-button>
            <el-button
              size="small"
              :loading="busyId === row.objectid"
              :disabled="busyId !== null"
              @click="write(row, '关闭')"
            >
              关闭
            </el-button>
          </div>
        </li>
      </ul>
      <p v-if="rowError" class="valves__error">{{ rowError }}</p>
      <div v-if="data && data.pages > 1" class="valves__pager">
        <el-button size="small" :disabled="page <= 1" @click="turn(page - 1)">
          上一页
        </el-button>
        <span>第 {{ page }} / {{ data.pages }} 页</span>
        <el-button
          size="small"
          :disabled="page >= data.pages"
          @click="turn(page + 1)"
        >
          下一页
        </el-button>
      </div>
    </L3State>
    <p class="valves__note">
      写操作逐条执行，不会自动重试；失败的行保留原状态并显示失败原因。
    </p>
  </section>
</template>

<style scoped lang="scss">
.gis-valves {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--line);

  h3 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0 0 8px;
    font-size: 13px;
    color: var(--muted);
    font-weight: 600;

    small {
      font-weight: 400;
      font-size: 11px;
    }
  }

  &__note {
    margin: 8px 0 0;
    font-size: 11px;
    line-height: 1.6;
    color: var(--muted);
  }
}

.valves {
  margin: 0;
  padding: 0;
  list-style: none;

  &__row {
    padding: 6px 0;
    border-bottom: 1px dashed rgb(38 54 92 / 60%);
  }

  &__head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 12px;
  }

  &__state {
    color: var(--muted);
    font-size: 11px;

    &.is-unknown {
      color: #d9a441;
    }
  }

  &__meta {
    margin: 2px 0 0;
    font-size: 11px;
    color: var(--muted);
  }

  &__actions {
    display: flex;
    gap: 6px;
    margin-top: 2px;
  }

  &__error {
    margin: 6px 0 0;
    color: #ff9f87;
    font-size: 11px;
    line-height: 1.6;
  }

  &__pager {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 8px;
    font-size: 11px;
    color: var(--muted);
  }
}
</style>
