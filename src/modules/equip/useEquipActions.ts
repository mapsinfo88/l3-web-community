import { computed, ref, type Ref } from "vue";
import { ElMessage } from "element-plus";
import { isFailure } from "@/api/adapters/envelope";
import { equipJudgment, equipJudgmentBatch } from "@/api/flow";
import type { ActionInputs } from "@/modules/flow/actions";
import { judgmentResult } from "@/modules/flow/actions";
import {
  EQUIP_ACTION_META,
  EQUIP_JUDGMENT_BIZ_DESC,
  EQUIP_MSG_NEED_CHECK,
  EQUIP_MSG_NOT_OWN_SINGLE,
  equipActionForm,
  equipFlowAction,
  equipMsgNotOwnBatch,
  type EquipActionKey
} from "./actions";
export interface EquipActionRow {
  equipPlanId?: string | null;
  equipTaskId?: string | null;
  flowTaskId?: string | null;
}
export interface EquipActionPayload {
  isSubmit?: string;
  approveReason?: string;
  equipManId?: string;
}
export interface EquipActionsOptions<T extends EquipActionRow> {
  toInputs: (row: T, payload?: EquipActionPayload) => ActionInputs;
  afterWrite: () => void;
}
export function useEquipActions<T extends EquipActionRow>(
  options: EquipActionsOptions<T>
) {
  const dialogVisible = ref(false);
  const busy = ref(false);
  const pendingKey = ref<EquipActionKey | null>(null);
  const pendingRows = ref<T[]>([]) as Ref<T[]>;
  const pendingForm = ref<Record<string, string>>({});
  const pendingMeta = computed(() =>
    pendingKey.value ? EQUIP_ACTION_META[pendingKey.value] : null
  );
  function startAction(key: EquipActionKey, targets: T[]): boolean {
    const meta = EQUIP_ACTION_META[key];
    if (targets.length === 0) {
      ElMessage.warning(EQUIP_MSG_NEED_CHECK);
      return false;
    }
    if (key === "generateTask" && targets.length > 1) {
      ElMessage.warning("生成任务单一次只能针对一条计划");
      return false;
    }
    if (key === "assign") {
      const noTask = targets.filter(r => !r.equipTaskId);
      if (noTask.length > 0) {
        ElMessage.warning(
          `${noTask.length} 行没有任务单主键（Equip_Task_ID），无法拼派工条目`
        );
        return false;
      }
    }
    if (meta.judgment !== "none") {
      const noFlow = targets.filter(r => !r.flowTaskId);
      if (noFlow.length > 0) {
        ElMessage.warning(
          `${noFlow.length} 行没有待办流程任务（流程已结束或尚未推进），无法${meta.label}`
        );
        return false;
      }
    }
    try {
      const batch =
        targets.length > 1 ? targets.map(r => options.toInputs(r)) : undefined;
      pendingForm.value = equipActionForm(
        key,
        options.toInputs(targets[0]),
        batch
      ).form;
    } catch (e) {
      ElMessage.error(e instanceof Error ? e.message : String(e));
      return false;
    }
    pendingKey.value = key;
    pendingRows.value = targets;
    dialogVisible.value = true;
    return true;
  }
  function refuse(message: string): false {
    ElMessage.error(message);
    return false;
  }
  const extraOf = (payload: EquipActionPayload): Partial<ActionInputs> => ({
    isSubmit: payload.isSubmit ?? "",
    approveReason: payload.approveReason ?? "",
    man: payload.equipManId ?? ""
  });
  async function confirmAction(payload: EquipActionPayload): Promise<boolean> {
    const key = pendingKey.value;
    const targets = pendingRows.value;
    if (!key || targets.length === 0) return false;
    const meta = EQUIP_ACTION_META[key];
    busy.value = true;
    try {
      const taskIds = targets.map(r => r.flowTaskId ?? "");
      if (meta.judgment !== "none") {
        const judged =
          meta.judgment === "single"
            ? await equipJudgment(taskIds[0])
            : await equipJudgmentBatch(taskIds.join(","));
        if (isFailure(judged)) return refuse(`归属判定失败：${judged.message}`);
        const verdict = judgmentResult(judged.data ?? "");
        if (verdict.state === "none")
          return refuse(
            meta.judgment === "single"
              ? EQUIP_MSG_NOT_OWN_SINGLE
              : equipMsgNotOwnBatch(EQUIP_JUDGMENT_BIZ_DESC[key] ?? meta.label)
          );
        if (verdict.state !== "own")
          return refuse(`归属判定返回未识别内容「${verdict.text}」，已中止`);
      }
      const batch =
        targets.length > 1
          ? targets.map(r => options.toInputs(r, extraOf(payload)))
          : undefined;
      const outcome = await equipFlowAction(
        key,
        options.toInputs(targets[0], extraOf(payload)),
        batch
      );
      if (isFailure(outcome))
        return refuse(`${meta.label}失败：${outcome.message}`);
      const data = outcome.data ?? {};
      if (data.result !== "success")
        return refuse(`${meta.label}失败：${data.message ?? "服务端未回成功"}`);
      ElMessage.success(String(data.message ?? `${meta.label}成功`));
      dialogVisible.value = false;
      options.afterWrite();
      return true;
    } finally {
      busy.value = false;
    }
  }
  function cancelAction() {
    dialogVisible.value = false;
    pendingKey.value = null;
    pendingRows.value = [];
    pendingForm.value = {};
  }
  return {
    dialogVisible,
    busy,
    pendingKey,
    pendingMeta,
    pendingRowCount: computed(() => pendingRows.value.length),
    pendingForm,
    startAction,
    confirmAction,
    cancelAction
  };
}
