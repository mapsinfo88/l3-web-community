import { computed, ref, type Ref } from "vue";
import { ElMessage } from "element-plus";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { leakJudgmentBatch } from "@/api/flow";
import type { ActionInputs } from "@/modules/flow/actions";
import {
  leakActionForm,
  leakFlowAction,
  leakPlanCreate,
  leakPlanDetail,
  leakPlanTasks,
  leakPlanUpdate,
  leakPlans,
  type LeakFlowActionKey
} from "./api";
import { ACTION_META, availableActions, type LeakActionKey } from "./status";
import { LEAK_BATCH_ACTIONS, leakTasksEmptyText } from "./config";
import { useLeakPlanStore } from "./useLeakPlanStore";
import {
  emptyLeakCreateDraft,
  normalizeDetail,
  toCreateForm,
  toEditDraft,
  toUpdateForm,
  validateLeakCreate,
  type LeakPlanCreateDraft,
  type LeakPlanListItem,
  type LeakTaskItem
} from "./types";
export function useLeakDetail(options: {
  loadList: () => Promise<void>;
  rows: Ref<LeakPlanListItem[]>;
  checkedRows: Ref<LeakPlanListItem[]>;
  clearChecked: () => void;
}) {
  const { loadList, rows, checkedRows, clearChecked } = options;
  const store = useLeakPlanStore();
  const tasksView = ref<StateView>(loadingView());
  const selectedRow = ref<LeakPlanListItem | null>(null);
  const detailTasks = ref<LeakTaskItem[]>([]);
  const selectedTaskId = ref("");
  const tasksVisible = ref(false);
  let tasksCtl: AbortController | null = null;
  const tasksEmptyText = computed(() =>
    leakTasksEmptyText(selectedRow.value?.status)
  );
  async function loadTasks(id: string) {
    tasksCtl?.abort();
    tasksCtl = new AbortController();
    tasksView.value = loadingView();
    const outcome = await leakPlanTasks(id, tasksCtl.signal);
    if (isFailure(outcome)) {
      detailTasks.value = [];
      tasksView.value = toStateView(outcome);
      return;
    }
    detailTasks.value = outcome.data.dataList;
    if (detailTasks.value.length === 1) {
      selectedTaskId.value = detailTasks.value[0].leakTaskId;
    }
    tasksView.value = toStateView(outcome, detailTasks.value.length === 0);
  }
  function selectRow(row: LeakPlanListItem) {
    selectedRow.value = row;
    store.select(row.leakPlanId);
  }
  async function openTasks(row: LeakPlanListItem) {
    selectRow(row);
    detailTasks.value = [];
    selectedTaskId.value = "";
    tasksView.value = loadingView();
    tasksVisible.value = true;
    await loadTasks(row.leakPlanId);
  }
  async function refreshSelected() {
    const id = selectedRow.value?.leakPlanId;
    if (!id) return;
    const outcome = await leakPlans({
      planMonth: "",
      deptId: "",
      userId: "",
      status: "",
      keyword: id,
      pageNo: 1,
      pageSize: 5
    });
    if (!isFailure(outcome)) {
      const fresh = outcome.data.dataList.find(r => r.leakPlanId === id);
      if (fresh) selectedRow.value = fresh;
    }
    if (tasksVisible.value) void loadTasks(id);
  }
  const batchAvailable = computed<LeakActionKey[]>(() =>
    checkedRows.value.length === 0
      ? []
      : LEAK_BATCH_ACTIONS.filter(key =>
          checkedRows.value.every(r => availableActions(r.status).includes(key))
        )
  );
  const dialogVisible = ref(false);
  const pendingKey = ref<LeakActionKey | null>(null);
  const pendingRows = ref<LeakPlanListItem[]>([]);
  const pendingPreview = ref("");
  const busy = ref(false);
  function actionInputs(
    row: LeakPlanListItem,
    extra: {
      isSubmit?: string;
      approveReason?: string;
      leakManId?: string;
    } = {}
  ): ActionInputs {
    return {
      planId: row.leakPlanId,
      taskRowId: selectedTaskId.value,
      flowTaskId: row.flowTaskId ?? "",
      man: extra.leakManId ?? "",
      approveReason: extra.approveReason ?? "",
      isSubmit: extra.isSubmit ?? ""
    };
  }
  function targetRows(scope: "selected" | "checked"): LeakPlanListItem[] {
    if (scope === "checked") return checkedRows.value;
    return selectedRow.value ? [selectedRow.value] : [];
  }
  function startAction(
    key: LeakActionKey,
    scope: "selected" | "checked" = "selected"
  ) {
    if (key === "save") {
      const row = targetRows(scope)[0];
      if (!row) {
        ElMessage.info("先在列表里勾选一条计划，再点「修改」");
        return;
      }
      void openEdit(row);
      return;
    }
    const targets = targetRows(scope);
    if (targets.length === 0) {
      ElMessage.info("先在列表里点开一条计划，或勾选要处理的行");
      return;
    }
    if (key === "assign") {
      if (!selectedTaskId.value) {
        ElMessage.info(
          "派工要先在「任务单」弹窗里选一条任务单（没有任务单时先生成任务单）"
        );
        return;
      }
      if (detailTasks.value.length === 0) {
        ElMessage.info("该计划还没有任务单，请先「生成任务单」");
        return;
      }
    }
    const missing = targets.filter(r => !r.flowTaskId);
    if (missing.length > 0) {
      ElMessage.warning(
        `${missing.length} 条计划没有待办流程任务（流程已结束或未推流程），无法${ACTION_META[key].label}`
      );
      return;
    }
    try {
      const { form: previewForm } = leakActionForm(
        key as LeakFlowActionKey,
        actionInputs(targets[0]),
        targets.length > 1 ? targets.map(r => actionInputs(r)) : undefined
      );
      pendingPreview.value = new URLSearchParams(previewForm).toString();
    } catch (e) {
      ElMessage.error(e instanceof Error ? e.message : String(e));
      return;
    }
    pendingKey.value = key;
    pendingRows.value = targets;
    dialogVisible.value = true;
  }
  async function confirmAction(payload: {
    isSubmit?: string;
    approveReason?: string;
    leakManId?: string;
  }) {
    const key = pendingKey.value as LeakFlowActionKey | null;
    const targets = pendingRows.value;
    if (!key || targets.length === 0) return;
    busy.value = true;
    try {
      const taskIds = targets.map(r => r.flowTaskId as string).join(",");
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
      const inputs = actionInputs(targets[0], payload);
      const batch =
        targets.length > 1
          ? targets.map(r => actionInputs(r, payload))
          : undefined;
      const outcome = await leakFlowAction(key, inputs, batch);
      if (isFailure(outcome)) {
        ElMessage.error(`${ACTION_META[key].label}失败：${outcome.message}`);
        return;
      }
      const result = String(outcome.data?.result ?? "");
      const message = String(outcome.data?.message ?? "");
      if (result === "success") {
        ElMessage.success(message || `${ACTION_META[key].label}成功`);
        dialogVisible.value = false;
        await loadList();
        if (key === "delete") {
          clearChecked();
          const removed = new Set(targets.map(r => r.leakPlanId));
          if (selectedRow.value && removed.has(selectedRow.value.leakPlanId)) {
            resetForMode();
          }
        } else {
          await refreshSelected();
        }
      } else {
        ElMessage.error(
          message || `${ACTION_META[key].label}失败（服务未给出原因）`
        );
      }
    } finally {
      busy.value = false;
    }
  }
  function onTaskSelect(task: LeakTaskItem) {
    selectedTaskId.value = task.leakTaskId;
  }
  const editVisible = ref(false);
  const editInitial = ref<LeakPlanCreateDraft | null>(null);
  const editErrors = ref<string[]>([]);
  const editSubmitting = ref(false);
  const editTargetId = ref("");
  async function openEdit(row: LeakPlanListItem) {
    editTargetId.value = row.leakPlanId;
    editErrors.value = [];
    editInitial.value = toEditDraft(row);
    const outcome = await leakPlanDetail(row.leakPlanId);
    if (!isFailure(outcome) && outcome.data) {
      const detail = normalizeDetail(outcome.data, row.leakPlanId);
      const month = Number(detail.planMonth);
      editInitial.value = toEditDraft({
        planMan: detail.planMan,
        planMonth:
          Number.isFinite(month) && month >= 1 && month <= 12 ? month : null,
        planBeginTimeString: detail.planBeginTimeString,
        planEndTimeString: detail.planEndTimeString,
        leakArea: detail.leakArea,
        leakLine: detail.leakLine,
        leakTarget: detail.leakTarget,
        leakContent: detail.leakContent,
        mapScope: detail.mapScope
      });
    }
    editVisible.value = true;
  }
  async function submitEdit(draft: LeakPlanCreateDraft) {
    editErrors.value = validateLeakCreate(draft);
    if (editErrors.value.length > 0) return;
    editSubmitting.value = true;
    try {
      const outcome = await leakPlanUpdate(
        toUpdateForm(draft, editTargetId.value)
      );
      if (isFailure(outcome)) {
        ElMessage.error(`修改测漏计划失败：${outcome.message}`);
        return;
      }
      const text = String(outcome.data ?? "");
      if (text && !text.includes("成功")) {
        ElMessage.error(`修改测漏计划失败：${text}`);
        return;
      }
      ElMessage.success(text || "修改成功");
      editVisible.value = false;
      await loadList();
      await refreshSelected();
    } finally {
      editSubmitting.value = false;
    }
  }
  const createVisible = ref(false);
  const createSubmitting = ref(false);
  const createDraft = ref<LeakPlanCreateDraft>(emptyLeakCreateDraft());
  const createErrors = ref<string[]>([]);
  function openCreate() {
    createDraft.value = emptyLeakCreateDraft();
    createErrors.value = [];
    createVisible.value = true;
  }
  async function submitCreate(draft: LeakPlanCreateDraft) {
    createDraft.value = draft;
    createErrors.value = validateLeakCreate(draft);
    if (createErrors.value.length > 0) return;
    createSubmitting.value = true;
    try {
      const leakPlanId = crypto.randomUUID();
      const outcome = await leakPlanCreate(toCreateForm(draft, leakPlanId));
      if (isFailure(outcome)) {
        ElMessage.error(`新建测漏计划失败：${outcome.message}`);
        return;
      }
      ElMessage.success("测漏计划已创建（草稿，可继续提交审批）");
      createVisible.value = false;
      await loadList();
      const row = rows.value.find(r => r.leakPlanId === leakPlanId);
      if (row) selectRow(row);
    } finally {
      createSubmitting.value = false;
    }
  }
  function resetForMode() {
    selectedRow.value = null;
    tasksVisible.value = false;
    detailTasks.value = [];
    selectedTaskId.value = "";
  }
  function abort() {
    tasksCtl?.abort();
  }
  return {
    tasksView,
    tasksVisible,
    selectedRow,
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
    createDraft,
    createErrors,
    openCreate,
    submitCreate,
    selectRow,
    openTasks,
    resetForMode,
    abort
  };
}
