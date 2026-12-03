import type { RawList } from "@/api/flow";
import { placeProjectedPoint } from "@/shared/gis/transform/localGrid";
export interface TrackPoint {
  x: number;
  y: number;
  time: string;
}
function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
}
export function normalizeTrackPoints(raw: RawList): TrackPoint[] {
  const rows = (Array.isArray(raw) ? raw : []).flatMap(item =>
    Array.isArray(item) ? item : [item]
  );
  const points: TrackPoint[] = [];
  rows.forEach(item => {
    const record = (item ?? {}) as Record<string, unknown>;
    const x = toNumber(pick(record, ["x", "X"]));
    const y = toNumber(pick(record, ["y", "Y"]));
    if (x === null || y === null) return;
    const time = pick(record, ["timeString", "TIME", "time", "TIME_STRING"]);
    points.push({
      x,
      y,
      time: time === undefined || time === "" ? "" : formatWireSecond(time)
    });
  });
  return points;
}
export interface TrackAnchor extends TrackPoint {
  index: number;
  lng: number;
  lat: number;
  swapped: boolean;
  placeable: boolean;
}
export function toTrackAnchors(points: TrackPoint[]): TrackAnchor[] {
  return points.map((point, index) => ({
    ...point,
    index,
    ...placeProjectedPoint({ x: point.x, y: point.y })
  }));
}
const TRACK_STATUS_LABELS: Record<string, string> = {
  "3": "已执行",
  "4": "已完成",
  "-4": "未完成"
};
export function trackStatusLabel(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return TRACK_STATUS_LABELS[String(value)] ?? String(value);
}
const OFFSET_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/;
const DATE_TIME_HEAD = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/;
const pad2 = (value: number) => String(value).padStart(2, "0");
function localDate(value: unknown): Date | null {
  const text = String(value);
  if (!OFFSET_SUFFIX.test(text)) return null;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
export function formatWireTime(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  const local = localDate(text);
  if (local)
    return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())} ${pad2(local.getHours())}:${pad2(local.getMinutes())}`;
  const head = DATE_TIME_HEAD.exec(text);
  return head ? `${head[1]}-${head[2]}-${head[3]} ${head[4]}:${head[5]}` : text;
}
export function formatWireSecond(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  const local = localDate(text);
  if (local)
    return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())} ${pad2(local.getHours())}:${pad2(local.getMinutes())}:${pad2(local.getSeconds())}`;
  const head = DATE_TIME_HEAD.exec(text);
  if (!head) return text;
  const seconds = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:(\d{2})/.exec(text);
  return `${head[1]}-${head[2]}-${head[3]} ${head[4]}:${head[5]}:${seconds?.[1] ?? "00"}`;
}
export function wireDate(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  const local = localDate(text);
  if (local)
    return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())}`;
  const head = DATE_TIME_HEAD.exec(text);
  return head ? `${head[1]}-${head[2]}-${head[3]}` : text;
}
export const TRACK_BASE_LINE_COLOR = "#cbd5e1";
export const TRACK_HIGHLIGHT_COLOR = "#ffd166";
export const trackColumns = [
  { key: "realName", label: "巡检人员", width: "110" },
  { key: "deptName", label: "所属部门", width: "130" },
  { key: "phone", label: "手机号", width: "130" },
  { key: "taskStart", label: "巡检日期", width: "120" },
  { key: "planStart", label: "计划开始时间", width: "150" },
  { key: "planEnd", label: "计划结束时间", width: "150" },
  { key: "taskStatus", label: "任务状态", width: "100" },
  { key: "pointCount", label: "轨迹点数", width: "100" }
];
export const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
