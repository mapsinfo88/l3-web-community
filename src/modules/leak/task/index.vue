<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import IconSearch from "~icons/ri/search-line";
import IconTickets from "~icons/ri/file-list-3-line";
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
import AreaCell from "@/shared/gis/scope/AreaCell.vue";
import { leakScopeLabels } from "../scope";
import { LEAK_DELAY_DOMAIN } from "../status";
import {
  LEAK_TASK_COLUMNS,
  leakMonthText,
  leakSendText,
  leakTaskEmptyText
} from "../config";
import {
  leakFlowAction,
  leakGroupMembers,
  leakGroups,
  leakTasks
} from "../api";
import { leakJudgmentBatch } from "@/api/flow";
import type { LeakTaskQuery, LeakTaskRow } from "../types";
import type { ActionInputs } from "@/modules/flow/actions";
defineOptions({ name: "LeakTaskPage" });
const filters = reactive<{
  leakMan: string;
}>({ leakMan: "" });
const rows = ref<LeakTaskRow[]>([]);
const page = reactive({ pageNo: 1, pageSize: 10, total: 0, pages: 0 });
const listView = ref<StateView>(loadingView());
const loading = ref(false);
let listCtl: AbortController | null = null;
function currentQuery(): LeakTaskQuery {
  return {
    leakMan: filters.leakMan,
    pageNo: page.pageNo,
    pageSize: page.pageSize
  };
}
async function loadList() {
  listCtl?.abort();
  listCtl = new AbortController();
  loading.value = true;
  listView.value = loadingView();
  const outcome = await leakTasks(currentQuery(), listCtl.signal);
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
  const visible = new Set(data.dataList.map(r => r.leakTaskId));
  checked.value = checked.value.filter(r => visible.has(r.leakTaskId));
  page.pageNo = data.pageNo;
  page.pageSize = data.pageSize;
  page.total = data.total;
  page.pages = data.pages;
  listView.value = toStateView(outcome, data.dataList.length === 0);
}
const tableEmptyText = computed(() => leakTaskEmptyText(filters));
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
const cellText = (value: unknown): string => {
  const s = value === null || value === undefined ? "" : String(value).trim();
  return s || "—";
};
const checked = ref<LeakTaskRow[]>([]);
function onSelectionChange(list: LeakTaskRow[]) {
  checked.value = list;
}
function toggleAll(v: boolean) {
  checked.value = v ? [...rows.value] : [];
}
const assignVisible = ref(false);
const assignBusy = ref(false);
const assignTargets = ref<LeakTaskRow[]>([]);
const groups = ref<
  {
    groupId: string;
    groupName: string;
  }[]
>([]);
const groupsFailed = ref(false);
const members = ref<
  {
    id: string;
    realName?: string;
    userName?: string;
  }[]
>([]);
const loadingMembers = ref(false);
const assignGroupId = ref("");
const assignManId = ref("");
async function ensureGroups() {
  if (groups.value.length > 0) return;
  const outcome = await leakGroups();
  if (isFailure(outcome)) {
    groupsFailed.value = true;
    groups.value = [];
    return;
  }
  groupsFailed.value = false;
  groups.value = outcome.data ?? [];
}
async function onGroupChange(groupId: string) {
  assignManId.value = "";
  members.value = [];
  if (!groupId) return;
  loadingMembers.value = true;
  const outcome = await leakGroupMembers(groupId);
  loadingMembers.value = false;
  if (isFailure(outcome)) {
    ElMessage.error("加载测漏组成员失败");
    return;
  }
  members.value = outcome.data ?? [];
  if (members.value.length === 0) {
    ElMessage.warning("该测漏组暂无成员，请换一个组或先在组织架构里加人");
  }
}
function openAssign() {
  if (checked.value.length === 0) {
    ElMessage.warning("请先勾选要分配的任务单");
    return;
  }
  const noFlow = checked.value.filter(r => !r.flowTaskId);
  if (noFlow.length > 0) {
    ElMessage.warning(
      `${noFlow.length} 条任务的流程已结束（没有待办节点），不能派工；请只勾选「未分配 / 未执行」的任务`
    );
    return;
  }
  assignTargets.value = [...checked.value];
  assignGroupId.value = "";
  assignManId.value = "";
  members.value = [];
  assignVisible.value = true;
  void ensureGroups();
}
function toInputs(row: LeakTaskRow): ActionInputs {
  return {
    planId: row.leakPlanId,
    taskRowId: row.leakTaskId,
    flowTaskId: row.flowTaskId ?? "",
    man: assignManId.value,
    approveReason: "",
    isSubmit: ""
  };
}
async function submitAssign() {
  if (!assignManId.value) {
    ElMessage.warning("请选择测漏人员");
    return;
  }
  const targets = assignTargets.value;
  if (targets.length === 0) return;
  const taskIds = targets.map(t => t.flowTaskId as string).join(",");
  const judged = await leakJudgmentBatch(taskIds);
  if (isFailure(judged)) {
    ElMessage.error(`归属判定失败：${judged.message}`);
    return;
  }
  if ((judged.data ?? "").trim() !== "1") {
    ElMessage.error(
      "归属判定未通过（-1）：流程任务已不存在，可能已被其他人办理；请刷新列表后重试"
    );
    return;
  }
  assignBusy.value = true;
  try {
    const first = toInputs(targets[0]);
    const batch =
      targets.length > 1 ? targets.map(t => toInputs(t)) : undefined;
    const outcome = await leakFlowAction("assign", first, batch);
    if (isFailure(outcome)) {
      ElMessage.error(`派工失败：${outcome.message}`);
      return;
    }
    const result = String(outcome.data?.result ?? "");
    const message = String(outcome.data?.message ?? "");
    if (result === "success") {
      ElMessage.success(message || `已分配 ${targets.length} 条任务`);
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
onMounted(() => {
  void loadList();
});
onBeforeUnmount(() => {
  listCtl?.abort();
});
</script>

<template>
  <div class="l3-page l3-controls">
    <WorkbenchHead title="任务管理" />

    <div class="wb-toolbar">
      <label class="wb-toolbar__field">
        <span>测漏人员</span>
        <el-input
          v-model="filters.leakMan"
          clearable
          placeholder="测漏人员"
          style="width: 160px"
          @keyup.enter="search"
          @clear="search"
        />
      </label>
      <el-button
        :icon="IconSearch"
        :loading="loading"
        type="primary"
        @click="search"
      >
        查询
      </el-button>
      <div class="lt-toolbar-right">
        <span v-if="checked.length" class="lt-selected">
          已选 {{ checked.length }} 条
        </span>
        <el-button :icon="IconTickets" type="primary" @click="openAssign">
          任务分配
        </el-button>
      </div>
    </div>

    <p v-if="groupsFailed" class="lt-note lt-note--warn">
      测漏组下拉加载失败（leak/groups），不影响任务列表本身。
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
        row-key="leakTaskId"
        stripe
      >
        <el-table-column
          v-for="col in LEAK_TASK_COLUMNS"
          :key="col.key"
          :fixed="col.fixed"
          :label="col.label"
          :min-width="col.minWidth"
          :show-overflow-tooltip="col.showOverflowTooltip"
          :width="col.width"
        >
          <template #header>
            <el-checkbox
              v-if="col.kind === 'selection'"
              :indeterminate="
                checked.length > 0 && checked.length < rows.length
              "
              :model-value="rows.length > 0 && checked.length === rows.length"
              @change="(v: boolean) => toggleAll(v)"
            />
            <span v-else>{{ col.label }}</span>
          </template>
          <template v-if="col.kind === 'selection'" #default="{ row }">
            <el-checkbox
              :model-value="checked.some(r => r.leakTaskId === row.leakTaskId)"
              @change="
                (v: boolean) =>
                  onSelectionChange(
                    v
                      ? [...checked, row]
                      : checked.filter(r => r.leakTaskId !== row.leakTaskId)
                  )
              "
            />
          </template>
          <template v-else-if="col.kind === 'month'" #default="{ row }">
            {{ leakMonthText(row.planMonth) || "—" }}
          </template>
          <template v-else-if="col.kind === 'man'" #default="{ row }">
            <span :class="{ 'lt-muted': !row.leakMan }">
              {{ cellText(row.leakMan) }}
            </span>
          </template>
          <template v-else-if="col.kind === 'area'" #default="{ row }">
            <AreaCell
              :labels="leakScopeLabels"
              :area="row.leakArea"
              :line="row.leakLine"
              :map-scope="row.mapScope"
            />
          </template>
          <template v-else-if="col.kind === 'send'" #default="{ row }">
            <span :class="{ 'lt-muted': leakSendText(row.isSend) === '否' }">
              {{ leakSendText(row.isSend) }}
            </span>
          </template>
          <template v-else-if="col.kind === 'status'" #default="{ row }">
            <span :class="{ 'lt-muted': !row.taskStatus }">
              {{ cellText(row.taskStatus) }}
            </span>
          </template>
          <template v-else-if="col.kind === 'delay'" #default="{ row }">
            <el-tooltip
              v-if="Number(row.isDelay) === 1"
              :content="row.delayReason || '已超过要求完成时间'"
              placement="top"
              :show-after="300"
            >
              <StatusTag :domain="LEAK_DELAY_DOMAIN" value="1" />
            </el-tooltip>
            <span v-else class="lt-muted">—</span>
          </template>
          <template v-else #default="{ row }">
            <span
              :class="{
                'lt-muted': cellText(row[col.prop ?? col.key]) === '—'
              }"
            >
              {{ cellText(row[col.prop ?? col.key]) }}
            </span>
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
      class="l3-dialog"
      append-to-body
      title="任务分配"
      width="480px"
    >
      <div class="lt-assign">
        <p class="lt-assign__target">
          目标：<strong>{{ assignTargets.length }}</strong> 条任务单
        </p>
        <label class="lt-assign__field">
          <span>测漏组</span>
          <el-select
            v-model="assignGroupId"
            clearable
            placeholder="请选择"
            style="width: 100%"
            @change="onGroupChange"
          >
            <el-option
              v-for="g in groups"
              :key="g.groupId"
              :label="g.groupName"
              :value="g.groupId"
            />
          </el-select>
        </label>
        <label class="lt-assign__field">
          <span>测漏人员</span>
          <el-select
            v-model="assignManId"
            :disabled="!assignGroupId"
            :loading="loadingMembers"
            filterable
            placeholder="请选择"
            style="width: 100%"
          >
            <el-option
              v-for="m in members"
              :key="m.id"
              :label="`${m.realName ?? ''}（${m.userName ?? ''}）`"
              :value="m.id"
            />
          </el-select>
        </label>
        <p class="lt-assign__hint">
          派工会把所选任务单分配给该测漏人员，并把计划的执行情况推进到「已执行」。
        </p>
      </div>
      <template #footer>
        <el-button @click="assignVisible = false">取消</el-button>
        <el-button
          :icon="IconTickets"
          :loading="assignBusy"
          type="primary"
          @click="submitAssign"
        >
          派工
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

.lt-toolbar-right {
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

.lt-selected {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lt-muted {
  color: var(--el-text-color-placeholder);
}

.lt-note {
  margin: 0 0 8px;
  font-size: 13px;

  &--warn {
    color: var(--el-color-warning);
  }
}

.lt-assign {
  display: flex;
  flex-direction: column;
  gap: 12px;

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
  }
}
</style>
