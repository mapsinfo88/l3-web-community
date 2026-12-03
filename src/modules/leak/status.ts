import { asStatus, type LeakPlanStatus } from "./types";
import {
  registerStatusDomain,
  statusMetaOf,
  type StatusMetaEntry
} from "@/shared/workbench/status-registry";
export type LeakActionKey =
  | "save"
  | "submit"
  | "delete"
  | "approve"
  | "generateTask"
  | "assign";
export type WorkbenchMode = "plan" | "approve" | "task";
export type TagType = "success" | "info" | "warning" | "danger" | "primary";
export interface StatusMeta {
  label: string;
  tag: TagType;
}
export const LEAK_PLAN_DOMAIN = "leak-plan";
const REGISTRY_META: Record<LeakPlanStatus, StatusMetaEntry> = {
  draft: { label: "草稿", tone: "info" },
  pending: { label: "待审批", tone: "warning" },
  approved: { label: "已通过", tone: "success" },
  rejected: { label: "已驳回", tone: "danger" },
  generated: { label: "已生成任务", tone: "primary" },
  assigned: { label: "已派工", tone: "primary" },
  completed: { label: "已完成", tone: "success" },
  unfinished: { label: "未完成", tone: "warning" },
  unknown: { label: "状态未知", tone: "info" }
};
registerStatusDomain(LEAK_PLAN_DOMAIN, REGISTRY_META, {
  unknownLabel: "unknown"
});
export const LEAK_TASK_SEND_DOMAIN = "leak-task-send";
registerStatusDomain(LEAK_TASK_SEND_DOMAIN, {
  "0": { label: "未派工", tone: "info" },
  "1": { label: "已派工", tone: "success" }
});
export const LEAK_DELAY_DOMAIN = "leak-delay";
registerStatusDomain(LEAK_DELAY_DOMAIN, {
  "1": { label: "超时", tone: "danger" }
});
export const STATUS_META = Object.fromEntries(
  Object.entries(REGISTRY_META).map(([key, meta]) => [
    key,
    { label: meta.label, tag: meta.tone }
  ])
) as Record<LeakPlanStatus, StatusMeta>;
export const statusLabel = (status: unknown): string =>
  statusMetaOf(LEAK_PLAN_DOMAIN, asStatus(status)).label;
export const statusTagType = (status: unknown): TagType =>
  statusMetaOf(LEAK_PLAN_DOMAIN, asStatus(status)).tone;
export interface ActionMeta {
  label: string;
  statuses: LeakPlanStatus[];
  hint: string;
  flow: boolean;
}
export const ACTION_META: Record<LeakActionKey, ActionMeta> = {
  save: {
    label: "保存计划",
    statuses: ["draft", "rejected"],
    hint: "保存后计划回到「已申请」状态。",
    flow: false
  },
  submit: {
    label: "提交进入审批",
    statuses: ["draft", "rejected"],
    hint: "提交后进入审批流程。",
    flow: true
  },
  delete: {
    label: "删除计划",
    statuses: ["draft", "pending", "rejected"],
    hint: "删除前会先结束关联流程。",
    flow: true
  },
  approve: {
    label: "审批",
    statuses: ["pending"],
    hint: "同意或退回都需要填写审批意见。",
    flow: true
  },
  generateTask: {
    label: "生成任务单",
    statuses: ["approved"],
    hint: "按计划生成任务单，进入任务分配。",
    flow: true
  },
  assign: {
    label: "派工到人",
    statuses: ["generated"],
    hint: "把任务单派给选定的执行人。",
    flow: true
  }
};
export const LEAK_ACTION_KEYS = Object.keys(ACTION_META) as LeakActionKey[];
export function availableActions(status: unknown): LeakActionKey[] {
  const s = asStatus(status);
  return LEAK_ACTION_KEYS.filter(key => ACTION_META[key].statuses.includes(s));
}
export const PRIMARY_BY_MODE: Record<WorkbenchMode, LeakActionKey[]> = {
  plan: ["save", "submit"],
  approve: ["approve"],
  task: ["generateTask", "assign"]
};
export const isPrimaryAction = (
  mode: WorkbenchMode,
  key: LeakActionKey
): boolean => PRIMARY_BY_MODE[mode].includes(key);
