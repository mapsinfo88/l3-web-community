import { callApi } from "@/api/adapters/client";
import { downloadFile, saveBlob } from "@/api/adapters/binary";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export type PlanReportDomain = "leak" | "equip";
export interface PlanReportLine {
  lineName?: string | null;
  donePoints?: number | null;
  undonePoints?: number | null;
}
export interface PlanReportRow {
  userId?: string | null;
  userName?: string | null;
  realName?: string | null;
  mobile?: string | null;
  deptName?: string | null;
  planMonth?: number | null;
  totalTasks?: number | null;
  finishedTasks?: number | null;
  unfinishedTasks?: number | null;
  planFinishRate?: number | null;
  lineSummary?: {
    total?: number | null;
    finished?: number | null;
    unfinished?: number | null;
  } | null;
  lines?: PlanReportLine[] | null;
}
export interface PlanReportPage {
  dataList: PlanReportRow[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface PlanReportQuery {
  domain: PlanReportDomain;
  deptId?: string;
  userId?: string;
  planMonth?: number;
  pageNo?: number;
  pageSize?: number;
}
export const planReportMeta: Record<
  PlanReportDomain,
  {
    path: string;
    opId: string;
    title: string;
    lineLabel: string;
    doneLabel: string;
    eventsOpId: string;
    eventsPath: string;
    exportOpId: string;
    exportPath: string;
    exportTitle: string;
  }
> = {
  leak: {
    path: "/leak/report.mvc",
    opId: "leak.report",
    title: "报表统计",
    lineLabel: "测漏线路",
    doneLabel: "已测漏点",
    eventsOpId: "leak.reportEvents",
    eventsPath: "/leak/report/events",
    exportOpId: "leak.reportExport",
    exportPath: "/leak/report/export",
    exportTitle: "测漏报表"
  },
  equip: {
    path: "/equip/report.mvc",
    opId: "equip.report",
    title: "报表统计",
    lineLabel: "设施维护线路",
    doneLabel: "已设施维护点",
    eventsOpId: "equip.reportEvents",
    eventsPath: "/equip/report/events",
    exportOpId: "equip.reportExport",
    exportPath: "/equip/report/export",
    exportTitle: "设施维护报表统计"
  }
};
const asRows = (value: unknown): PlanReportRow[] =>
  Array.isArray(value) ? (value as PlanReportRow[]) : [];
const asCount = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : Number(value) || 0;
export async function planReport(
  query: PlanReportQuery,
  signal?: AbortSignal
): Promise<Outcome<PlanReportPage>> {
  const meta = planReportMeta[query.domain];
  const params: Record<string, unknown> = {
    pageNo: query.pageNo ?? 1,
    pageSize: query.pageSize ?? 20
  };
  if (query.deptId) params.deptId = query.deptId;
  if (query.userId) params.userId = query.userId;
  if (query.planMonth) params.planMonth = query.planMonth;
  const outcome = await callApi<PlanReportPage>(
    { opId: meta.opId, method: "get", path: meta.path, query: params, signal },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = outcome.data ?? ({} as PlanReportPage);
  return {
    ...outcome,
    data: {
      dataList: asRows(page.dataList),
      pageNo: asCount(page.pageNo) || (query.pageNo ?? 1),
      pageSize: asCount(page.pageSize) || (query.pageSize ?? 20),
      total: asCount(page.total),
      pages: asCount(page.pages)
    }
  };
}
export interface PlanReportLineStats {
  lines: number;
  startedLines: number;
  donePoints: number;
  totalPoints: number;
}
export function lineStats(row: PlanReportRow): PlanReportLineStats {
  const lines = Array.isArray(row.lines) ? row.lines : [];
  const sumDone = lines.reduce(
    (acc, line) => acc + asCount(line.donePoints),
    0
  );
  const sumAll = lines.reduce(
    (acc, line) => acc + asCount(line.donePoints) + asCount(line.undonePoints),
    0
  );
  const summary = row.lineSummary ?? {};
  return {
    lines: lines.length,
    startedLines: lines.filter(line => asCount(line.donePoints) > 0).length,
    donePoints:
      summary.finished === null || summary.finished === undefined
        ? sumDone
        : asCount(summary.finished),
    totalPoints:
      summary.total === null || summary.total === undefined
        ? sumAll
        : asCount(summary.total)
  };
}
export function lineDetailText(
  line: PlanReportLine,
  domain: PlanReportDomain
): string {
  const done = asCount(line.donePoints);
  const total = done + asCount(line.undonePoints);
  const name = String(line.lineName ?? "").trim() || "未命名线路";
  return `${name} ${planReportMeta[domain].doneLabel} ${done} / 共 ${total} 点`;
}
export function monthLabel(value: unknown): string {
  const month = asCount(value);
  return month >= 1 && month <= 12 ? `${month} 月` : "—";
}
export interface PlanReportEvent {
  eventId?: string | null;
  eventTime?: string | null;
  eventAddr?: string | null;
  eventDes?: string | null;
  reportTime?: string | null;
  userId?: string | null;
  userName?: string | null;
  leakPlanId?: string | null;
  equipPlanId?: string | null;
  planLink?: string | null;
}
export interface PlanReportEventPage {
  dataList: PlanReportEvent[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface PlanReportEventQuery {
  domain: PlanReportDomain;
  userId?: string;
  planMonth?: number;
  pageNo?: number;
  pageSize?: number;
}
const asEvents = (value: unknown): PlanReportEvent[] =>
  Array.isArray(value) ? (value as PlanReportEvent[]) : [];
export async function planReportEvents(
  query: PlanReportEventQuery,
  signal?: AbortSignal
): Promise<Outcome<PlanReportEventPage>> {
  const meta = planReportMeta[query.domain];
  const params: Record<string, unknown> = {
    pageNo: query.pageNo ?? 1,
    pageSize: query.pageSize ?? 20
  };
  if (query.userId) params.userId = query.userId;
  if (query.planMonth) params.planMonth = query.planMonth;
  const outcome = await callApi<PlanReportEventPage>(
    {
      opId: meta.eventsOpId,
      method: "get",
      path: meta.eventsPath,
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = outcome.data ?? ({} as PlanReportEventPage);
  return {
    ...outcome,
    data: {
      dataList: asEvents(page.dataList),
      pageNo: asCount(page.pageNo) || (query.pageNo ?? 1),
      pageSize: asCount(page.pageSize) || (query.pageSize ?? 20),
      total: asCount(page.total),
      pages: asCount(page.pages)
    }
  };
}
export interface PlanReportExportQuery {
  domain: PlanReportDomain;
  deptId?: string;
  userId?: string;
  planMonth?: number;
}
export async function planReportExport(
  query: PlanReportExportQuery,
  signal?: AbortSignal
): Promise<
  Outcome<{
    filename: string;
    size: number;
  }>
> {
  const meta = planReportMeta[query.domain];
  const params: Record<string, unknown> = {};
  if (query.deptId) params.deptId = query.deptId;
  if (query.userId) params.userId = query.userId;
  if (query.planMonth) params.planMonth = query.planMonth;
  const monthText =
    typeof query.planMonth === "number" && query.planMonth >= 1
      ? `${query.planMonth}月`
      : "全部月份";
  const outcome = await downloadFile({
    opId: meta.exportOpId,
    path: meta.exportPath,
    query: params,
    signal,
    fallbackFilename: `${meta.exportTitle}_${monthText}.xlsx`
  });
  if (isFailure(outcome)) return outcome;
  saveBlob(outcome.data.blob, outcome.data.filename);
  return {
    ok: true,
    data: { filename: outcome.data.filename, size: outcome.data.size },
    shape: outcome.shape,
    noData: false
  };
}
