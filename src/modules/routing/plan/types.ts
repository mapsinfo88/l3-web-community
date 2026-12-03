export type RoutingPlanStatus =
  | "draft"
  | "pending"
  | "approved"
  | "generated"
  | "rejected"
  | "unknown";
export const ROUTING_PLAN_STATUSES: RoutingPlanStatus[] = [
  "draft",
  "pending",
  "approved",
  "generated",
  "rejected",
  "unknown"
];
export const ROUTING_FILTER_STATUSES: RoutingPlanStatus[] = [
  "draft",
  "pending",
  "approved",
  "generated",
  "rejected"
];
export const ROUTING_TYPES = [
  { value: "R_3", label: "3 天巡检" },
  { value: "R_5", label: "5 天巡检" }
] as const;
export const routingTypeLabel = (value: unknown): string => {
  const hit = ROUTING_TYPES.find(t => t.value === String(value ?? ""));
  return hit ? hit.label : value ? String(value) : "—";
};
export interface RoutingPlanListItem {
  routingPlanId: string;
  routingMan: string | null;
  routingType: string | null;
  planBeginTime: string | null;
  planEndTime: string | null;
  createTime: string | null;
  dealCondition: string | null;
  approveReason: string | null;
  processId: string | null;
  generateTaskStatus: number | null;
  isSubmit: number | null;
  routingArea: string | null;
  routingLine: string | null;
  hasScope: number | null;
  flowTaskId: string | null;
  flowTaskName: string | null;
  taskCount: number;
  taskDoneCount: number;
  status: RoutingPlanStatus;
}
export interface RoutingPlanSummary {
  total: number;
  draft: number;
  pending: number;
  approved: number;
  generated: number;
  rejected: number;
}
export const emptySummary = (): RoutingPlanSummary => ({
  total: 0,
  draft: 0,
  pending: 0,
  approved: 0,
  generated: 0,
  rejected: 0
});
export interface RoutingPlanPage {
  dataList: RoutingPlanListItem[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
  summary: RoutingPlanSummary;
}
export interface RoutingPlanQuery {
  planMonth?: number | "";
  deptId?: string;
  routingMan?: string;
  routingType?: string;
  status?: RoutingPlanStatus | "";
  keyword?: string;
  pageNo: number;
  pageSize: number;
}
export interface RoutingPlanTimelineNode {
  nodeId: string | null;
  taskDefKey: string | null;
  name: string | null;
  assignee: string | null;
  startTime: string | null;
  endTime: string | null;
}
export interface RoutingPlanTimeline {
  routingPlanId: string;
  processId: string | null;
  nodes: RoutingPlanTimelineNode[];
}
export interface RoutingPlanDetail {
  routingPlanId: string;
  routingMan: string;
  routingType: string;
  planBeginTimeString: string;
  planEndTimeString: string;
  routingArea: string;
  routingLine: string;
  dealCondition: string;
  approveReason: string;
  mapScope: string;
}
const asString = (v: unknown): string | null =>
  v === null || v === undefined || v === "" ? null : String(v);
const asNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
export const asStatus = (v: unknown): RoutingPlanStatus =>
  ROUTING_PLAN_STATUSES.includes(v as RoutingPlanStatus)
    ? (v as RoutingPlanStatus)
    : "unknown";
export function normalizePlanRow(raw: unknown): RoutingPlanListItem {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    routingPlanId: String(r.routingPlanId ?? ""),
    routingMan: asString(r.routingMan),
    routingType: asString(r.routingType),
    planBeginTime: asString(r.planBeginTime),
    planEndTime: asString(r.planEndTime),
    createTime: asString(r.createTime),
    dealCondition: asString(r.dealCondition),
    approveReason: asString(r.approveReason),
    processId: asString(r.processId),
    generateTaskStatus: asNumber(r.generateTaskStatus),
    isSubmit: asNumber(r.isSubmit),
    routingArea: asString(r.routingArea),
    routingLine: asString(r.routingLine),
    hasScope: asNumber(r.hasScope),
    flowTaskId: asString(r.flowTaskId),
    flowTaskName: asString(r.flowTaskName),
    taskCount: asNumber(r.taskCount) ?? 0,
    taskDoneCount: asNumber(r.taskDoneCount) ?? 0,
    status: asStatus(r.status)
  };
}
export function normalizeSummary(raw: unknown): RoutingPlanSummary {
  const d = (raw ?? {}) as Record<string, unknown>;
  const base = emptySummary();
  for (const key of Object.keys(base) as (keyof RoutingPlanSummary)[]) {
    base[key] = asNumber(d[key]) ?? 0;
  }
  return base;
}
export function normalizePage(
  raw: unknown,
  fallback: RoutingPlanQuery
): RoutingPlanPage {
  const d = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(d.dataList)
    ? d.dataList.map(normalizePlanRow)
    : [];
  return {
    dataList: list,
    pageNo: asNumber(d.pageNo) ?? fallback.pageNo,
    pageSize: asNumber(d.pageSize) ?? fallback.pageSize,
    total: asNumber(d.total) ?? 0,
    pages: asNumber(d.pages) ?? 0,
    summary: normalizeSummary(d.summary)
  };
}
export function normalizeTimeline(
  raw: unknown,
  routingPlanId: string
): RoutingPlanTimeline {
  const d = (raw ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(d.nodes) ? d.nodes : [];
  return {
    routingPlanId: asString(d.routingPlanId) ?? routingPlanId,
    processId: asString(d.processId),
    nodes: rows.map(n => {
      const r = (n ?? {}) as Record<string, unknown>;
      return {
        nodeId: asString(r.nodeId),
        taskDefKey: asString(r.taskDefKey),
        name: asString(r.name),
        assignee: asString(r.assignee),
        startTime: asString(r.startTime),
        endTime: asString(r.endTime)
      };
    })
  };
}
const cleanTime = (v: string): string => v.replace(/\.0$/, "");
export function normalizeDetail(
  raw: unknown,
  routingPlanId: string
): RoutingPlanDetail {
  const r = (raw ?? {}) as Record<string, unknown>;
  const val = (k: string): string => {
    const v = r[k];
    return v === null || v === undefined ? "" : String(v);
  };
  return {
    routingPlanId: val("routingPlanId") || routingPlanId,
    routingMan: val("routingMan"),
    routingType: val("routingType"),
    planBeginTimeString: cleanTime(
      val("planBeginTimeString") || val("planBeginTime")
    ),
    planEndTimeString: cleanTime(
      val("planEndTimeString") || val("planEndTime")
    ),
    routingArea: val("routingArea"),
    routingLine: val("routingLine"),
    dealCondition: val("dealCondition"),
    approveReason: val("approveReason"),
    mapScope: val("mapScope")
  };
}
export function toUpdateForm(
  detail: RoutingPlanDetail
): Record<string, string> {
  const required: [string, string][] = [
    ["routingPlanId", detail.routingPlanId],
    ["routingMan", detail.routingMan],
    ["routingType", detail.routingType],
    ["planBeginTimeString", detail.planBeginTimeString],
    ["planEndTimeString", detail.planEndTimeString]
  ];
  const optional: [string, string][] = [
    ["routingArea", detail.routingArea.trim()],
    ["routingLine", detail.routingLine.trim()]
  ];
  const form: Record<string, string> = {};
  for (const [key, value] of required) {
    const text = String(value ?? "").trim();
    if (text !== "") form[key] = text;
  }
  for (const [key, value] of optional) form[key] = value;
  return form;
}
export interface RoutingPlanCreateDraft {
  routingMan: string;
  routingType: string;
  planBeginTimeString: string;
  planEndTimeString: string;
  planCreateTimeString: string;
  routingArea: string;
  routingLine: string;
}
export const emptyPlanCreateDraft = (): RoutingPlanCreateDraft => ({
  routingMan: "",
  routingType: "",
  planBeginTimeString: "",
  planEndTimeString: "",
  planCreateTimeString: "",
  routingArea: "",
  routingLine: ""
});
export function validatePlanCreate(d: RoutingPlanCreateDraft): string[] {
  const errs: string[] = [];
  if (!d.routingMan.trim()) errs.push("计划巡检人员必选");
  if (!d.routingType) errs.push("巡检类型必选");
  if (!d.planBeginTimeString) errs.push("计划开始时间必填");
  if (!d.planEndTimeString) errs.push("计划结束时间必填");
  if (
    d.planBeginTimeString &&
    d.planEndTimeString &&
    d.planEndTimeString < d.planBeginTimeString
  ) {
    errs.push("计划结束时间不能早于开始时间");
  }
  return errs;
}
export function toCreateForm(
  draft: RoutingPlanCreateDraft,
  routingPlanId: string
): Record<string, string> {
  const pairs: Record<string, string> = {
    routingPlanId,
    routingMan: draft.routingMan.trim(),
    routingType: draft.routingType,
    planBeginTimeString: draft.planBeginTimeString,
    planEndTimeString: draft.planEndTimeString,
    planCreateTimeString: draft.planCreateTimeString,
    routingArea: draft.routingArea.trim(),
    routingLine: draft.routingLine.trim()
  };
  return Object.fromEntries(
    Object.entries(pairs).filter(([, v]) => String(v).trim() !== "")
  );
}
