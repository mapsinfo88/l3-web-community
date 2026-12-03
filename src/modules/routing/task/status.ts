import type { RoutingTaskSummaryKey } from "./types";
import {
  registerStatusDomain,
  statusMetaOf,
  type StatusMetaEntry
} from "@/shared/workbench/status-registry";
export type TagType = "success" | "info" | "warning" | "danger" | "primary";
export interface TaskStatusMeta {
  code: string;
  label: string;
  tag: TagType;
  assignable: boolean;
}
export const TASK_STATUS_META: Record<string, TaskStatusMeta> = {
  "0": { code: "0", label: "未分配", tag: "info", assignable: true },
  "1": { code: "1", label: "未执行", tag: "warning", assignable: true },
  "2": { code: "2", label: "已接单", tag: "warning", assignable: true },
  "3": { code: "3", label: "已执行", tag: "primary", assignable: false },
  "4": { code: "4", label: "已完成", tag: "success", assignable: false },
  "5": { code: "5", label: "已确认", tag: "success", assignable: false },
  "-1": { code: "-1", label: "已拒单", tag: "danger", assignable: true },
  "-4": { code: "-4", label: "未完成", tag: "danger", assignable: true }
};
export const TASK_STATUS_ORDER = ["0", "1", "2", "3", "4", "5", "-1", "-4"];
export const ROUTING_TASK_DOMAIN = "routing-task";
registerStatusDomain(
  ROUTING_TASK_DOMAIN,
  Object.fromEntries(
    Object.entries(TASK_STATUS_META).map(([code, meta]) => [
      code,
      { label: meta.label, tone: meta.tag }
    ])
  ) as Record<string, StatusMetaEntry>,
  { unknownLabel: "unknown" }
);
export function statusMeta(code: unknown): TaskStatusMeta {
  const key = code === null || code === undefined ? "" : String(code).trim();
  const meta = statusMetaOf(ROUTING_TASK_DOMAIN, key);
  return {
    code: key,
    label: meta.label,
    tag: meta.tone,
    assignable: TASK_STATUS_META[key]?.assignable ?? false
  };
}
export function statusText(
  code: unknown,
  textFromServer?: string | null
): string {
  if (textFromServer && textFromServer.trim()) return textFromServer.trim();
  return statusMeta(code).label;
}
export const statusTagType = (code: unknown): TagType => statusMeta(code).tag;
export function isAssigned(row: {
  isSend?: unknown;
  routingMan?: string | null;
}): boolean {
  return (
    Number(row.isSend) === 1 || !!(row.routingMan && row.routingMan.trim())
  );
}
export const canAssign = (code: unknown, assigned = false): boolean =>
  !assigned && statusMeta(code).assignable;
export const ASSIGN_ACTION = "assign" as const;
export const ASSIGN_META = {
  label: "派工",
  hint: "选择执行人后提交派工。",
  batchHint:
    "该计划的全部任务单都派完后，流程才会推进到「执行反馈」节点；只派一部分时流程不动。",
  assignedHint: "已分配的任务单不可再次分配。"
} as const;
export function taskProgress(row: {
  finishRatie?: string | null;
  taskStatus?: string | null;
}): string {
  if (row.finishRatie && row.finishRatie.trim()) return row.finishRatie.trim();
  return "—";
}
export function taskCodeText(row: { code?: string | null }): string {
  return row.code && row.code.trim() ? row.code.trim() : "未派工";
}
export function routingManText(row: {
  routingManName?: string | null;
  routingMan?: string | null;
}): string {
  if (row.routingManName && row.routingManName.trim())
    return row.routingManName.trim();
  if (row.routingMan && row.routingMan.trim()) return shortId(row.routingMan);
  return "未分配";
}
export function shortId(id: unknown, len = 8): string {
  const s = id === null || id === undefined ? "" : String(id);
  return s.length > len ? s.slice(0, len) : s || "—";
}
export const SUMMARY_META: Record<
  RoutingTaskSummaryKey,
  {
    label: string;
    tag: TagType;
  }
> = {
  unassigned: { label: "未分配", tag: "info" },
  notStarted: { label: "未执行", tag: "warning" },
  executing: { label: "已执行", tag: "primary" },
  done: { label: "已完成", tag: "success" },
  unfinished: { label: "未完成", tag: "danger" }
};
export const SUMMARY_TO_CODE: Record<RoutingTaskSummaryKey, string> = {
  unassigned: "0",
  notStarted: "1",
  executing: "3",
  done: "4",
  unfinished: "-4"
};
