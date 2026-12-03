export const TASK_STATUS_CODES = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "-1",
  "-4"
] as const;
export { ROUTING_TYPES, routingTypeLabel } from "../plan/types";
export type RoutingTaskStatusCode = (typeof TASK_STATUS_CODES)[number];
export const ROUTING_TASK_FILTER_CODES: RoutingTaskStatusCode[] = [
  "0",
  "1",
  "3",
  "4",
  "-4"
];
export const ROUTING_TASK_SUMMARY_KEYS = [
  "unassigned",
  "notStarted",
  "executing",
  "done",
  "unfinished"
] as const;
export type RoutingTaskSummaryKey = (typeof ROUTING_TASK_SUMMARY_KEYS)[number];
export interface RoutingTaskItem {
  routingTaskId: string;
  routingPlanId: string;
  code: string | null;
  routingMan: string | null;
  routingManName: string | null;
  routingType: string | null;
  isSend: number | null;
  taskStatus: string | null;
  taskStatusText: string | null;
  finishRatie: string | null;
  notFinishRatie: string | null;
  undoneReason: string | null;
  processId: string | null;
  taskCreateTime: string | null;
  taskStartTime: string | null;
  taskEndTime: string | null;
  planBeginTime: string | null;
  planEndTime: string | null;
  planIsSubmit: number | null;
  planMan: string | null;
  planManName: string | null;
  executeTime: string | null;
  planCreateTime: string | null;
  routingArea: string | null;
  routingLine: string | null;
  dealCondition: string | null;
  deadline: string | null;
  isDelay: number | null;
  delayReason: string | null;
  flowTaskId: string | null;
}
export interface RoutingTaskSummary {
  total: number;
  unassigned: number;
  notStarted: number;
  accepted: number;
  executing: number;
  done: number;
  confirmed: number;
  rejected: number;
  unfinished: number;
}
export const emptyTaskSummary = (): RoutingTaskSummary => ({
  total: 0,
  unassigned: 0,
  notStarted: 0,
  accepted: 0,
  executing: 0,
  done: 0,
  confirmed: 0,
  rejected: 0,
  unfinished: 0
});
export interface RoutingTaskPage {
  dataList: RoutingTaskItem[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
  summary: RoutingTaskSummary;
}
export interface RoutingTaskQuery {
  status?: string;
  routingMan?: string;
  dateStart?: string;
  dateEnd?: string;
  routingPlanId?: string;
  keyword?: string;
  pageNo: number;
  pageSize: number;
}
export interface RoutingPlanTasks {
  routingPlanId: string;
  dataList: RoutingTaskItem[];
}
const asString = (v: unknown): string | null =>
  v === null || v === undefined || v === "" ? null : String(v);
const asNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const asStatusCode = (v: unknown): string | null => {
  const s = asString(v);
  return s === null ? null : s.trim();
};
export function normalizeTaskRow(raw: unknown): RoutingTaskItem {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    routingTaskId: String(r.routingTaskId ?? ""),
    routingPlanId: String(r.routingPlanId ?? ""),
    code: asString(r.code),
    routingMan: asString(r.routingMan),
    routingManName: asString(r.routingManName),
    routingType: asString(r.routingType),
    isSend: asNumber(r.isSend),
    taskStatus: asStatusCode(r.taskStatus),
    taskStatusText: asString(r.taskStatusText),
    finishRatie: asString(r.finishRatie),
    notFinishRatie: asString(r.notFinishRatie),
    undoneReason: asString(r.undoneReason),
    processId: asString(r.processId),
    taskCreateTime: asString(r.taskCreateTime),
    taskStartTime: asString(r.taskStartTime),
    taskEndTime: asString(r.taskEndTime),
    planBeginTime: asString(r.planBeginTime),
    planEndTime: asString(r.planEndTime),
    planIsSubmit: asNumber(r.planIsSubmit),
    planMan: asString(r.planMan),
    planManName: asString(r.planManName),
    executeTime: asString(r.executeTime),
    planCreateTime: asString(r.planCreateTime),
    routingArea: asString(r.routingArea),
    routingLine: asString(r.routingLine),
    dealCondition: asString(r.dealCondition),
    deadline: asString(r.deadline),
    isDelay: asNumber(r.isDelay),
    delayReason: asString(r.delayReason),
    flowTaskId: asString(r.flowTaskId)
  };
}
export function normalizeTaskSummary(raw: unknown): RoutingTaskSummary {
  const d = (raw ?? {}) as Record<string, unknown>;
  const base = emptyTaskSummary();
  for (const key of Object.keys(base) as (keyof RoutingTaskSummary)[]) {
    base[key] = asNumber(d[key]) ?? 0;
  }
  return base;
}
export function normalizePage(
  raw: unknown,
  fallback: RoutingTaskQuery
): RoutingTaskPage {
  const d = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(d.dataList)
    ? d.dataList.map(normalizeTaskRow)
    : [];
  return {
    dataList: list,
    pageNo: asNumber(d.pageNo) ?? fallback.pageNo,
    pageSize: asNumber(d.pageSize) ?? fallback.pageSize,
    total: asNumber(d.total) ?? 0,
    pages: asNumber(d.pages) ?? 0,
    summary: normalizeTaskSummary(d.summary)
  };
}
export function normalizePlanTasks(
  raw: unknown,
  routingPlanId: string
): RoutingPlanTasks {
  const d = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(d.dataList)
    ? d.dataList.map(normalizeTaskRow)
    : [];
  return {
    routingPlanId: asString(d.routingPlanId) ?? routingPlanId,
    dataList: list
  };
}
export interface RoutingTaskAssignItem {
  routingTaskId: string;
  routingPlanId: string;
  taskId: string | null;
}
export function toAssignPayload(
  rows: Pick<
    RoutingTaskItem,
    "routingTaskId" | "routingPlanId" | "flowTaskId"
  >[]
): string {
  const items: RoutingTaskAssignItem[] = rows.map(r => ({
    routingTaskId: r.routingTaskId,
    routingPlanId: r.routingPlanId,
    taskId: r.flowTaskId
  }));
  return JSON.stringify(items);
}
export function summaryChips(summary: RoutingTaskSummary): {
  key: RoutingTaskSummaryKey;
  value: number;
}[] {
  return ROUTING_TASK_SUMMARY_KEYS.map(key => ({
    key,
    value: summary[key] ?? 0
  }));
}
