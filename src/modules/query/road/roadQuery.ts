import type { RawRoadQueryResult } from "@/api/gis";
import type { StateView } from "@/api/adapters/uiState";
import {
  boundsOfFeatures as boundsOfFeaturesOf,
  filterFeatures as filterFeaturesOf,
  filterRows as filterRowsOf,
  kindCounts,
  kindLabel,
  tableRows,
  type QueryBounds,
  type QueryFeature,
  type QueryKindFilter,
  type QueryRow
} from "../shared/rows";
export interface RoadQueryState {
  keyword: string;
  bufferKm: number;
  result: RawRoadQueryResult | null;
  kind: RoadKindFilter;
  view: StateView;
  loading: boolean;
  searched: boolean;
}
export type RoadFeature = QueryFeature;
export type RoadKindFilter = QueryKindFilter;
export type RoadRow = QueryRow;
export type RoadBounds = QueryBounds;
export function roadTableRows(result: RawRoadQueryResult | null): RoadRow[] {
  if (!result) return [];
  return tableRows(result.lines?.features, result.points?.features);
}
export const roadKindCounts = kindCounts;
export const roadRowKindLabel = kindLabel;
export const filterRows = filterRowsOf;
export const filterFeatures = filterFeaturesOf;
export const boundsOfFeatures = boundsOfFeaturesOf;
const EMPTY = "—";
export const MAX_ROAD_LENGTH = 100;
export const DEFAULT_BUFFER_KM = 0.025;
export const MAX_BUFFER_KM = 5;
export const BUFFER_PRESETS = [0.025, 0.05, 0.1, 0.5, 1] as const;
export interface RoadBuffer {
  ok: boolean;
  value: number;
  error: string;
}
export function normalizeBufferKm(raw: unknown): RoadBuffer {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return { ok: true, value: DEFAULT_BUFFER_KM, error: "" };
  }
  const value = Number(raw);
  if (!Number.isFinite(value))
    return { ok: false, value: DEFAULT_BUFFER_KM, error: "缓冲范围必须是数字" };
  if (value < 0)
    return { ok: false, value: DEFAULT_BUFFER_KM, error: "缓冲范围不能为负" };
  if (value > MAX_BUFFER_KM)
    return {
      ok: false,
      value: MAX_BUFFER_KM,
      error: `缓冲范围最大 ${MAX_BUFFER_KM} km（再大就不是"这条路"了）`
    };
  return { ok: true, value, error: "" };
}
export function bufferText(km: number | undefined): string {
  const value =
    typeof km === "number" && Number.isFinite(km) ? km : DEFAULT_BUFFER_KM;
  if (value === 0) return "0（仅中心线）";
  const meters = value * 1000;
  return meters < 1000
    ? `${value} km（${Math.round(meters)} m）`
    : `${value} km`;
}
export interface RoadKeyword {
  ok: boolean;
  value: string;
  error: string;
}
export function normalizeRoadKeyword(raw: unknown): RoadKeyword {
  const value = String(raw ?? "").trim();
  if (!value) return { ok: false, value: "", error: "请输入要查询的道路名" };
  if (value.length > MAX_ROAD_LENGTH)
    return {
      ok: false,
      value: "",
      error: `道路名不能超过 ${MAX_ROAD_LENGTH} 字`
    };
  return { ok: true, value, error: "" };
}
export function highlightFeatures(
  result: RawRoadQueryResult | null
): RoadFeature[] {
  if (!result) return [];
  const lines = Array.isArray(result.lines?.features)
    ? result.lines.features
    : [];
  const points = Array.isArray(result.points?.features)
    ? result.points.features
    : [];
  return [...lines, ...points];
}
export function extentOf(result: RawRoadQueryResult | null): RoadBounds | null {
  const box = result?.extent;
  if (!box) return null;
  const { minX, minY, maxX, maxY } = box;
  const values = [minX, minY, maxX, maxY];
  if (values.some(v => typeof v !== "number" || !Number.isFinite(v)))
    return null;
  return { minX, minY, maxX, maxY };
}
export function extentLabel(result: RawRoadQueryResult | null): string {
  switch (result?.extentSource) {
    case "road-layer":
      return "道路中心线走廊（空间检索）";
    case "address":
      return "地址属性并集（按属性检索）";
    case "none":
      return "未解析出范围";
    default:
      return "";
  }
}
export function extentText(result: RawRoadQueryResult | null): string {
  const box = extentOf(result);
  if (!box) return "";
  const fmt = (value: number) => value.toFixed(6);
  return `${fmt(box.minX)}, ${fmt(box.minY)} → ${fmt(box.maxX)}, ${fmt(box.maxY)}`;
}
export const EMPTY_TEXT = EMPTY;
