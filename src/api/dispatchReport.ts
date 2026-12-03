import { callApi } from "@/api/adapters/client";
import {
  downloadFile,
  type DownloadedFile,
  type TransferProgress
} from "@/api/adapters/binary";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export interface ReportUser {
  id: string;
  realName: string;
}
export interface MonthReportQuery {
  startTime?: string;
  endTime?: string;
  userId?: string;
  userName?: string;
}
export interface MonthReportData {
  counts: Record<string, number>;
  startTime: string | null;
  endTime: string | null;
  reportUser: string | null;
  reportDate: string;
}
export interface MonthDownloadOptions {
  signal?: AbortSignal;
  onProgress?: (progress: TransferProgress) => void;
}
const asNumber = (value: unknown): number => {
  if (value === null || value === undefined || value === "") return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};
const asText = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);
function pickCount(
  raw: Record<string, unknown>,
  key: string,
  alias?: string
): number {
  if (raw[key] !== undefined && raw[key] !== null) return asNumber(raw[key]);
  if (alias && raw[alias] !== undefined && raw[alias] !== null) {
    return asNumber(raw[alias]);
  }
  return 0;
}
function normalize(
  raw: Record<string, unknown> | undefined,
  keys: Array<[key: string, alias?: string]>
): MonthReportData {
  const source = raw ?? {};
  const counts: Record<string, number> = {};
  for (const [key, alias] of keys) counts[key] = pickCount(source, key, alias);
  return {
    counts,
    startTime: source.startTime == null ? null : asText(source.startTime),
    endTime: source.endTime == null ? null : asText(source.endTime),
    reportUser:
      source.reportUser == null ? null : asText(source.reportUser) || null,
    reportDate: asText(source.reportDate) || "—"
  };
}
export const REPAIR_KEYS: Array<[string, string?]> = [
  ["totalCount1"],
  ["countByDiameter1"],
  ["countByDiameter2"],
  ["countByMaterial", "countByMateial"],
  ["countByMaterial2", "countByMateia2"],
  ["countByMaterial3", "countByMateia3"],
  ["countByMaterial4", "countByMateia4"],
  ["countByMaterial5", "countByMateia5"],
  ["countByMaterial6", "countByMateia6"],
  ...Array.from(
    { length: 9 },
    (_, index) => [`countByReason${index + 1}`] as [string]
  )
];
export const STOP_WATER_KEYS: Array<[string, string?]> = [
  ["totalCount1"],
  ["totalCount2"],
  ["totalCount3"],
  ["totalCount4"],
  ...Array.from(
    { length: 8 },
    (_, index) => [`countByArea${index + 1}`] as [string]
  ),
  ...Array.from(
    { length: 4 },
    (_, index) => [`countByLastHour${index + 1}`] as [string]
  ),
  ...Array.from(
    { length: 6 },
    (_, index) => [`countByReason${index + 1}`] as [string]
  )
];
function compact(
  query: MonthReportQuery,
  includeUserName: boolean
): Record<string, string> {
  const out: Record<string, string> = {};
  if (query.startTime) out.startTime = query.startTime;
  if (query.endTime) out.endTime = query.endTime;
  if (query.userId) out.userId = query.userId;
  if (includeUserName && query.userName) out.userName = query.userName;
  return out;
}
export async function reportUsers(
  signal?: AbortSignal
): Promise<Outcome<ReportUser[]>> {
  const outcome = await callApi<Array<Record<string, unknown>>>(
    {
      opId: "dispatch.report.users",
      method: "get",
      path: "/dispatchReport/report/users",
      signal
    },
    "array"
  );
  if (isFailure(outcome)) return outcome;
  const users = (Array.isArray(outcome.data) ? outcome.data : [])
    .map(item => ({
      id: asText(item?.ID ?? item?.id),
      realName: asText(item?.REALNAME ?? item?.realName)
    }))
    .filter(user => user.id !== "");
  return { ...outcome, data: users };
}
export async function repairMonthReport(
  query: MonthReportQuery,
  signal?: AbortSignal
): Promise<Outcome<MonthReportData>> {
  const outcome = await callApi<Record<string, unknown>>(
    {
      opId: "dispatch.report.repairInfo",
      method: "get",
      path: "/dispatchReport/report/repair/info",
      query: compact(query, true),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalize(outcome.data, REPAIR_KEYS) };
}
export async function stopWaterMonthReport(
  query: MonthReportQuery,
  signal?: AbortSignal
): Promise<Outcome<MonthReportData>> {
  const outcome = await callApi<Record<string, unknown>>(
    {
      opId: "dispatch.report.stopWaterInfo",
      method: "get",
      path: "/dispatchReport/report/stopWater/info",
      query: compact(query, true),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalize(outcome.data, STOP_WATER_KEYS) };
}
export function repairMonthDownload(
  query: MonthReportQuery,
  options: MonthDownloadOptions = {}
): Promise<Outcome<DownloadedFile>> {
  return downloadFile({
    opId: "dispatch.report.repairDownload",
    path: "/dispatchReport/report/repair/download",
    query: compact(query, false),
    fallbackFilename: "抢修月报.xls",
    ...options
  });
}
export function stopWaterMonthDownload(
  query: MonthReportQuery,
  options: MonthDownloadOptions = {}
): Promise<Outcome<DownloadedFile>> {
  return downloadFile({
    opId: "dispatch.report.stopWaterDownload",
    path: "/dispatchReport/report/stopWater/download",
    query: compact(query, false),
    fallbackFilename: "停水月报.xls",
    ...options
  });
}
export function monthWindow(months: [string, string] | null | undefined): {
  startTime?: string;
  endTime?: string;
} {
  if (!months) return {};
  const [start, end] = months;
  if (!/^\d{4}-\d{2}$/.test(start) || !/^\d{4}-\d{2}$/.test(end)) return {};
  const [startYear, startMonth] = start.split("-").map(Number);
  const [endYear, endMonth] = end.split("-").map(Number);
  if (startMonth < 1 || startMonth > 12 || endMonth < 1 || endMonth > 12) {
    return {};
  }
  if (startYear * 12 + startMonth > endYear * 12 + endMonth) return {};
  const nextYear = endMonth === 12 ? endYear + 1 : endYear;
  const nextMonth = endMonth === 12 ? 1 : endMonth + 1;
  return {
    startTime: `${startYear}-${String(startMonth).padStart(2, "0")}-01`,
    endTime: `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`
  };
}
export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
