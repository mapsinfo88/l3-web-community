import { ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { isFailure } from "@/api/adapters/envelope";
import { routingJudgment, routingJudgmentBatch } from "@/api/flow";
import type { ActionInputs } from "@/modules/flow/actions";
import {
  routingActionForm,
  routingFlowAction,
  routingPlanCreate,
  type RoutingFlowActionKey
} from "./api";
import { ACTION_META, availableActions, statusLabel } from "./status";
import type { RoutingActionKey } from "./status";
import {
  emptyPlanCreateDraft,
  toCreateForm,
  validatePlanCreate,
  type RoutingPlanCreateDraft,
  type RoutingPlanListItem
} from "./types";
export function usePlanActions(options: {
  loadList: () => Promise<void>;
  clearSelection?: () => void;
}) {
  const { loadList, clearSelection } = options;
  const busy = ref(false);
  function actionInputs(
    row: RoutingPlanListItem,
    extra: Partial<ActionInputs> = {}
  ): ActionInputs {
    return {
      planId: row.routingPlanId,
      taskRowId: "",
      flowTaskId: row.flowTaskId ?? "",
      man: "",
      approveReason: "",
      isSubmit: "",
      ...extra
    };
  }
  async function startAction(
    key: RoutingActionKey,
    rowsArg: RoutingPlanListItem | RoutingPlanListItem[]
  ) {
    const selected = Array.isArray(rowsArg) ? rowsArg : [rowsArg];
    if (selected.length === 0) {
      ElMessage.info("先在列表里选中计划");
      return;
    }
    if (key === "save") {
      ElMessage.info("修改请在列表里点该行的「修改」，就地编辑后保存");
      return;
    }
    const allowed = selected.filter(row =>
      availableActions(row.status).includes(key)
    );
    const skippedStatus = selected.length - allowed.length;
    if (skippedStatus > 0) {
      ElMessage.warning(
        `${skippedStatus} 条计划当前状态不允许${ACTION_META[key].label}，已跳过`
      );
    }
    const rows = allowed.filter(row => !!row.flowTaskId);
    const skippedNoTask = allowed.length - rows.length;
    if (skippedNoTask > 0) {
      ElMessage.warning(`${skippedNoTask} 条计划没有待办流程任务，已跳过`);
    }
    if (rows.length === 0) {
      if (selected.length === 1) {
        const row = selected[0];
        if (!availableActions(row.status).includes(key)) {
          ElMessage.warning(
            `当前状态「${statusLabel(row.status)}」不允许${ACTION_META[key].label}`
          );
        } else {
          ElMessage.warning(
            "这条计划没有待办流程任务（流程已结束或未推流程），无法" +
              ACTION_META[key].label
          );
        }
      } else {
        ElMessage.warning(
          `所选计划均无法${ACTION_META[key].label}（状态不允许或缺少待办任务）`
        );
      }
      return;
    }
    await confirmFlowAction(key, rows);
  }
  async function confirmFlowAction(
    key: RoutingFlowActionKey,
    rows: RoutingPlanListItem[]
  ) {
    const inputs = rows.map(row => actionInputs(row));
    const batch = inputs.length > 1 ? inputs : undefined;
    let preview = "";
    try {
      const { form: payload } = routingActionForm(key, inputs[0], batch);
      preview = new URLSearchParams(payload).toString();
    } catch (e) {
      ElMessage.error(e instanceof Error ? e.message : String(e));
      return;
    }
    const scope =
      rows.length > 1
        ? `将对 ${rows.length} 条计划执行「${ACTION_META[key].label}」：\n` +
          rows.map(r => `  - ${r.routingPlanId}`).join("\n")
        : `将对计划 ${rows[0].routingPlanId} 执行「${ACTION_META[key].label}」`;
    try {
      await ElMessageBox.confirm(
        `这是写操作：${scope}。\n\n` +
          `接口：${ACTION_META[key].hint}\n\n将要 POST 的表单串：\n${preview}`,
        `确认${ACTION_META[key].label}`,
        {
          type: "warning",
          confirmButtonText: `确认${ACTION_META[key].label}`,
          cancelButtonText: "取消",
          dangerouslyUseHTMLString: false,
          customClass: "routing-batch-confirm"
        }
      );
    } catch {
      return;
    }
    busy.value = true;
    try {
      const taskIdsStr = inputs.map(i => i.flowTaskId).join(",");
      const judged =
        rows.length > 1
          ? await routingJudgmentBatch(taskIdsStr)
          : await routingJudgment(inputs[0].flowTaskId);
      if (isFailure(judged)) {
        ElMessage.error(`归属判定失败：${judged.message}`);
        return;
      }
      if ((judged.data ?? "").trim() !== "1") {
        ElMessage.error(
          rows.length > 1
            ? "批量归属判定未通过：有任务已不存在或已被他人办理，请刷新列表后重试"
            : "归属判定未通过（-1）：流程任务已不存在，可能已被其他人办理；请刷新列表后重试"
        );
        return;
      }
      const outcome = await routingFlowAction(key, inputs[0], batch);
      if (isFailure(outcome)) {
        ElMessage.error(`${ACTION_META[key].label}失败：${outcome.message}`);
        return;
      }
      const result = String(outcome.data?.result ?? "");
      const message = String(outcome.data?.message ?? "");
      if (result === "success") {
        ElMessage.success(
          message ||
            `${ACTION_META[key].label}成功${rows.length > 1 ? `（${rows.length} 条）` : ""}`
        );
        if (rows.length > 1) clearSelection?.();
        await loadList();
      } else {
        ElMessage.error(
          message || `${ACTION_META[key].label}失败（服务未给出原因）`
        );
      }
    } finally {
      busy.value = false;
    }
  }
  const createVisible = ref(false);
  const createBusy = ref(false);
  const createDraft = ref<RoutingPlanCreateDraft>(emptyPlanCreateDraft());
  const createErrors = ref<string[]>([]);
  function openCreate() {
    createDraft.value = emptyPlanCreateDraft();
    createErrors.value = [];
    createVisible.value = true;
  }
  async function submitCreate(draft: RoutingPlanCreateDraft) {
    createDraft.value = draft;
    const errs = validatePlanCreate(draft);
    createErrors.value = errs;
    if (errs.length > 0) return;
    const planId = crypto.randomUUID();
    const payload = toCreateForm(draft, planId);
    const preview = new URLSearchParams(payload).toString();
    try {
      await ElMessageBox.confirm(
        "这是写操作：将新增巡检计划并启动审批流程（新增后为草稿，" +
          "需再「提交进入审批」）。\n\n将要 POST 的表单串：\n" +
          preview,
        "确认新增计划",
        {
          type: "warning",
          confirmButtonText: "确定生成",
          cancelButtonText: "取消"
        }
      );
    } catch {
      return;
    }
    createBusy.value = true;
    try {
      const outcome = await routingPlanCreate(payload);
      if (isFailure(outcome)) {
        ElMessage.error(`新增计划失败：${outcome.message}`);
        return;
      }
      const data = (outcome.data ?? {}) as Record<string, unknown>;
      if (String(data.result ?? "") !== "success") {
        ElMessage.error(
          String(data.message || "新增计划失败（服务未给出原因）")
        );
        return;
      }
      ElMessage.success(String(data.message || "添加巡检计划信息成功！"));
      createVisible.value = false;
      await loadList();
    } finally {
      createBusy.value = false;
    }
  }
  return {
    busy,
    startAction,
    createVisible,
    createBusy,
    createDraft,
    createErrors,
    openCreate,
    submitCreate
  };
}
