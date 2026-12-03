<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { showValue } from "@/shared/workbench/display";
import { availableActions, type RoutingActionKey } from "./status";
import {
  approveIconOf,
  execStatusView,
  planDateText,
  planEditBlockReason,
  planTypeText,
  routeGapText,
  routeLabel,
  routeToneOf,
  planColumnsForWidth,
  PLAN_COLUMNS_TOTAL_WIDTH
} from "./config";
import { ROUTING_TYPES, type RoutingPlanListItem } from "./types";
import { usePlanList } from "./usePlanList";
import { usePlanActions } from "./usePlanActions";
import { usePlanRowEdit } from "./usePlanRowEdit";
import { routingPlanDetail, routingPlanSaveLine } from "./api";
import { isFailure } from "@/api/adapters/envelope";
import RouteDrawDialog from "./RouteDrawDialog.vue";
import PlanCreateDialog from "./PlanCreateDialog.vue";
import IconCircleCheck from "~icons/ri/checkbox-circle-line";
import IconCircleClose from "~icons/ri/close-circle-line";
import IconClock from "~icons/ri/time-line";
import IconDelete from "~icons/ri/delete-bin-line";
import IconEdit from "~icons/ri/edit-line";
import IconInfoFilled from "~icons/ri/information-line";
import IconLocation from "~icons/ri/map-pin-2-line";
import IconPlus from "~icons/ri/add-line";
import IconPromotion from "~icons/ri/send-plane-2-line";
import IconSearch from "~icons/ri/search-line";
import IconTickets from "~icons/ri/file-list-3-line";
import type { ExecStatusView } from "./config";
const EXEC_STATUS_ICONS: Record<ExecStatusView["icon"], Component> = {
  draft: IconEdit,
  pending: IconClock,
  approved: IconCircleCheck,
  generated: IconTickets,
  rejected: IconCircleClose
};
defineOptions({ name: "RoutingPlanWorkbench" });
const tableHostRef = ref<HTMLElement | null>(null);
const tableHostWidth = ref(PLAN_COLUMNS_TOTAL_WIDTH);
let tableResizeObserver: ResizeObserver | undefined;
let onWindowResize: (() => void) | undefined;
function syncTableWidth(measuredWidth: number) {
  tableHostWidth.value =
    Number.isFinite(measuredWidth) && measuredWidth > 0
      ? Math.floor(measuredWidth)
      : PLAN_COLUMNS_TOTAL_WIDTH;
}
const displayColumns = computed(() =>
  planColumnsForWidth(tableHostWidth.value)
);
const {
  filters,
  rows,
  selectedRows,
  page,
  listView,
  loading,
  inspectorOptions,
  tableEmptyText,
  loadList,
  loadInspectors,
  search,
  onPageChange,
  onSizeChange,
  abort: abortList
} = usePlanList();
const {
  busy,
  startAction,
  createVisible,
  createBusy,
  createErrors,
  openCreate,
  submitCreate
} = usePlanActions({
  loadList,
  clearSelection: () => {
    selectedRows.value = [];
  }
});
const {
  editingId,
  editDraft,
  editLoadingId,
  editBusy,
  isEditing,
  startEdit,
  cancelEdit,
  saveEdit
} = usePlanRowEdit({ loadList });
onMounted(() => {
  void loadInspectors();
  void loadList();
  const host = tableHostRef.value;
  if (!host) return;
  if (typeof ResizeObserver !== "undefined") {
    syncTableWidth(host.clientWidth - 2);
    tableResizeObserver = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) syncTableWidth(entry.contentRect.width - 2);
    });
    tableResizeObserver.observe(host);
  } else {
    syncTableWidth(host.clientWidth - 2);
    onWindowResize = () => syncTableWidth(host.clientWidth - 2);
    window.addEventListener("resize", onWindowResize);
  }
});
const PLAN_TYPE_OPTIONS = ROUTING_TYPES.map(t => ({
  value: t.value,
  label: planTypeText(t.value)
}));
function genTaskEnabled(row: RoutingPlanListItem): boolean {
  return availableActions(row.status).includes("generateTask");
}
const deleteEnabled = computed(() =>
  selectedRows.value.some(row =>
    availableActions(row.status).includes("delete")
  )
);
function actOnRow(key: RoutingActionKey, row: RoutingPlanListItem) {
  void startAction(key, row);
}
function requestEdit() {
  if (selectedRows.value.length === 0) {
    ElMessage.info("先勾选一条要修改的计划");
    return;
  }
  if (selectedRows.value.length > 1) {
    ElMessage.warning("修改一次只能改一条，已取第一行");
  }
  void startEdit(selectedRows.value[0]);
}
function actOnSelection(key: RoutingActionKey) {
  if (key === "save") {
    requestEdit();
    return;
  }
  void startAction(key, selectedRows.value);
}
function onSelectionChange(rows: RoutingPlanListItem[]) {
  selectedRows.value = rows;
}
function onSearch() {
  cancelEdit();
  void search();
}
function onPageTurn(value: number) {
  cancelEdit();
  onPageChange(value);
}
function onPageSize(value: number) {
  cancelEdit();
  onSizeChange(value);
}
function planRowClass(data: { row: RoutingPlanListItem }): string {
  return isEditing(data.row.routingPlanId) ? "plan-row--editing" : "";
}
const routeDialogVisible = ref(false);
const routeDialogPlanId = ref("");
const routeDialogText = ref("");
const routeDialogScope = ref<string | null>(null);
const routeLoading = ref(false);
async function openRouteDialog(row: RoutingPlanListItem) {
  routeDialogPlanId.value = row.routingPlanId;
  routeDialogText.value = row.routingLine ?? "";
  routeDialogScope.value = null;
  routeLoading.value = true;
  const outcome = await routingPlanDetail(row.routingPlanId);
  routeLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.warning("未能加载已有路线，将从空白开始绘制");
  } else {
    const detail = (outcome.data ?? {}) as Record<string, unknown>;
    routeDialogScope.value =
      typeof detail.mapScope === "string" ? detail.mapScope : null;
    if (typeof detail.routingLine === "string" && detail.routingLine)
      routeDialogText.value = detail.routingLine;
  }
  routeDialogVisible.value = true;
}
async function saveRoute(payload: { text: string; mapScopeJson: string }) {
  routeLoading.value = true;
  const outcome = await routingPlanSaveLine(
    routeDialogPlanId.value,
    payload.text,
    payload.mapScopeJson
  );
  routeLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(`路线保存失败：${outcome.message}`);
    return;
  }
  ElMessage.success("巡检路线已保存");
  routeDialogVisible.value = false;
  void loadList();
}
onBeforeUnmount(() => {
  abortList();
  tableResizeObserver?.disconnect();
  if (onWindowResize) window.removeEventListener("resize", onWindowResize);
});
</script>

<template>
  <div class="wb-page l3-page l3-controls">
    <WorkbenchHead title="巡检计划" />

    <div class="wb-toolbar">
      <label class="wb-toolbar__field">
        <span>巡检人员</span>
        <el-input
          v-model="filters.routingMan"
          clearable
          placeholder="输入姓名"
          style="width: 180px"
          @keyup.enter="onSearch"
        />
      </label>
      <el-button
        :icon="IconSearch"
        :loading="loading"
        type="primary"
        @click="onSearch"
      >
        查询
      </el-button>
      <el-button :icon="IconPlus" type="primary" @click="openCreate">
        添加
      </el-button>
      <el-button :icon="IconEdit" @click="actOnSelection('save')">
        修改
      </el-button>
      <el-button
        :icon="IconDelete"
        :disabled="selectedRows.length > 0 && !deleteEnabled"
        @click="actOnSelection('delete')"
      >
        删除
      </el-button>
      <el-button
        :icon="IconPromotion"
        type="primary"
        @click="actOnSelection('submit')"
      >
        提交
      </el-button>
    </div>

    <div class="plan-legend">
      <span class="plan-legend__item">
        <i class="plan-legend__dot plan-legend__dot--primary" />折线+说明齐全
      </span>
      <span class="plan-legend__item">
        <i
          class="plan-legend__dot plan-legend__dot--warning"
        />只画了折线，缺说明
      </span>
      <span class="plan-legend__item">
        <i class="plan-legend__dot plan-legend__dot--danger" />没画折线
      </span>
    </div>

    <div ref="tableHostRef" class="plan-table-host">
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
          row-key="routingPlanId"
          :row-class-name="planRowClass"
          stripe
          @selection-change="onSelectionChange"
        >
          <el-table-column
            v-for="col in displayColumns"
            :key="col.key"
            :fixed="col.fixed"
            :label="col.label"
            :min-width="col.minWidth"
            :show-overflow-tooltip="col.showOverflowTooltip && !editingId"
            :width="col.width"
          >
            <template v-if="col.kind === 'selection'" #header>
              <el-checkbox
                :model-value="
                  selectedRows.length === rows.length && rows.length > 0
                "
                :indeterminate="
                  selectedRows.length > 0 && selectedRows.length < rows.length
                "
                @change="(v: boolean) => onSelectionChange(v ? [...rows] : [])"
              />
            </template>
            <template #default="{ row }">
              <template v-if="col.kind === 'selection'">
                <el-checkbox
                  :model-value="
                    selectedRows.some(
                      r => r.routingPlanId === row.routingPlanId
                    )
                  "
                  @change="
                    (v: boolean) =>
                      onSelectionChange(
                        v
                          ? [...selectedRows, row]
                          : selectedRows.filter(
                              r => r.routingPlanId !== row.routingPlanId
                            )
                      )
                  "
                />
              </template>
              <template v-else-if="col.kind === 'text'">
                <el-select
                  v-if="
                    isEditing(row.routingPlanId) && col.prop === 'routingMan'
                  "
                  v-model="editDraft.routingMan"
                  allow-create
                  default-first-option
                  filterable
                  placeholder="选择或输入姓名"
                  size="small"
                  style="width: 100%"
                >
                  <el-option
                    v-for="o in inspectorOptions"
                    :key="o.value"
                    :label="o.label"
                    :value="o.value"
                  />
                </el-select>
                <span
                  v-else
                  class="plan-cell-ellipsis"
                  :title="showValue(row[col.prop ?? col.key])"
                  >{{ showValue(row[col.prop ?? col.key]) }}</span
                >
              </template>
              <template v-else-if="col.kind === 'planType'">
                <el-select
                  v-if="isEditing(row.routingPlanId)"
                  v-model="editDraft.routingType"
                  size="small"
                  style="width: 100%"
                >
                  <el-option
                    v-for="t in PLAN_TYPE_OPTIONS"
                    :key="t.value"
                    :label="t.label"
                    :value="t.value"
                  />
                </el-select>
                <span v-else>{{ planTypeText(row.routingType) }}</span>
              </template>
              <template v-else-if="col.kind === 'planDate'">
                <el-date-picker
                  v-if="
                    isEditing(row.routingPlanId) && col.prop === 'planBeginTime'
                  "
                  v-model="editDraft.planBeginTimeString"
                  format="YYYY-MM-DD HH:mm"
                  placeholder="开始时间"
                  size="small"
                  style="width: 100%"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                />
                <el-date-picker
                  v-else-if="
                    isEditing(row.routingPlanId) && col.prop === 'planEndTime'
                  "
                  v-model="editDraft.planEndTimeString"
                  format="YYYY-MM-DD HH:mm"
                  placeholder="结束时间"
                  size="small"
                  style="width: 100%"
                  type="datetime"
                  value-format="YYYY-MM-DD HH:mm:ss"
                />
                <span v-else>{{ planDateText(row[col.prop ?? col.key]) }}</span>
              </template>
              <template v-else-if="col.kind === 'approveIcon'">
                <el-tooltip
                  :content="
                    approveIconOf(row.status) === 'pass' ? '已审批' : '未审批'
                  "
                  placement="top"
                >
                  <IconCircleCheck
                    v-if="approveIconOf(row.status) === 'pass'"
                    class="plan-icon plan-icon--pass"
                  />
                  <IconInfoFilled v-else class="plan-icon plan-icon--info" />
                </el-tooltip>
              </template>
              <template v-else-if="col.kind === 'route'">
                <div
                  v-if="isEditing(row.routingPlanId)"
                  class="plan-edit-stack"
                >
                  <el-input
                    v-model="editDraft.routingArea"
                    :title="editDraft.routingArea || '未填巡检区域'"
                    maxlength="100"
                    placeholder="区域（选填）"
                    size="small"
                  />
                  <el-input
                    v-model="editDraft.routingLine"
                    :title="editDraft.routingLine || '未填巡检路线'"
                    maxlength="100"
                    placeholder="路线名称"
                    size="small"
                  />
                </div>

                <el-tooltip
                  v-else
                  :disabled="!routeGapText(row)"
                  :content="routeGapText(row)"
                  placement="top"
                >
                  <el-button
                    class="plan-route-btn"
                    link
                    :type="routeToneOf(row)"
                    :loading="
                      routeLoading && routeDialogPlanId === row.routingPlanId
                    "
                    @click="openRouteDialog(row)"
                  >
                    <IconLocation class="plan-icon plan-icon--route" />
                    {{ routeLabel(row) }}
                  </el-button>
                </el-tooltip>
              </template>
              <template v-else-if="col.kind === 'execStatus'">
                <span
                  class="plan-exec-tag"
                  :class="`plan-exec-tag--${execStatusView(row.status).tone}`"
                >
                  <component
                    :is="EXEC_STATUS_ICONS[execStatusView(row.status).icon]"
                    class="plan-exec-tag__icon"
                  />
                  <span class="plan-exec-tag__text">{{
                    execStatusView(row.status).label
                  }}</span>
                </span>
              </template>
              <template v-else-if="col.kind === 'genTask'">
                <el-tooltip
                  v-if="genTaskEnabled(row)"
                  content="按 R_3/R_5 生成 3/5 条巡检任务单"
                  placement="top"
                >
                  <el-button
                    :icon="IconTickets"
                    link
                    type="primary"
                    @click="actOnRow('generateTask', row)"
                  >
                    生成
                  </el-button>
                </el-tooltip>
                <span v-else class="plan-muted">—</span>
              </template>
              <template v-else-if="col.kind === 'ops'">
                <template v-if="isEditing(row.routingPlanId)">
                  <el-button
                    :loading="editBusy"
                    link
                    type="primary"
                    @click="saveEdit"
                  >
                    保存
                  </el-button>
                  <el-button :disabled="editBusy" link @click="cancelEdit">
                    取消
                  </el-button>
                </template>

                <el-tooltip
                  v-else
                  :content="planEditBlockReason(row.status)"
                  :disabled="!planEditBlockReason(row.status)"
                  placement="left"
                >
                  <span>
                    <el-button
                      :disabled="!!planEditBlockReason(row.status)"
                      :loading="editLoadingId === row.routingPlanId"
                      link
                      type="primary"
                      @click="startEdit(row)"
                    >
                      修改
                    </el-button>
                  </span>
                </el-tooltip>
              </template>
            </template>
          </el-table-column>
        </el-table>
      </L3State>
    </div>

    <PagerBar
      :page-no="page.pageNo"
      :page-size="page.pageSize"
      :page-sizes="[10, 20, 50, 100]"
      :total="page.total"
      layout="total, sizes, prev, pager, next, jumper"
      @current-change="onPageTurn"
      @size-change="onPageSize"
    />

    <PlanCreateDialog
      v-model="createVisible"
      :busy="createBusy"
      :errors="createErrors"
      :inspector-options="inspectorOptions"
      @submit="submitCreate"
    />

    <RouteDrawDialog
      v-model:visible="routeDialogVisible"
      :plan-id="routeDialogPlanId"
      :initial-text="routeDialogText"
      :initial-scope="routeDialogScope"
      @save="saveRoute"
    />
  </div>
</template>

<style lang="scss">
.routing-batch-confirm {
  .el-message-box__message {
    max-height: 50vh;
    overflow-y: auto;
    white-space: pre-wrap;
    word-break: break-all;
  }
}
</style>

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

.plan-table-host {
  width: 100%;
  min-width: 0;
}

.plan-icon {
  font-size: 16px;
  vertical-align: middle;

  &--pass {
    color: var(--el-color-success);
  }
  &--info {
    color: var(--el-text-color-placeholder);
  }
  &--route {
    margin-right: 4px;
    color: inherit;
  }
}

.plan-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: center;
  justify-content: flex-end;
  padding: 0 4px 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &__item {
    display: inline-flex;
    gap: 5px;
    align-items: center;
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;

    &--primary {
      background: var(--el-color-primary);
    }

    &--warning {
      background: var(--el-color-warning);
    }

    &--danger {
      background: var(--el-color-danger);
    }
  }
}

.plan-route-btn {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  height: auto;
  padding: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.plan-muted {
  color: var(--el-text-color-placeholder);
}

.plan-cell-ellipsis {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.plan-edit-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

:deep(.el-table__body tr.el-table__row.plan-row--editing) {
  > td.el-table__cell {
    background-color: var(--el-fill-color-light);
  }

  > td.el-table__cell:first-child {
    box-shadow: inset 3px 0 0 var(--el-color-primary);
  }
}

:deep(.el-table__row.plan-row--editing .el-input__inner) {
  font-size: 12px;
}

:deep(.el-table__row.plan-row--editing .el-date-editor .el-input__prefix) {
  display: none;
}

:deep(.el-table__row.plan-row--editing .el-date-editor .el-input__wrapper) {
  padding-inline: 4px;
}

:deep(.el-table__row.plan-row--editing .el-date-editor .el-input__inner) {
  font-size: 11px;
}

.plan-exec-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
  white-space: nowrap;
  padding: 0 7px;
  height: 24px;
  border-radius: 4px;
  border: 1px solid transparent;
  font-size: 12px;
  line-height: 22px;

  &__icon {
    flex: 0 0 auto;
    display: inline-block;
    width: 12px;
    height: 12px;
    font-size: 12px;
    vertical-align: middle;
  }

  &__text {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  &--success {
    color: var(--el-color-success);
    background: var(--el-color-success-light-9);
    border-color: var(--el-color-success-light-5);
  }
  &--primary {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary-light-5);
  }
  &--warning {
    color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
    border-color: var(--el-color-warning-light-5);
  }
  &--danger {
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    border-color: var(--el-color-danger-light-5);
  }
  &--info {
    color: var(--el-color-info);
    background: var(--el-color-info-light-9);
    border-color: var(--el-color-info-light-5);
  }
}
</style>
