import { flowAction, type RawRecord } from "@/api/flow";
import type { Outcome } from "@/api/adapters/envelope";
import {
  buildActionForm,
  fieldValue,
  type ActionInputs
} from "@/modules/flow/actions";
import { FLOW_DOMAINS } from "@/modules/flow/config";
import type { EquipPlanRow, EquipTaskRow } from "@/api/equip";
export type EquipActionKey =
  | "submit"
  | "delete"
  | "generateTask"
  | "approve"
  | "assign";
export const EQUIP_ACTION_KEYS: EquipActionKey[] = [
  "submit",
  "delete",
  "generateTask",
  "approve",
  "assign"
];
export type EquipJudgment = "none" | "single" | "batch";
export interface EquipActionMeta {
  label: string;
  hint: string;
  judgment: EquipJudgment;
  collects: ("isSubmit" | "approveReason" | "equipManId")[];
}
export const EQUIP_ACTION_META: Record<EquipActionKey, EquipActionMeta> = {
  submit: {
    label: "提交进入审批",
    hint: "提交后进入审批流程。",
    judgment: "none",
    collects: []
  },
  delete: {
    label: "删除计划",
    hint: "删除前会先结束关联流程。",
    judgment: "none",
    collects: []
  },
  generateTask: {
    label: "生成任务单",
    hint: "按计划生成任务单，进入任务分配。",
    judgment: "single",
    collects: []
  },
  approve: {
    label: "审批",
    hint: "通过或退回都需要填写审批意见。",
    judgment: "batch",
    collects: ["isSubmit", "approveReason"]
  },
  assign: {
    label: "任务分配",
    hint: "把任务单派给选定的执行人。",
    judgment: "batch",
    collects: ["equipManId"]
  }
};
export const EQUIP_JUDGMENT_BIZ_DESC: Partial<Record<EquipActionKey, string>> =
  {
    approve: "审批设施维护计划",
    assign: "分配设施维护任务"
  };
export const EQUIP_MSG_NEED_CHECK = "请至少勾选一项！";
export const EQUIP_MSG_NOT_OWN_SINGLE = "该任务已结束，或不属于您办理！";
export const EQUIP_MSG_NEED_MAN = "请选择设施维护人员";
export const EQUIP_MSG_NEED_REASON = "请填写审批原因！";
export function equipMsgNotOwnBatch(bizDesc: string): string {
  return `您选择的${bizDesc}里面含有不属于您办理的，请检查！`;
}
const FLOW_SEGMENT: Record<EquipActionKey, string> = {
  submit: "go2SubmitEquipPlan",
  delete: "go2deleteEquipPlan",
  generateTask: "go2generateEquipTask",
  approve: "go2ApprovalEquipPlan",
  assign: "go2EquipTaskAllot"
};
export function equipActionForm(
  key: EquipActionKey,
  inputs: ActionInputs,
  batch?: ActionInputs[]
): {
  opId: string;
  path: string;
  form: Record<string, string>;
} {
  const operationId = `equip.${FLOW_SEGMENT[key]}`;
  const action = FLOW_DOMAINS.equip.actions.find(a => a.opId === operationId);
  if (!action) {
    throw new Error(`FLOW_DOMAINS.equip 缺少动作 ${operationId}`);
  }
  return {
    opId: action.opId,
    path: action.path,
    form: buildActionForm(action, FLOW_DOMAINS.equip.planIdParam, inputs, batch)
  };
}
export function equipFlowAction(
  key: EquipActionKey,
  inputs: ActionInputs,
  batch?: ActionInputs[]
): Promise<Outcome<RawRecord>> {
  const { opId, path, form } = equipActionForm(key, inputs, batch);
  return flowAction(opId, path, form);
}
export function planInputsOf(
  row: EquipPlanRow,
  extra: Partial<ActionInputs> = {}
): ActionInputs {
  return {
    planId: row.equipPlanId ?? "",
    taskRowId: "",
    flowTaskId: row.flowTaskId ?? "",
    man: "",
    approveReason: "",
    isSubmit: "",
    ...extra
  };
}
export function taskInputsOf(
  row: EquipTaskRow,
  extra: Partial<ActionInputs> = {}
): ActionInputs {
  return {
    planId: row.equipPlanId ?? "",
    taskRowId: row.equipTaskId ?? "",
    flowTaskId: row.flowTaskId ?? "",
    man: "",
    approveReason: "",
    isSubmit: "",
    ...extra
  };
}
export interface EquipPlanDraft {
  planMan: string;
  planMonth: number | "";
  planBeginTimeString: string;
  planEndTimeString: string;
  equipContent: string;
  equipCount: string;
  equipArea: string;
  equipLine: string;
  mapScope: string;
}
export const emptyEquipPlanDraft = (): EquipPlanDraft => ({
  planMan: "",
  planMonth: "",
  planBeginTimeString: "",
  planEndTimeString: "",
  equipContent: "",
  equipCount: "",
  equipArea: "",
  equipLine: "",
  mapScope: ""
});
export function equipDraftFromRow(
  row: EquipPlanRow | EquipTaskRow
): EquipPlanDraft {
  return {
    planMan: row.planMan ?? "",
    planMonth:
      typeof row.planMonth === "number" && row.planMonth >= 1
        ? row.planMonth
        : "",
    planBeginTimeString: row.planBeginTimeString ?? "",
    planEndTimeString: row.planEndTimeString ?? "",
    equipContent: row.equipContent ?? "",
    equipCount: row.equipCount ?? "",
    equipArea: row.equipArea ?? "",
    equipLine: row.equipLine ?? "",
    mapScope: row.mapScope ?? ""
  };
}
export function equipDraftFromDetail(
  record: Record<string, unknown> | null | undefined,
  fallback: EquipPlanDraft
): EquipPlanDraft {
  if (!record) return fallback;
  const month = Number(fieldValue(record, "planMonth"));
  return {
    planMan: fieldValue(record, "planMan") || fallback.planMan,
    planMonth:
      Number.isFinite(month) && month >= 1 && month <= 12
        ? month
        : fallback.planMonth,
    planBeginTimeString:
      fieldValue(record, "planBeginTimeString") || fallback.planBeginTimeString,
    planEndTimeString:
      fieldValue(record, "planEndTimeString") || fallback.planEndTimeString,
    equipContent: fieldValue(record, "equipContent") || fallback.equipContent,
    equipCount: fieldValue(record, "equipCount") || fallback.equipCount,
    equipArea: fieldValue(record, "equipArea") || fallback.equipArea,
    equipLine: fieldValue(record, "equipLine") || fallback.equipLine,
    mapScope: fieldValue(record, "mapScope") || fallback.mapScope
  };
}
export function validateEquipPlanDraft(draft: EquipPlanDraft): string[] {
  const errors: string[] = [];
  if (!draft.planMan.trim()) errors.push("请填写计划安排人员");
  if (draft.planMonth === "" || draft.planMonth < 1 || draft.planMonth > 12)
    errors.push("请选择月份（1..12）");
  if (!draft.mapScope.trim()) errors.push("请标选地图位置");
  if (
    draft.planBeginTimeString &&
    draft.planEndTimeString &&
    draft.planBeginTimeString > draft.planEndTimeString
  )
    errors.push("计划开始时间不能晚于计划结束时间");
  return errors;
}
function equipPlanFields(draft: EquipPlanDraft): Record<string, string> {
  return {
    planMan: draft.planMan.trim(),
    planMonth: String(draft.planMonth),
    planBeginTimeString: draft.planBeginTimeString,
    planEndTimeString: draft.planEndTimeString,
    planBeginTime: draft.planBeginTimeString,
    planEndTime: draft.planEndTimeString,
    equipContent: draft.equipContent,
    equipCount: draft.equipCount,
    equipArea: draft.equipArea,
    equipLine: draft.equipLine,
    mapScope: draft.mapScope
  };
}
export function toEquipCreateForm(
  draft: EquipPlanDraft,
  equipPlanId: string
): Record<string, string> {
  return { ...equipPlanFields(draft), equipPlanId };
}
export function toEquipUpdateForm(
  draft: EquipPlanDraft,
  equipPlanId: string
): Record<string, string> {
  return { ...equipPlanFields(draft), equipPlanId };
}
