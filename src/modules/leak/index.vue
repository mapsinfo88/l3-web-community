<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type Component
} from "vue";
import { useRoute } from "vue-router";
import L3State from "@/components/L3State";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { showValue } from "@/shared/workbench/display";
import ActionDialog from "./ActionDialog.vue";
import TaskTable from "./TaskTable.vue";
import LeakCreateDialog from "./LeakCreateDialog.vue";
import AreaCell from "@/shared/gis/scope/AreaCell.vue";
import { leakScopeLabels } from "./scope";
import type { LeakPlanListItem } from "./types";
import {
  ACTION_META,
  availableActions,
  isPrimaryAction,
  LEAK_PLAN_DOMAIN,
  statusLabel,
  type LeakActionKey
} from "./status";
import {
  AUDIT_LABEL,
  GEN_TASK_LABEL,
  LEAK_COLUMNS,
  leakAuditMark,
  leakGenTaskMark,
  leakMonthText
} from "./config";
import { useLeakList } from "./useLeakList";
import { useLeakDetail } from "./useLeakDetail";
import {
  MODE_TITLE,
  useLeakPlanStore,
  type LeakWorkbenchMode
} from "./useLeakPlanStore";
import { ElMessage } from "element-plus";
import IconCircleCheckFilled from "~icons/ri/checkbox-circle-line";
import IconCircleCloseFilled from "~icons/ri/close-circle-line";
import IconClose from "~icons/ri/close-line";
import IconDelete from "~icons/ri/delete-bin-line";
import IconEdit from "~icons/ri/edit-line";
import IconInfoFilled from "~icons/ri/information-line";
import IconPlus from "~icons/ri/add-line";
import IconPromotion from "~icons/ri/send-plane-2-line";
import IconSearch from "~icons/ri/search-line";
import IconSelect from "~icons/ri/check-line";
import IconTickets from "~icons/ri/file-list-3-line";
import IconUser from "~icons/ri/user-line";
const ACTION_ICONS: Record<LeakActionKey, Component> = {
  save: IconEdit,
  submit: IconPromotion,
  delete: IconDelete,
  approve: IconSelect,
  generateTask: IconTickets,
  assign: IconUser
};
defineOptions({ name: "LeakWorkbench" });
const route = useRoute();
const mode = computed<LeakWorkbenchMode>(() => {
  const path = route.path;
  if (path.startsWith("/leak/approve")) return "approve";
  if (path.startsWith("/leak/task")) return "task";
  return "plan";
});
const store = useLeakPlanStore();
const {
  rows,
  page,
  listView,
  loading,
  checkedRows,
  tableRef,
  monthOptions,
  statusOptions,
  badges,
  loadList,
  search,
  onPageChange,
  onSizeChange,
  onSelectionChange,
  clearChecked,
  resetPaging,
  abort: abortList
} = useLeakList();
const {
  tasksView,
  tasksVisible,
  detailTasks,
  selectedTaskId,
  tasksEmptyText,
  batchAvailable,
  dialogVisible,
  pendingKey,
  pendingRows,
  pendingPreview,
  busy,
  startAction,
  confirmAction,
  onTaskSelect,
  editVisible,
  editInitial,
  editErrors,
  editSubmitting,
  openEdit,
  submitEdit,
  createVisible,
  createSubmitting,
  createErrors,
  openCreate,
  submitCreate,
  selectRow,
  openTasks,
  resetForMode,
  abort: abortDetail
} = useLeakDetail({ loadList, rows, checkedRows, clearChecked });
const modeTitle = computed(() => MODE_TITLE[mode.value]);
const countsLine = computed(
  () => `共 ${page.total} 条 · 已选 ${checkedRows.value.length} 条`
);
const primaryOf = (key: LeakActionKey): "primary" | "default" =>
  isPrimaryAction(mode.value, key) ? "primary" : "default";
function auditLabelOf(row: LeakPlanListItem): string {
  const mark = leakAuditMark(row.isSubmit);
  return mark ? AUDIT_LABEL[mark] : "";
}
function genTaskLabelOf(row: LeakPlanListItem): string {
  return GEN_TASK_LABEL[
    leakGenTaskMark(row.isSubmit, row.generateTaskStatus, row.dealCondition)
  ];
}
function generateFromRow(row: LeakPlanListItem) {
  selectRow(row);
  startAction("generateTask");
}
function modifySelected() {
  if (checkedRows.value.length === 0) {
    ElMessage.info("请先勾选一条要修改的计划");
    return;
  }
  if (checkedRows.value.length > 1) {
    ElMessage.warning("只能选择一条计划修改");
    return;
  }
  const row = checkedRows.value[0];
  if (!availableActions(row.status).includes("save")) {
    ElMessage.warning(
      `当前状态「${statusLabel(row.status)}」不可修改：只有草稿 / 已驳回的计划能改字段`
    );
    return;
  }
  void openEdit(row);
}
function deleteSelected() {
  if (checkedRows.value.length === 0) {
    ElMessage.info("请先勾选要删除的计划");
    return;
  }
  startAction("delete", "checked");
}
function applyMode(next: LeakWorkbenchMode) {
  store.setMode(next);
  resetForMode();
  clearChecked();
  resetPaging();
  void loadList();
}
onMounted(() => {
  applyMode(mode.value);
});
watch(mode, next => {
  if (next !== store.mode) applyMode(next);
});
onBeforeUnmount(() => {
  abortList();
  abortDetail();
});
</script>

<template>
  <div class="l3-page l3-controls">
    <WorkbenchHead :counts="countsLine" :title="modeTitle" />

    <FilterBar>
      <label class="wb-filters__field">
        <span>月份</span>
        <el-select
          v-model="store.filters.planMonth"
          clearable
          placeholder="全部月份"
          style="width: 130px"
        >
          <el-option
            v-for="m in monthOptions"
            :key="m"
            :label="`${m} 月`"
            :value="m"
          />
        </el-select>
      </label>
      <label class="wb-filters__field">
        <span>状态</span>
        <el-select
          v-model="store.filters.status"
          clearable
          placeholder="全部状态"
          style="width: 150px"
        >
          <el-option
            v-for="s in statusOptions"
            :key="s"
            :label="statusLabel(s)"
            :value="s"
          />
        </el-select>
      </label>
      <label class="wb-filters__field">
        <span>计划安排人员</span>
        <el-input
          v-model="store.filters.planMan"
          clearable
          placeholder="按人模糊查询"
          style="width: 160px"
          @keyup.enter="search"
        />
      </label>
      <label class="wb-filters__field">
        <span>关键字</span>
        <el-input
          v-model="store.filters.keyword"
          clearable
          placeholder="计划编号 / 区域 / 线路"
          style="width: 210px"
          @keyup.enter="search"
        />
      </label>
      <template #ops>
        <el-button
          :icon="IconSearch"
          :loading="loading"
          type="primary"
          @click="search"
        >
          查询
        </el-button>
        <el-button
          v-if="mode === 'plan'"
          :icon="IconPlus"
          type="primary"
          @click="openCreate"
        >
          添加
        </el-button>
        <el-button :icon="IconEdit" @click="modifySelected">编辑</el-button>
        <el-button :icon="IconDelete" @click="deleteSelected">删除</el-button>
      </template>
    </FilterBar>

    <section class="wb-badges">
      <span v-for="b in badges" :key="b.key" class="wb-badges__item">
        <StatusTag :domain="LEAK_PLAN_DOMAIN" :value="b.key" />
        <span class="wb-muted">{{ b.count }}</span>
      </span>
      <span class="wb-muted">统计口径：当前页，不另发请求</span>
    </section>

    <L3State
      :view="listView"
      min-height="220px"
      show-slot-on-empty
      @retry="loadList"
    >
      <el-table
        ref="tableRef"
        class="wb-table l3-table"
        :data="rows"
        border
        row-key="leakPlanId"
        size="small"
        @selection-change="onSelectionChange"
      >
        <el-table-column type="selection" width="46" />
        <el-table-column
          v-for="col in LEAK_COLUMNS"
          :key="col.key"
          :align="col.align"
          :label="col.label"
          :min-width="col.minWidth"
          :show-overflow-tooltip="col.showOverflowTooltip"
          :width="col.width"
        >
          <template #default="{ row }">
            <template v-if="col.kind === 'text'">
              {{ showValue(row[col.prop ?? col.key]) }}
            </template>
            <template v-else-if="col.kind === 'month'">
              {{ leakMonthText(row.planMonth) }}
            </template>
            <el-icon
              v-else-if="col.kind === 'audit' && leakAuditMark(row.isSubmit)"
              :title="auditLabelOf(row)"
            >
              <IconInfoFilled
                v-if="leakAuditMark(row.isSubmit) === 'none'"
                class="leak-audit__none"
              />
              <IconCircleCheckFilled
                v-else-if="leakAuditMark(row.isSubmit) === 'approved'"
                class="leak-audit__approved"
              />
              <IconCircleCloseFilled
                v-else-if="leakAuditMark(row.isSubmit) === 'rejected'"
                class="leak-audit__rejected"
              />
            </el-icon>
            <template v-else-if="col.kind === 'area'">
              <AreaCell
                :labels="leakScopeLabels"
                :area="row.leakArea"
                :line="row.leakLine"
                :map-scope="row.mapScope"
              />
            </template>
            <template v-else-if="col.kind === 'genTask'">
              <el-button
                v-if="
                  leakGenTaskMark(
                    row.isSubmit,
                    row.generateTaskStatus,
                    row.dealCondition
                  ) === 'ready'
                "
                :title="`${genTaskLabelOf(row)}：点击生成`"
                class="leak-gen__ready"
                link
                @click.stop="generateFromRow(row)"
              >
                <IconTickets />
              </el-button>
              <el-button
                v-else-if="
                  leakGenTaskMark(
                    row.isSubmit,
                    row.generateTaskStatus,
                    row.dealCondition
                  ) === 'done'
                "
                class="leak-gen__done"
                :title="`${genTaskLabelOf(row)}：点击查看任务单 / 派工`"
                link
                type="primary"
                @click.stop="openTasks(row)"
              >
                {{ genTaskLabelOf(row) }}
              </el-button>
              <el-icon
                v-else
                class="leak-gen__blocked"
                :title="genTaskLabelOf(row)"
              >
                <IconClose />
              </el-icon>
            </template>
          </template>
        </el-table-column>
      </el-table>

      <PagerBar
        :page-no="page.pageNo"
        :page-size="page.pageSize"
        :page-sizes="[20, 50, 100, 200]"
        :total="page.total"
        layout="total, sizes, prev, pager, next"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </L3State>

    <section v-if="checkedRows.length > 0" class="wb-actions">
      <span class="wb-muted">批量动作（{{ checkedRows.length }} 条）</span>
      <el-button
        v-for="key in batchAvailable"
        :key="key"
        :icon="ACTION_ICONS[key]"
        :title="ACTION_META[key].hint"
        :type="primaryOf(key)"
        size="small"
        @click="startAction(key, 'checked')"
      >
        {{ ACTION_META[key].label }}
      </el-button>
      <span v-if="batchAvailable.length === 0" class="wb-muted">
        勾选行的状态不一致，没有共同可执行的动作；请减少勾选或逐条在工具条处理
      </span>
      <el-button :icon="IconClose" link size="small" @click="clearChecked"
        >清空勾选</el-button
      >
    </section>
    <p v-else class="wb-note leak-batch-hint">
      勾选一行点工具条「修改 / 删除」；勾选多行可批量提交 / 删除 / 审批；
      点「测漏区域 / 线路」看地图与文字，点「已生成任务单」看任务单并派工。
    </p>

    <section class="leak-legend">
      <span>
        <el-icon class="leak-audit__approved"
          ><IconCircleCheckFilled
        /></el-icon>
        审核通过
      </span>
      <span>
        <el-icon class="leak-audit__rejected"
          ><IconCircleCloseFilled
        /></el-icon>
        审核未通过
      </span>
      <span>
        <el-icon class="leak-audit__none"><IconInfoFilled /></el-icon>
        没有审批
      </span>
      <span>
        <el-icon class="leak-gen__ready"><IconTickets /></el-icon>
        可生成任务单
      </span>
      <span>
        <el-icon class="leak-gen__blocked"><IconClose /></el-icon>
        不可生成任务单
      </span>
      <span>已生成任务单</span>
    </section>

    <el-dialog
      v-model="tasksVisible"
      class="l3-dialog"
      append-to-body
      title="任务单"
      width="760px"
    >
      <p class="wb-note">
        点一行选中任务单，「派工到人」就作用在它上面；当前选中：{{
          selectedTaskId || "未选"
        }}
      </p>
      <TaskTable
        :empty-text="tasksEmptyText"
        :selected-task-id="selectedTaskId"
        :tasks="detailTasks"
        :view="tasksView"
        @select="onTaskSelect"
      />
      <template #footer>
        <el-button @click="tasksVisible = false">关闭</el-button>
        <el-button
          :disabled="!selectedTaskId"
          :loading="busy"
          type="primary"
          @click="startAction('assign', 'selected')"
        >
          派工到人
        </el-button>
      </template>
    </el-dialog>

    <ActionDialog
      v-model="dialogVisible"
      :action="pendingKey"
      :busy="busy"
      :plan-count="pendingRows.length"
      :preview="pendingPreview"
      @confirm="confirmAction"
    />

    <LeakCreateDialog
      v-model="createVisible"
      :busy="createSubmitting"
      :errors="createErrors"
      :month-options="monthOptions"
      @submit="submitCreate"
    />

    <LeakCreateDialog
      v-model="editVisible"
      :busy="editSubmitting"
      :errors="editErrors"
      :initial="editInitial"
      :month-options="monthOptions"
      mode="edit"
      @submit="submitEdit"
    />

    <el-collapse class="leak-meta">
      <el-collapse-item
        title="数据口径（业务页不用看，排障时看这里）"
        name="meta"
      >
        <p class="wb-note">任务状态由多项数据综合判断得出，不单独存储。</p>
        <p class="wb-note">
          各操作先校验任务归属，再在确认弹窗里显示提交内容。批量操作中途失败时，
          已写入的记录可能仍然保留。
        </p>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<style scoped lang="scss">
.leak-batch-hint {
  margin: 0 0 10px;
}

.leak-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  align-items: center;
  margin-top: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  span {
    display: inline-flex;
    gap: 4px;
    align-items: center;
  }
}

.leak-audit__none {
  color: var(--el-color-primary);
}

.leak-audit__approved {
  color: var(--el-color-success);
}

.leak-audit__rejected {
  color: var(--el-color-danger);
}

.leak-gen__ready {
  color: var(--el-color-primary);
}

.leak-gen__done {
  font-size: 12px;
}

.leak-gen__blocked {
  color: var(--el-text-color-placeholder);
}

.leak-meta {
  margin-top: 12px;
  font-size: 12px;

  p {
    margin: 0 0 8px;
  }
}
</style>
