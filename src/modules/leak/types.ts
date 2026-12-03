export type LeakPlanStatus =
  | "draft"
  | "pending"
  | "approved"
  | "rejected"
  | "generated"
  | "assigned"
  | "completed"
  | "unfinished"
  | "unknown";
export const LEAK_PLAN_STATUSES: LeakPlanStatus[] = [
  "draft",
  "pending",
  "approved",
  "rejected",
  "generated",
  "assigned",
  "completed",
  "unfinished",
  "unknown"
];
export interface LeakPlanListItem {
  leakPlanId: string;
  planMan: string | null;
  planMonth: number | null;
  planBeginTime: string | null;
  planEndTime: string | null;
  planBeginTimeString: string | null;
  planEndTimeString: string | null;
  leakArea: string | null;
  leakLine: string | null;
  status: LeakPlanStatus;
  dealCondition: string | null;
  processId: string | null;
  generateTaskStatus: number | null;
  flowTaskId: string | null;
  flowTaskName: string | null;
  isSubmit: number | null;
  isSend: number | null;
  createTime: string | null;
  leakTarget: string | null;
  leakContent: string | null;
  approveReason: string | null;
  mapScope: string | null;
}
export interface LeakPlanPage {
  dataList: LeakPlanListItem[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface LeakPlanQuery {
  planMonth?: number | "";
  deptId?: string;
  userId?: string;
  status?: LeakPlanStatus | "";
  keyword?: string;
  planMan?: string;
  pageNo: number;
  pageSize: number;
}
export interface LeakPlanTimelineNode {
  nodeId: string | null;
  taskDefKey: string | null;
  name: string | null;
  assignee: string | null;
  startTime: string | null;
  endTime: string | null;
}
export interface LeakPlanTimeline {
  leakPlanId: string;
  processId: string | null;
  nodes: LeakPlanTimelineNode[];
}
export interface LeakPlanDetail {
  leakPlanId: string;
  planMan: string | null;
  planMonth: string;
  planBeginTimeString: string;
  planEndTimeString: string;
  leakArea: string;
  leakLine: string;
  mapScope: string;
  leakTarget: string;
  leakContent: string;
  dealCondition: string;
}
const asString = (v: unknown): string | null =>
  v === null || v === undefined || v === "" ? null : String(v);
const asNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
export const asStatus = (v: unknown): LeakPlanStatus =>
  LEAK_PLAN_STATUSES.includes(v as LeakPlanStatus)
    ? (v as LeakPlanStatus)
    : "unknown";
export function normalizePlanRow(raw: unknown): LeakPlanListItem {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    leakPlanId: String(r.leakPlanId ?? ""),
    planMan: asString(r.planMan),
    planMonth: asNumber(r.planMonth),
    planBeginTime: asString(r.planBeginTime),
    planEndTime: asString(r.planEndTime),
    planBeginTimeString: asString(r.planBeginTimeString),
    planEndTimeString: asString(r.planEndTimeString),
    leakArea: asString(r.leakArea),
    leakLine: asString(r.leakLine),
    status: asStatus(r.status),
    dealCondition: asString(r.dealCondition),
    processId: asString(r.processId),
    generateTaskStatus: asNumber(r.generateTaskStatus),
    flowTaskId: asString(r.flowTaskId),
    flowTaskName: asString(r.flowTaskName),
    isSubmit: asNumber(r.isSubmit),
    isSend: asNumber(r.isSend),
    createTime: asString(r.createTime),
    leakTarget: asString(r.leakTarget),
    leakContent: asString(r.leakContent),
    approveReason: asString(r.approveReason),
    mapScope: asString(r.mapScope)
  };
}
export function normalizePage(
  raw: unknown,
  fallback: LeakPlanQuery
): LeakPlanPage {
  const d = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(d.dataList)
    ? d.dataList.map(normalizePlanRow)
    : [];
  return {
    dataList: list,
    pageNo: asNumber(d.pageNo) ?? fallback.pageNo,
    pageSize: asNumber(d.pageSize) ?? fallback.pageSize,
    total: asNumber(d.total) ?? 0,
    pages: asNumber(d.pages) ?? 0
  };
}
export function normalizeTimeline(
  raw: unknown,
  leakPlanId: string
): LeakPlanTimeline {
  const d = (raw ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(d.nodes) ? d.nodes : [];
  return {
    leakPlanId: asString(d.leakPlanId) ?? leakPlanId,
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
export interface LeakTaskItem {
  leakTaskId: string;
  leakPlanId: string;
  leakManId: string | null;
  leakManName: string | null;
  isSend: number | null;
  taskStatus: string | null;
  undoneReason: string | null;
  finishRatie: string | null;
  notFinishRatie: string | null;
  createTime: string | null;
  allotTime: string | null;
  finishTime: string | null;
}
export function normalizeTaskRow(raw: unknown): LeakTaskItem {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    leakTaskId: String(r.leakTaskId ?? ""),
    leakPlanId: String(r.leakPlanId ?? ""),
    leakManId: asString(r.leakManId),
    leakManName: asString(r.leakManName),
    isSend: asNumber(r.isSend),
    taskStatus: asString(r.taskStatus),
    undoneReason: asString(r.undoneReason),
    finishRatie: asString(r.finishRatie),
    notFinishRatie: asString(r.notFinishRatie),
    createTime: asString(r.createTime),
    allotTime: asString(r.allotTime),
    finishTime: asString(r.finishTime)
  };
}
export function normalizeTasks(
  raw: unknown,
  leakPlanId: string
): {
  leakPlanId: string;
  dataList: LeakTaskItem[];
} {
  const d = (raw ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(d.dataList) ? d.dataList : [];
  return {
    leakPlanId: asString(d.leakPlanId) ?? leakPlanId,
    dataList: rows.map(normalizeTaskRow)
  };
}
export function normalizeDetail(
  raw: unknown,
  leakPlanId: string
): LeakPlanDetail {
  const r = (raw ?? {}) as Record<string, unknown>;
  const val = (k: string): string => {
    const v = r[k];
    return v === null || v === undefined ? "" : String(v);
  };
  return {
    leakPlanId: val("leakPlanId") || leakPlanId,
    planMan: asString(r.planMan),
    planMonth: val("planMonth"),
    planBeginTimeString: cleanTime(
      val("planBeginTimeString") || val("planBeginTime")
    ),
    planEndTimeString: cleanTime(
      val("planEndTimeString") || val("planEndTime")
    ),
    leakArea: val("leakArea"),
    leakLine: val("leakLine"),
    mapScope: val("mapScope"),
    leakTarget: val("leakTarget"),
    leakContent: val("leakContent"),
    dealCondition: val("dealCondition")
  };
}
export function toSaveForm(detail: LeakPlanDetail): Record<string, string> {
  const pairs: Record<string, string> = {
    leakPlanId: detail.leakPlanId,
    planMonth: detail.planMonth,
    planBeginTimeString: detail.planBeginTimeString,
    planEndTimeString: detail.planEndTimeString,
    leakTarget: detail.leakTarget,
    leakContent: detail.leakContent,
    leakArea: detail.leakArea,
    leakLine: detail.leakLine,
    dealCondition: detail.dealCondition
  };
  return Object.fromEntries(
    Object.entries(pairs).filter(([, v]) => String(v).trim() !== "")
  );
}
export interface LeakPlanCreateDraft {
  planMan: string;
  planMonth: number | "";
  planBeginTimeString: string;
  planEndTimeString: string;
  leakArea: string;
  leakLine: string;
  leakTarget: string;
  leakContent: string;
  mapScope: string;
}
export function emptyLeakCreateDraft(): LeakPlanCreateDraft {
  return {
    planMan: "",
    planMonth: "",
    planBeginTimeString: "",
    planEndTimeString: "",
    leakArea: "",
    leakLine: "",
    leakTarget: "",
    leakContent: "",
    mapScope: ""
  };
}
export function toEditDraft(
  row: Pick<
    LeakPlanListItem,
    | "planMan"
    | "planMonth"
    | "planBeginTimeString"
    | "planEndTimeString"
    | "leakArea"
    | "leakLine"
    | "leakTarget"
    | "leakContent"
    | "mapScope"
  >
): LeakPlanCreateDraft {
  const month = row.planMonth === null ? NaN : Number(row.planMonth);
  return {
    planMan: row.planMan ?? "",
    planMonth: Number.isFinite(month) && month >= 1 && month <= 12 ? month : "",
    planBeginTimeString: row.planBeginTimeString ?? "",
    planEndTimeString: row.planEndTimeString ?? "",
    leakArea: row.leakArea ?? "",
    leakLine: row.leakLine ?? "",
    leakTarget: row.leakTarget ?? "",
    leakContent: row.leakContent ?? "",
    mapScope: row.mapScope ?? ""
  };
}
export function validateLeakCreate(d: LeakPlanCreateDraft): string[] {
  const errors: string[] = [];
  if (!d.planMan.trim()) errors.push("请填写计划安排人员");
  if (d.planMonth === "") errors.push("请选择月份");
  if (!d.planBeginTimeString) errors.push("请选择计划开始时间");
  if (!d.planEndTimeString) errors.push("请选择计划结束时间");
  if (
    d.planBeginTimeString &&
    d.planEndTimeString &&
    d.planBeginTimeString > d.planEndTimeString
  ) {
    errors.push("计划开始时间不能晚于结束时间");
  }
  if (!d.leakTarget.trim()) errors.push("请填写测漏对象");
  return errors;
}
export function toCreateForm(
  d: LeakPlanCreateDraft,
  leakPlanId: string
): Record<string, string> {
  const pairs: Record<string, string> = {
    leakPlanId,
    planMan: d.planMan,
    planMonth: d.planMonth === "" ? "" : String(d.planMonth),
    planBeginTimeString: d.planBeginTimeString,
    planEndTimeString: d.planEndTimeString,
    leakArea: d.leakArea,
    leakLine: d.leakLine,
    leakTarget: d.leakTarget,
    leakContent: d.leakContent,
    mapScope: d.mapScope
  };
  return Object.fromEntries(
    Object.entries(pairs).filter(([, v]) => v.trim() !== "")
  );
}
export function toUpdateForm(
  d: LeakPlanCreateDraft,
  leakPlanId: string
): Record<string, string> {
  return toCreateForm(d, leakPlanId);
}
export interface LeakTaskRow {
  leakTaskId: string;
  leakPlanId: string;
  code: string | null;
  planMan: string | null;
  leakMan: string | null;
  leakManAccount: string | null;
  planMonth: number | null;
  planBeginTimeString: string | null;
  planEndTimeString: string | null;
  leakTarget: string | null;
  leakContent: string | null;
  leakArea: string | null;
  leakLine: string | null;
  mapScope: string | null;
  dealCondition: string | null;
  isSend: number | null;
  taskStatus: string | null;
  finishRatie: string | null;
  notFinishRatie: string | null;
  undoneReason: string | null;
  createTime: string | null;
  allotTime: string | null;
  finishTime: string | null;
  deadlineString: string | null;
  isDelay: number | null;
  delayReason: string | null;
  flowTaskId: string | null;
}
export interface LeakTaskQuery {
  leakMan?: string;
  planMonth?: number | "";
  taskStatus?: string;
  isSend?: number | "";
  pageNo: number;
  pageSize: number;
}
export interface LeakTaskPage {
  dataList: LeakTaskRow[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export function normalizeTaskListRow(raw: unknown): LeakTaskRow {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    leakTaskId: String(r.leakTaskId ?? ""),
    leakPlanId: String(r.leakPlanId ?? ""),
    code: asString(r.code),
    planMan: asString(r.planMan),
    leakMan: asString(r.leakMan),
    leakManAccount: asString(r.leakManAccount),
    planMonth: asNumber(r.planMonth),
    planBeginTimeString: asString(r.planBeginTimeString),
    planEndTimeString: asString(r.planEndTimeString),
    leakTarget: asString(r.leakTarget),
    leakContent: asString(r.leakContent),
    leakArea: asString(r.leakArea),
    leakLine: asString(r.leakLine),
    mapScope: asString(r.mapScope),
    dealCondition: asString(r.dealCondition),
    isSend: asNumber(r.isSend),
    taskStatus: asString(r.taskStatus),
    finishRatie: asString(r.finishRatie),
    notFinishRatie: asString(r.notFinishRatie),
    undoneReason: asString(r.undoneReason),
    createTime: asString(r.createTime),
    allotTime: asString(r.allotTime),
    finishTime: asString(r.finishTime),
    deadlineString: asString(r.deadlineString),
    isDelay: asNumber(r.isDelay),
    delayReason: asString(r.delayReason),
    flowTaskId: asString(r.flowTaskId)
  };
}
export function normalizeTaskPage(
  raw: unknown,
  fallback: LeakTaskQuery
): LeakTaskPage {
  const d = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(d.dataList)
    ? d.dataList.map(normalizeTaskListRow)
    : [];
  return {
    dataList: list,
    pageNo: asNumber(d.pageNo) ?? fallback.pageNo,
    pageSize: asNumber(d.pageSize) ?? fallback.pageSize,
    total: asNumber(d.total) ?? 0,
    pages: asNumber(d.pages) ?? 0
  };
}
