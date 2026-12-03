import { callApi } from "@/api/adapters/client";
import type { Outcome } from "@/api/adapters/envelope";
export type AlarmRow = Record<string, unknown>;
export interface AlarmPage {
  dataList: AlarmRow[];
  total: number;
}
export interface AlarmListQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: string;
  alarmTimeStart?: string;
  alarmTimeEnd?: string;
}
function buildAlarmQuery(
  query: AlarmListQuery
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (query.page) out.page = query.page;
  if (query.pageSize) out.pageSize = query.pageSize;
  if (query.keyword?.trim()) out.keyword = query.keyword.trim();
  if (query.status?.trim()) out.status = query.status.trim();
  if (query.alarmTimeStart?.trim()) {
    const v = query.alarmTimeStart.trim();
    out.alarmTimeStart = v.length === 10 ? v + " 00:00:00" : v;
  }
  if (query.alarmTimeEnd?.trim()) {
    const v = query.alarmTimeEnd.trim();
    out.alarmTimeEnd = v.length === 10 ? v + " 23:59:59" : v;
  }
  return out;
}
export function alarmListPage(
  query: AlarmListQuery,
  signal?: AbortSignal
): Promise<Outcome<AlarmPage>> {
  return callApi<AlarmPage>(
    {
      opId: "dispatch.alarm.listPage",
      method: "get",
      path: "/alarmInfo/listPage",
      query: buildAlarmQuery(query),
      signal
    },
    "object"
  );
}
export function alarmPrimaryKey(row: AlarmRow): string {
  for (const key of [
    "id",
    "Id",
    "ID",
    "alarmId",
    "AlarmId",
    "Alarm_ID",
    "ALARM_ID",
    "AlarmInfo_ID",
    "objectid"
  ]) {
    const value = row[key];
    if (value !== null && value !== undefined && value !== "") {
      return String(value);
    }
  }
  return "";
}
export interface AlarmActionResult {
  result?: string;
  message?: string;
}
function alarmAction(
  opId: "dispatch.alarm.makeEvent" | "dispatch.alarm.doFile",
  path: "/alarmInfo/makeEvent" | "/alarmInfo/doFile",
  ids: string[],
  signal?: AbortSignal
): Promise<Outcome<AlarmActionResult>> {
  return callApi<AlarmActionResult>(
    {
      opId,
      method: "post",
      path,
      query: { selectedId: ids.join(",") },
      signal
    },
    "object"
  );
}
export function makeEvent(
  ids: string[],
  signal?: AbortSignal
): Promise<Outcome<AlarmActionResult>> {
  return alarmAction(
    "dispatch.alarm.makeEvent",
    "/alarmInfo/makeEvent",
    ids,
    signal
  );
}
export function doFile(
  ids: string[],
  signal?: AbortSignal
): Promise<Outcome<AlarmActionResult>> {
  return alarmAction("dispatch.alarm.doFile", "/alarmInfo/doFile", ids, signal);
}
