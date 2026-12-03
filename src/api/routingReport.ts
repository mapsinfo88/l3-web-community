import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export interface RoutingReportPoint {
  x: number;
  y: number;
  hasSignIn: number;
  signInTime?: string | null;
}
export interface RoutingDayRow {
  routingMan?: string | null;
  userName?: string | null;
  realName?: string | null;
  deptName?: string | null;
  phone?: string | null;
  routingDate?: string | null;
  routingTime?: string | null;
  points?: RoutingReportPoint[] | null;
}
export interface RoutingMonthRow {
  deptName?: string | null;
  routingMonth?: string | null;
  areaNum?: number | null;
  taskNum?: number | null;
}
export interface RoutingReportEvent {
  reportTime?: string | null;
  eventAddr?: string | null;
  eventDes?: string | null;
}
export interface RoutingDayReportData {
  rows: RoutingDayRow[];
  events: RoutingReportEvent[];
}
export interface RoutingMonthReportData {
  rows: RoutingMonthRow[];
  events: RoutingReportEvent[];
}
export interface RoutingDayReportQuery {
  routingMan?: string;
  date?: string;
}
export interface RoutingMonthReportQuery {
  routingMan?: string;
  month?: string;
}
function compact(
  query: RoutingDayReportQuery | RoutingMonthReportQuery
): Record<string, string> {
  const out: Record<string, string> = {};
  if (query.routingMan) out.routingMan = query.routingMan;
  if ("date" in query && query.date) out.date = query.date;
  if ("month" in query && query.month) out.month = query.month;
  return out;
}
const asRows = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];
const asCount = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : Number(value) || 0;
export async function routingDayReport(
  query: RoutingDayReportQuery,
  signal?: AbortSignal
): Promise<Outcome<RoutingDayReportData>> {
  const outcome = await callApi<RoutingDayReportData>(
    {
      opId: "routing.getRoutingDayReport",
      method: "get",
      path: "/routing/report/day",
      query: compact(query),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      rows: asRows<RoutingDayRow>(outcome.data?.rows),
      events: asRows<RoutingReportEvent>(outcome.data?.events)
    }
  };
}
export async function routingMonthReport(
  query: RoutingMonthReportQuery,
  signal?: AbortSignal
): Promise<Outcome<RoutingMonthReportData>> {
  const outcome = await callApi<RoutingMonthReportData>(
    {
      opId: "routing.getRoutingMonthReport",
      method: "get",
      path: "/routing/report/month",
      query: compact(query),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      rows: asRows<RoutingMonthRow>(outcome.data?.rows),
      events: asRows<RoutingReportEvent>(outcome.data?.events)
    }
  };
}
export interface RoutingTrackRow {
  taskId?: string | null;
  planId?: string | null;
  code?: string | null;
  routingType?: string | null;
  routingMan?: string | null;
  userName?: string | null;
  realName?: string | null;
  phone?: string | null;
  deptName?: string | null;
  planStart?: string | null;
  planEnd?: string | null;
  taskStart?: string | null;
  taskEnd?: string | null;
  taskStatus?: string | null;
  pointCount?: number | null;
}
export interface RoutingTrackPage {
  dataList: RoutingTrackRow[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface RoutingTrackQuery {
  dateStart?: string;
  dateEnd?: string;
  deptId?: string;
  routingMan?: string;
  pageNo?: number;
  pageSize?: number;
}
export async function routingHisTrack(
  query: RoutingTrackQuery,
  signal?: AbortSignal
): Promise<Outcome<RoutingTrackPage>> {
  const params: Record<string, unknown> = {
    pageNo: query.pageNo ?? 1,
    pageSize: query.pageSize ?? 20
  };
  if (query.dateStart) params.dateStart = query.dateStart;
  if (query.dateEnd) params.dateEnd = query.dateEnd;
  if (query.deptId) params.deptId = query.deptId;
  if (query.routingMan) params.routingMan = query.routingMan;
  const outcome = await callApi<RoutingTrackPage>(
    {
      opId: "routing.hisTrack",
      method: "get",
      path: "/routing/his-track.mvc",
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = outcome.data ?? ({} as RoutingTrackPage);
  return {
    ...outcome,
    data: {
      dataList: asRows<RoutingTrackRow>(page.dataList),
      pageNo: asCount(page.pageNo) || (query.pageNo ?? 1),
      pageSize: asCount(page.pageSize) || (query.pageSize ?? 20),
      total: asCount(page.total),
      pages: asCount(page.pages)
    }
  };
}
export function isPointChecked(point: RoutingReportPoint): boolean {
  return point.hasSignIn === 1 || String(point.signInTime ?? "").trim() !== "";
}
export function pointLabels(points: RoutingReportPoint[]): {
  checked: string;
  unchecked: string;
} {
  const letter = (index: number) =>
    index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
  const checked: string[] = [];
  const unchecked: string[] = [];
  points.forEach((point, index) => {
    (isPointChecked(point) ? checked : unchecked).push(letter(index));
  });
  return { checked: checked.join(","), unchecked: unchecked.join(",") };
}
