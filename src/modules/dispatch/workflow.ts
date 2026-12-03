import {
  registerStatusDomain,
  statusMetaOf
} from "@/shared/workbench/status-registry";
export const DISPATCH_TASK_DOMAIN = "dispatch-task";
export type FlowStage = "assigned" | "executing" | "siteDone" | "closed";
export type TagType = "success" | "info" | "warning" | "danger" | "primary";
export type StageState = "done" | "active" | "pending" | "blocked";
export interface StatusMeta {
  label: string;
  tag: TagType;
  stage: FlowStage | null;
}
export const STAGE_META: Record<
  FlowStage,
  {
    label: string;
    index: number;
  }
> = {
  assigned: { label: "已派单", index: 0 },
  executing: { label: "执行中", index: 1 },
  siteDone: { label: "现场完结", index: 2 },
  closed: { label: "调度完工", index: 3 }
};
export const STAGE_ORDER: FlowStage[] = [
  "assigned",
  "executing",
  "siteDone",
  "closed"
];
const META: Record<string, StatusMeta> = {
  "-4": { label: "未完成", tag: "danger", stage: "executing" },
  "-1": { label: "已拒单", tag: "danger", stage: null },
  "0": { label: "未分配", tag: "info", stage: "assigned" },
  "1": { label: "未执行", tag: "warning", stage: "assigned" },
  "2": { label: "已接单", tag: "primary", stage: "executing" },
  "3": { label: "已执行", tag: "primary", stage: "executing" },
  "4": { label: "已完成", tag: "success", stage: "siteDone" },
  "5": { label: "已确认", tag: "success", stage: null }
};
registerStatusDomain(
  DISPATCH_TASK_DOMAIN,
  Object.fromEntries(
    Object.entries(META).map(([code, meta]) => [
      code,
      { label: meta.label, tone: meta.tag }
    ])
  )
);
export function asTaskState(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim() || "";
}
export function statusLabel(value: unknown): string {
  return statusMetaOf(DISPATCH_TASK_DOMAIN, value).label;
}
export function statusTagType(value: unknown): TagType {
  return statusMetaOf(DISPATCH_TASK_DOMAIN, value).tone as TagType;
}
export function stageOf(value: unknown): FlowStage | null {
  return META[asTaskState(value)]?.stage ?? null;
}
export function stageProgress(value: unknown): number {
  const key = asTaskState(value);
  if (key === "5") return STAGE_ORDER.length;
  if (key === "-1") return -1;
  const map: Record<string, number> = {
    "0": 0,
    "1": 0,
    "2": 1,
    "3": 1,
    "4": 2,
    "-4": 1
  };
  return map[key] ?? 0;
}
export function stageState(value: unknown, stage: FlowStage): StageState {
  const key = asTaskState(value);
  const progress = stageProgress(value);
  if (key === "-1") return stage === "assigned" ? "blocked" : "pending";
  const idx = STAGE_META[stage].index;
  if (progress >= STAGE_ORDER.length) return "done";
  if (idx < progress) return "done";
  if (idx > progress) return "pending";
  return key === "-4" ? "blocked" : "active";
}
export type WorkActionKey = "make" | "close" | "detail";
export interface ActionMeta {
  label: string;
  statuses: string[];
  hint: string;
  flow: boolean;
}
export const ACTION_META: Record<WorkActionKey, ActionMeta> = {
  make: {
    label: "派工",
    statuses: [],
    hint: "由已受理未派单事件生成任务单（make*Task），状态 → 1 未执行",
    flow: true
  },
  close: {
    label: "完工/结单",
    statuses: ["4"],
    hint: "调度中心最终完工（finish*Task）→ 5 已确认；仅现场完结(4)可进入",
    flow: true
  },
  detail: {
    label: "详情",
    statuses: ["-4", "-1", "0", "1", "2", "3", "4", "5"],
    hint: "只读详情，任何状态可查看",
    flow: false
  }
};
export const WORK_ACTION_KEYS = Object.keys(ACTION_META) as WorkActionKey[];
export function availableActions(value: unknown): WorkActionKey[] {
  const key = asTaskState(value);
  return WORK_ACTION_KEYS.filter(
    action => action !== "make" && ACTION_META[action].statuses.includes(key)
  );
}
export function canClose(value: unknown): boolean {
  return asTaskState(value) === "4";
}
export function closeBlockedReason(value: unknown): string {
  const key = asTaskState(value);
  if (key === "-4") return "任务未完成，不得完工/结单";
  if (key === "0") return "工单未分配，尚未派单";
  if (key === "1") return "工单尚未接单执行";
  if (key === "2" || key === "3")
    return "任务进行中，尚未现场完结，不得完工/结单";
  if (key === "-1") return "工单已拒单，不可完工/结单";
  if (key === "5") return "已完工（结单完成）";
  return "当前状态不允许完工，请等待现场完结";
}
