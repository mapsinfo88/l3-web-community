import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export type EventRow = Record<string, unknown>;
export interface EventPage {
  dataList: EventRow[];
  total: number;
}
export interface EventListQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  isReg?: number;
  sourceId?: string;
}
function buildQuery(query: EventListQuery): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (query.page) out.page = query.page;
  if (query.pageSize) out.pageSize = query.pageSize;
  if (query.keyword?.trim()) out.keyword = query.keyword.trim();
  if (query.isReg !== undefined) out.isReg = Number(query.isReg);
  if (query.sourceId?.trim()) out.sourceId = query.sourceId.trim();
  return out;
}
export function eventListPage(
  query: EventListQuery,
  signal?: AbortSignal
): Promise<Outcome<EventPage>> {
  return callApi<EventPage>(
    {
      opId: "dispatch.event.listPage",
      method: "post",
      path: "/event/listPage",
      query: buildQuery(query),
      signal
    },
    "object"
  );
}
export function eventPrimaryKey(row: EventRow): string {
  const value = row.eventId ?? row.Event_ID ?? row.EVENT_ID;
  return value === null || value === undefined ? "" : String(value);
}
export function eventText(row: EventRow, key: string, fallback = ""): string {
  const value = row[key] ?? row[key.toUpperCase()] ?? null;
  return value === null || value === undefined || value === ""
    ? fallback
    : String(value);
}
export interface RegEventResult {
  ok: boolean;
  raw: string;
  message: string;
}
export async function regEvent(
  kind: "reg" | "notReg",
  ids: string[],
  extra?: Record<string, string | number>,
  signal?: AbortSignal
): Promise<RegEventResult> {
  const isReg = kind === "reg";
  const query: Record<string, unknown> = {
    eventIdString: ids.join(","),
    ...(extra ?? {})
  };
  const outcome = await callApi<string>(
    {
      opId: isReg
        ? "dispatch.event.doRegEvent"
        : "dispatch.event.doNotRegEvent",
      method: "post",
      path: isReg ? "/event/doRegEvent" : "/event/doNotRegEvent",
      query,
      signal
    },
    "text"
  );
  if (isFailure(outcome)) {
    const raw = (outcome.raw ?? "").trim().toLowerCase();
    if (raw === "success" || raw === "error") {
      return {
        ok: raw === "success",
        raw,
        message: raw === "success" ? "操作成功" : raw
      };
    }
    return { ok: false, raw: outcome.raw ?? "", message: outcome.message };
  }
  const raw = (outcome.data ?? "").trim();
  return {
    ok: raw === "success",
    raw,
    message:
      raw === "success" ? "操作成功" : raw || outcome.message || "操作失败"
  };
}
export interface EventLocationResult {
  result?: string;
  message?: string;
}
export function locationEventAddr(
  eventId: string,
  x: number,
  y: number,
  signal?: AbortSignal
): Promise<Outcome<EventLocationResult>> {
  return callApi<EventLocationResult>(
    {
      opId: "dispatch.event.locationEventAddr",
      method: "post",
      path: "/event/locationEventAddr",
      query: { eventId, x, y },
      signal
    },
    "object"
  );
}
interface DataListEnvelope<T> {
  dataList?: T[];
}
function dataListOf<T>(outcome: Outcome<DataListEnvelope<T>>): Outcome<T[]> {
  if (isFailure(outcome)) return outcome;
  const list = Array.isArray(outcome.data?.dataList)
    ? outcome.data.dataList
    : [];
  return {
    ok: true,
    data: list,
    shape: outcome.shape,
    message: outcome.message,
    noData: list.length === 0
  };
}
export type EventAuditRow = Record<string, unknown>;
export type EventAttachmentRow = Record<string, unknown>;
export async function eventAudit(
  eventId: string,
  signal?: AbortSignal
): Promise<Outcome<EventAuditRow[]>> {
  const outcome = await callApi<DataListEnvelope<EventAuditRow>>(
    {
      opId: "dispatch.event.audit",
      method: "get",
      path: "/event/audit",
      query: { eventId },
      signal
    },
    "object"
  );
  return dataListOf(outcome);
}
export async function eventAttachments(
  batchNum: string,
  signal?: AbortSignal
): Promise<Outcome<EventAttachmentRow[]>> {
  const outcome = await callApi<DataListEnvelope<EventAttachmentRow>>(
    {
      opId: "dispatch.event.attachments",
      method: "get",
      path: "/event/attachments",
      query: { batchNum },
      signal
    },
    "object"
  );
  return dataListOf(outcome);
}
export interface EventAttachmentMutation {
  result?: string;
  message?: string;
  batchNum?: string;
}
export function addEventAttachments(
  input: {
    batchNum: string;
    fileNames: string;
    userId: string;
  },
  signal?: AbortSignal
): Promise<Outcome<EventAttachmentMutation>> {
  return callApi<EventAttachmentMutation>(
    {
      opId: "dispatch.event.attachments.add",
      method: "post",
      path: "/event/attachments/add",
      query: {
        batchNum: input.batchNum,
        fileNames: input.fileNames,
        userId: input.userId
      },
      signal
    },
    "object"
  );
}
export function deleteEventAttachment(
  id: string,
  signal?: AbortSignal
): Promise<Outcome<EventAttachmentMutation>> {
  return callApi<EventAttachmentMutation>(
    {
      opId: "dispatch.event.attachments.delete",
      method: "post",
      path: "/event/attachments/delete",
      query: { id },
      signal
    },
    "object"
  );
}
