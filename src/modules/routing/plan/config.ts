import { asStatus, type RoutingPlanDetail } from "./types";
export const ROUTE_DRAW_LINE_COLOR = "#409eff";
export const ROUTE_DRAW_POINT_COLOR = "#fff";
export const ROUTE_DRAW_POINT_STROKE = "#409eff";
export const PLAN_MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);
export type PlanColumnKind =
  | "selection"
  | "text"
  | "planType"
  | "planDate"
  | "approveIcon"
  | "route"
  | "execStatus"
  | "genTask"
  | "ops";
export interface PlanColumn {
  key: string;
  label: string;
  kind: PlanColumnKind;
  prop?: string;
  width?: number;
  minWidth?: number;
  fixed?: "left" | "right";
  showOverflowTooltip?: boolean;
}
export const PLAN_COLUMNS: PlanColumn[] = [
  { key: "select", label: "", kind: "selection", width: 42, fixed: "left" },
  {
    key: "routingMan",
    label: "计划巡检人员",
    kind: "text",
    prop: "routingMan",
    minWidth: 130,
    showOverflowTooltip: true
  },
  { key: "routingType", label: "巡检类型", kind: "planType", width: 112 },
  {
    key: "planBeginTime",
    label: "计划开始时间",
    kind: "planDate",
    prop: "planBeginTime",
    width: 128
  },
  {
    key: "planEndTime",
    label: "计划结束时间",
    kind: "planDate",
    prop: "planEndTime",
    width: 128
  },
  {
    key: "createTime",
    label: "计划安排时间",
    kind: "planDate",
    prop: "createTime",
    width: 110
  },
  { key: "approve", label: "是否审批", kind: "approveIcon", width: 82 },
  {
    key: "routingLine",
    label: "巡检区域 / 路线",
    kind: "route",
    prop: "routingLine",
    minWidth: 150,
    showOverflowTooltip: true
  },
  {
    key: "approveReason",
    label: "审批意见",
    kind: "text",
    prop: "approveReason",
    width: 120,
    showOverflowTooltip: true
  },
  { key: "execStatus", label: "执行状态", kind: "execStatus", width: 132 },
  {
    key: "genTask",
    label: "生成任务单",
    kind: "genTask",
    width: 110,
    fixed: "right"
  },
  { key: "ops", label: "操作", kind: "ops", width: 112, fixed: "right" }
];
export const PLAN_COLUMNS_TOTAL_WIDTH = PLAN_COLUMNS.reduce(
  (sum, col) => sum + (col.width ?? col.minWidth ?? 0),
  0
);
export function planColumnsForWidth(availableWidth: number): PlanColumn[] {
  const usable =
    Number.isFinite(availableWidth) && availableWidth > 0
      ? Math.floor(availableWidth)
      : PLAN_COLUMNS_TOTAL_WIDTH;
  const scale = Math.min(1, usable / PLAN_COLUMNS_TOTAL_WIDTH);
  return PLAN_COLUMNS.map(col => ({
    ...col,
    width: Math.max(1, Math.floor((col.width ?? col.minWidth ?? 0) * scale)),
    minWidth: undefined
  }));
}
export function planDateText(value: unknown): string {
  const s = value == null ? "" : String(value);
  return s.length >= 10 ? s.slice(0, 10) : s || "—";
}
export function planTypeText(value: unknown): string {
  const s = String(value ?? "");
  if (s === "R_3") return "3天计划";
  if (s === "R_5") return "5天计划";
  return s || "—";
}
export function approveIconOf(status: unknown): "pass" | "info" {
  const s = asStatus(status);
  return s === "approved" || s === "generated" ? "pass" : "info";
}
export type ExecStatusTone =
  | "success"
  | "info"
  | "warning"
  | "danger"
  | "primary";
export interface ExecStatusView {
  label: string;
  tone: ExecStatusTone;
  icon: "draft" | "pending" | "approved" | "generated" | "rejected";
}
export function execStatusView(status: unknown): ExecStatusView {
  switch (asStatus(status)) {
    case "approved":
      return { label: "已审批", tone: "success", icon: "approved" };
    case "generated":
      return { label: "已生成任务", tone: "primary", icon: "generated" };
    case "pending":
      return { label: "待审批", tone: "warning", icon: "pending" };
    case "rejected":
      return { label: "已驳回", tone: "danger", icon: "rejected" };
    default:
      return { label: "未提交", tone: "info", icon: "draft" };
  }
}
export function execStatusText(status: unknown): string {
  return execStatusView(status).label;
}
export function routeGapText(row: {
  hasScope?: number | null;
  routingLine?: string | null;
}): string {
  const gaps: string[] = [];
  if (
    row.hasScope !== null &&
    row.hasScope !== undefined &&
    Number(row.hasScope) !== 1
  )
    gaps.push("路线折线");
  if (!String(row.routingLine ?? "").trim()) gaps.push("路线说明");
  return gaps.length ? `缺少${gaps.join("、")}，点击补齐` : "";
}
export function routeLabel(row: { routingLine?: string | null }): string {
  return String(row.routingLine ?? "").trim() || "绘制路线";
}
export function routeToneOf(row: {
  hasScope?: number | null;
  routingLine?: string | null;
}): "primary" | "warning" | "danger" {
  const noScope =
    row.hasScope !== null &&
    row.hasScope !== undefined &&
    Number(row.hasScope) !== 1;
  const noLine = !String(row.routingLine ?? "").trim();
  if (noScope) return "danger";
  if (noLine) return "warning";
  return "primary";
}
export interface PlanFilterSnapshot {
  planMonth: number | "";
  routingMan: string;
  routingType: string;
  status: string;
  keyword: string;
}
export function planTableEmptyText(filters: PlanFilterSnapshot): string {
  const filtered =
    filters.planMonth !== "" ||
    filters.routingMan !== "" ||
    filters.routingType !== "" ||
    filters.status !== "" ||
    filters.keyword.trim() !== "";
  if (filtered) return "当前筛选条件下没有计划：调整巡检人员后重试";
  return "库里还没有巡检计划：新建计划后走「提交 → 审批 → 生成任务单」";
}
export const PLAN_EDIT_FIELDS: {
  key: keyof RoutingPlanDetail;
  label: string;
}[] = [
  { key: "routingMan", label: "计划巡检人员" },
  { key: "routingType", label: "巡检类型" },
  { key: "planBeginTimeString", label: "计划开始时间" },
  { key: "planEndTimeString", label: "计划结束时间" },
  { key: "routingArea", label: "巡检区域" },
  { key: "routingLine", label: "巡检路线名称" }
];
const diffValue = (v: string): string => String(v ?? "").trim() || "（空）";
export function planTimeRangeError(begin: string, end: string): string {
  const b = String(begin ?? "").trim();
  const e = String(end ?? "").trim();
  if (b && e && e < b) return "计划结束时间不能早于开始时间";
  return "";
}
export function planEditDiff(
  before: RoutingPlanDetail,
  after: RoutingPlanDetail
): string[] {
  const out: string[] = [];
  for (const field of PLAN_EDIT_FIELDS) {
    const b = String(before[field.key] ?? "").trim();
    const a = String(after[field.key] ?? "").trim();
    if (b === a) continue;
    out.push(`${field.label}：${diffValue(b)} → ${diffValue(a)}`);
  }
  return out;
}
export function planEditBlockReason(status: unknown): string {
  switch (asStatus(status)) {
    case "pending":
      return "审批中的计划不能修改：需审批人驳回退回后再改";
    case "approved":
      return "已审批的计划不能直接修改：请先由审批人驳回退回";
    case "generated":
      return "已生成任务单的计划只读";
    case "unknown":
      return "计划状态未知，暂时不能修改";
    default:
      return "";
  }
}
