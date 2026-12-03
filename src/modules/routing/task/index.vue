<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { routingInspectors } from "@/api/flow";
import { routingTaskAssign, routingTasks, toAssignInputs } from "./api";
import {
  ASSIGN_META,
  ROUTING_TASK_DOMAIN,
  canAssign,
  isAssigned,
  statusText
} from "./status";
import { ROUTING_LABEL_DOMAIN } from "../status";
import {
  TASK_COLUMNS,
  arrangerText,
  arrangerTip,
  cellText,
  routeCellText,
  sendText,
  taskDateText,
  taskManText,
  taskTableEmptyText,
  taskTypeText
} from "./config";
import type { RoutingTaskItem, RoutingTaskQuery } from "./types";
import IconSearch from "~icons/ri/search-line";
import IconTickets from "~icons/ri/file-list-3-line";
import IconLocation from "~icons/ri/map-pin-2-line";
defineOptions({ name: "RoutingTaskWorkbench" });
const filters = reactive<{
  routingMan: string;
}>({ routingMan: "" });
const rows = ref<RoutingTaskItem[]>([]);
const page = reactive({ pageNo: 1, pageSize: 10, total: 0, pages: 0 });
const listView = ref<StateView>(loadingView());
const loading = ref(false);
let listCtl: AbortController | null = null;
const inspectorOptions = ref<
  {
    label: string;
    value: string;
  }[]
>([]);
const inspectorFailed = ref(false);
function currentQuery(): RoutingTaskQuery {
  return {
    routingMan: filters.routingMan,
    pageNo: page.pageNo,
    pageSize: page.pageSize
  };
}
async function loadList() {
  listCtl?.abort();
  listCtl = new AbortController();
  loading.value = true;
  listView.value = loadingView();
  const outcome = await routingTasks(currentQuery(), listCtl.signal);
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    page.total = 0;
    page.pages = 0;
    listView.value = toStateView(outcome);
    return;
  }
  const data = outcome.data;
  rows.value = data.dataList;
  const visible = new Set(data.dataList.map(r => r.routingTaskId));
  checked.value = checked.value.filter(r => visible.has(r.routingTaskId));
  page.pageNo = data.pageNo;
  page.pageSize = data.pageSize;
  page.total = data.total;
  page.pages = data.pages;
  listView.value = toStateView(outcome, data.dataList.length === 0);
}
const tableEmptyText = computed(() => taskTableEmptyText(filters));
async function loadInspectors() {
  const outcome = await routingInspectors();
  if (isFailure(outcome)) {
    inspectorFailed.value = true;
    inspectorOptions.value = [];
    return;
  }
  inspectorFailed.value = false;
  inspectorOptions.value = (outcome.data ?? [])
    .map(r => {
      const rec = (r ?? {}) as Record<string, unknown>;
      const id = String(rec.id ?? rec.ID ?? "").trim();
      const name = String(rec.realName ?? rec.REALNAME ?? "").trim();
      return id ? { label: name || id, value: id } : null;
    })
    .filter(
      (
        x
      ): x is {
        label: string;
        value: string;
      } => x !== null
    );
}
function search() {
  page.pageNo = 1;
  void loadList();
}
function onPageChange(p: number) {
  page.pageNo = p;
  void loadList();
}
function onSizeChange(size: number) {
  page.pageSize = size;
  page.pageNo = 1;
  void loadList();
}
const checked = ref<RoutingTaskItem[]>([]);
const checkedAssignable = computed(() =>
  checked.value.filter(r => canAssign(r.taskStatus, isAssigned(r)))
);
function onSelectionChange(list: RoutingTaskItem[]) {
  checked.value = list;
}
function toggleAll(v: boolean) {
  onSelectionChange(v ? [...rows.value] : []);
}
function toggleRow(row: RoutingTaskItem, v: boolean) {
  onSelectionChange(
    v
      ? [...checked.value, row]
      : checked.value.filter(r => r.routingTaskId !== row.routingTaskId)
  );
}
const isChecked = (row: RoutingTaskItem) =>
  checked.value.some(r => r.routingTaskId === row.routingTaskId);
const assignVisible = ref(false);
const assignBusy = ref(false);
const assignMan = ref("");
const assignTargets = ref<RoutingTaskItem[]>([]);
function openAssign(targets: RoutingTaskItem[]) {
  const usable = targets.filter(t => canAssign(t.taskStatus, isAssigned(t)));
  if (usable.length === 0) {
    ElMessage.warning("选中的任务单已分配或已进入执行/完成阶段，不能派工");
    return;
  }
  assignTargets.value = usable;
  assignMan.value = usable[0].routingMan ?? "";
  assignVisible.value = true;
}
function openAssignBatch() {
  if (checked.value.length === 0) {
    ElMessage.warning("请先勾选要分配的任务单");
    return;
  }
  openAssign(checkedAssignable.value);
}
async function submitAssign() {
  if (!assignMan.value) {
    ElMessage.warning("请选择巡检人");
    return;
  }
  const targets = assignTargets.value;
  if (targets.length === 0) return;
  const first = toAssignInputs(targets[0], assignMan.value);
  const batch =
    targets.length > 1
      ? targets.map(t => toAssignInputs(t, assignMan.value))
      : undefined;
  assignBusy.value = true;
  try {
    const outcome = await routingTaskAssign(first, batch);
    if (isFailure(outcome)) {
      ElMessage.error(`派工失败：${outcome.message}`);
      return;
    }
    const result = String(outcome.data?.result ?? "");
    const message = String(outcome.data?.message ?? "");
    if (result === "success") {
      ElMessage.success(message || `已派工 ${targets.length} 条`);
      assignVisible.value = false;
      checked.value = [];
      await loadList();
    } else {
      ElMessage.error(message || "派工失败（服务未给出原因）");
    }
  } finally {
    assignBusy.value = false;
  }
}
async function confirmAssign() {
  if (!assignMan.value) {
    ElMessage.warning("请选择巡检人");
    return;
  }
  const n = assignTargets.value.length;
  const man =
    inspectorOptions.value.find(o => o.value === assignMan.value)?.label ??
    assignMan.value;
  try {
    await ElMessageBox.confirm(
      `将把 ${n} 个任务单派给「${man}」。\n${ASSIGN_META.batchHint}`,
      "确认派工",
      {
        type: "warning",
        confirmButtonText: "确认派工",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  await submitAssign();
}
onMounted(() => {
  void loadInspectors();
  void loadList();
});
onBeforeUnmount(() => {
  listCtl?.abort();
});
</script>

<template>
  <div class="wb-page l3-page l3-controls">
    <WorkbenchHead title="巡检任务" />

    <div class="wb-toolbar">
      <label class="wb-toolbar__field">
        <span>巡检人员</span>
        <el-select
          v-model="filters.routingMan"
          clearable
          filterable
          placeholder="全部"
          style="width: 160px"
          @change="search"
        >
          <el-option
            v-for="p in inspectorOptions"
            :key="p.value"
            :label="p.label"
            :value="p.value"
          />
        </el-select>
      </label>
      <el-button
        :icon="IconSearch"
        :loading="loading"
        type="primary"
        @click="search"
      >
        查询
      </el-button>
      <div class="rt-toolbar-right">
        <span v-if="checked.length" class="rt-selected">
          已选 {{ checked.length }} 项
          <template v-if="checked.length > checkedAssignable.length">
            （{{ checked.length - checkedAssignable.length }}
            项已分配/已进入执行或完成，不可派工）
          </template>
        </span>
        <el-button :icon="IconTickets" type="primary" @click="openAssignBatch">
          任务分配
        </el-button>
      </div>
    </div>

    <p v-if="inspectorFailed" class="rt-note rt-note--warn">
      巡检人下拉加载失败，不影响任务列表本身。
    </p>

    <L3State
      :view="listView"
      min-height="320px"
      show-slot-on-empty
      @retry="loadList"
    >
      <el-table
        class="wb-table l3-table"
        :data="rows"
        :empty-text="tableEmptyText"
        border
        highlight-current-row
        row-key="routingTaskId"
        stripe
      >
        <el-table-column
          v-for="col in TASK_COLUMNS"
          :key="col.key"
          :fixed="col.fixed"
          :label="col.label"
          :min-width="col.minWidth"
          :show-overflow-tooltip="col.showOverflowTooltip"
          :width="col.width"
        >
          <template v-if="col.kind === 'selection'" #header>
            <el-checkbox
              :indeterminate="
                checked.length > 0 && checked.length < rows.length
              "
              :model-value="checked.length === rows.length && rows.length > 0"
              @change="(v: boolean) => toggleAll(v)"
            />
          </template>
          <template #default="{ row }">
            <template v-if="col.kind === 'selection'">
              <el-checkbox
                :model-value="isChecked(row)"
                @change="(v: boolean) => toggleRow(row, v)"
              />
            </template>
            <template v-else-if="col.kind === 'planType'">
              {{ taskTypeText(row.routingType) }}
            </template>
            <template v-else-if="col.kind === 'planDate'">
              {{ taskDateText(row[col.prop ?? col.key]) }}
            </template>
            <template v-else-if="col.kind === 'route'">
              <span v-if="routeCellText(row) !== '—'" class="rt-route">
                <IconLocation class="rt-route__icon" />
                {{ routeCellText(row) }}
              </span>
              <span v-else class="rt-muted">—</span>
            </template>
            <template v-else-if="col.kind === 'arranger'">
              <el-tooltip
                :content="arrangerTip(row)"
                placement="top"
                :show-after="300"
              >
                <span
                  class="rt-arranger"
                  :class="{ 'rt-muted': arrangerText(row) === '—' }"
                >
                  {{ arrangerText(row) }}
                </span>
              </el-tooltip>
            </template>
            <template v-else-if="col.kind === 'man'">
              <span :class="{ 'rt-muted': !row.routingManName }">
                {{ taskManText(row.routingManName) }}
              </span>
            </template>
            <template v-else-if="col.kind === 'send'">
              <span
                :class="
                  sendText(row.isSend) === '是' ? 'rt-send-yes' : 'rt-muted'
                "
              >
                {{ sendText(row.isSend) }}
              </span>
            </template>
            <template v-else-if="col.kind === 'status'">
              <StatusTag
                :domain="ROUTING_TASK_DOMAIN"
                :value="row.taskStatus"
                :label="
                  row.taskStatus
                    ? statusText(row.taskStatus, row.taskStatusText)
                    : '—'
                "
              />
            </template>
            <template v-else-if="col.kind === 'delay'">
              <el-tooltip
                v-if="Number(row.isDelay) === 1"
                :content="row.delayReason || '已超过要求完成时间'"
                placement="top"
                :show-after="300"
              >
                <StatusTag :domain="ROUTING_LABEL_DOMAIN" value="超时" />
              </el-tooltip>
              <span v-else class="rt-muted">—</span>
            </template>
            <template v-else>
              <span
                :class="{
                  'rt-muted': cellText(row[col.prop ?? col.key]) === '—'
                }"
              >
                {{ cellText(row[col.prop ?? col.key]) }}
              </span>
            </template>
          </template>
        </el-table-column>
      </el-table>
    </L3State>

    <PagerBar
      v-if="page.total > 0"
      :page-no="page.pageNo"
      :page-size="page.pageSize"
      :page-sizes="[10, 20, 50, 100]"
      :total="page.total"
      layout="total, sizes, prev, pager, next, jumper"
      @current-change="onPageChange"
      @size-change="onSizeChange"
    />

    <el-dialog
      v-model="assignVisible"
      title="任务分配"
      append-to-body
      width="520px"
      class="l3-dialog"
    >
      <div class="rt-assign">
        <p class="rt-assign__target">
          目标：<strong>{{ assignTargets.length }}</strong> 个任务单
        </p>
        <label class="rt-assign__field">
          <span>巡检人</span>
          <el-select
            v-model="assignMan"
            filterable
            placeholder="选择巡检人"
            style="width: 100%"
          >
            <el-option
              v-for="p in inspectorOptions"
              :key="p.value"
              :label="p.label"
              :value="p.value"
            />
          </el-select>
        </label>
        <p class="rt-assign__hint">{{ ASSIGN_META.batchHint }}</p>
        <p class="rt-assign__hint">{{ ASSIGN_META.assignedHint }}</p>
      </div>
      <template #footer>
        <el-button @click="assignVisible = false">取消</el-button>
        <el-button type="primary" :loading="assignBusy" @click="confirmAssign">
          确认分配
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.wb-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 10px 12px;
  margin-bottom: 10px;
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;

  .wb-toolbar__field {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 13px;
    color: var(--el-text-color-regular);
  }
}

.rt-toolbar-right {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-left: auto;
}

.wb-table {
  :deep(.el-table__cell) {
    padding: 6px 0;
    font-size: 13px;
  }

  :deep(.el-table__cell .cell) {
    padding: 0 8px;
    line-height: 20px;
  }
}

.rt-selected {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.rt-route {
  display: inline-flex;
  gap: 4px;
  align-items: center;

  &__icon {
    flex: none;
    font-size: 14px;
    color: var(--el-text-color-placeholder);
  }
}

.rt-muted {
  color: var(--el-text-color-placeholder);
}

.rt-send-yes {
  color: var(--el-color-success);
  font-weight: 600;
}

.rt-arranger {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rt-note {
  margin: 0 0 8px;
  font-size: 13px;

  &--warn {
    color: var(--el-color-warning);
  }
}

.rt-assign {
  display: flex;
  flex-direction: column;
  gap: 10px;

  &__target {
    margin: 0;
    font-size: 14px;
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__hint {
    margin: 0;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);

    &--warn {
      color: var(--el-color-warning);
    }
  }
}
</style>
