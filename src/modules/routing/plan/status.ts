import { asStatus, type RoutingPlanStatus } from "./types";
import {
  registerStatusDomain,
  statusMetaOf,
  type StatusMetaEntry
} from "@/shared/workbench/status-registry";
export type RoutingActionKey = "save" | "submit" | "delete" | "generateTask";
export type TagType = "success" | "info" | "warning" | "danger" | "primary";
export interface StatusMeta {
  label: string;
  tag: TagType;
}
export const ROUTING_PLAN_DOMAIN = "routing-plan";
const REGISTRY_META: Record<RoutingPlanStatus, StatusMetaEntry> = {
  draft: { label: "草稿", tone: "info" },
  pending: { label: "待审批", tone: "warning" },
  approved: { label: "已通过", tone: "success" },
  generated: { label: "已生成任务", tone: "primary" },
  rejected: { label: "已驳回", tone: "danger" },
  unknown: { label: "状态未知", tone: "info" }
};
registerStatusDomain(ROUTING_PLAN_DOMAIN, REGISTRY_META, {
  unknownLabel: "unknown"
});
export const STATUS_META = Object.fromEntries(
  Object.entries(REGISTRY_META).map(([key, meta]) => [
    key,
    { label: meta.label, tag: meta.tone }
  ])
) as Record<RoutingPlanStatus, StatusMeta>;
export const statusLabel = (status: unknown): string =>
  statusMetaOf(ROUTING_PLAN_DOMAIN, asStatus(status)).label;
export const statusTagType = (status: unknown): TagType =>
  statusMetaOf(ROUTING_PLAN_DOMAIN, asStatus(status)).tone;
export interface ActionMeta {
  label: string;
  statuses: RoutingPlanStatus[];
  hint: string;
  flow: boolean;
}
export const ACTION_META: Record<RoutingActionKey, ActionMeta> = {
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
    statuses: ["draft", "rejected"],
    hint: "删除前会先结束关联流程。",
    flow: true
  },
  generateTask: {
    label: "生成任务单",
    statuses: ["approved"],
    hint: "按计划生成任务单，进入任务分配。",
    flow: true
  }
};
export const ROUTING_ACTION_KEYS = Object.keys(
  ACTION_META
) as RoutingActionKey[];
export function availableActions(status: unknown): RoutingActionKey[] {
  const s = asStatus(status);
  return ROUTING_ACTION_KEYS.filter(key =>
    ACTION_META[key].statuses.includes(s)
  );
}
export function isPrimaryAction(key: RoutingActionKey): boolean {
  return key === "submit" || key === "generateTask";
}
export const APPROVE_ACTION = "approve" as const;
export const APPROVE_META = {
  label: "审批",
  hint: "同意或驳回都需要填写审批意见。",
  flow: true,
  reasonRequiredWhen: ["4"] as const
};
export const APPROVE_DECISIONS = [
  { value: "3", label: "同意", tag: "success" as const },
  { value: "4", label: "驳回", tag: "danger" as const }
];
export function canApprove(status: unknown): boolean {
  return asStatus(status) === "pending";
}
export function taskProgress(row: {
  taskCount: number;
  taskDoneCount: number;
}): string {
  if (!row.taskCount) return "—";
  return `${row.taskDoneCount}/${row.taskCount}`;
}
export function flowText(row: {
  flowTaskName?: string | null;
  flowTaskId?: string | null;
  processId?: string | null;
}): string {
  if (row.flowTaskName) return row.flowTaskName;
  if (row.flowTaskId) return "待办（节点名缺失）";
  if (row.processId) return "流程已结束";
  return "未推流程";
}
