import type { RawFeature, RawPointProperties } from "@/api/gis";
import type { StateView } from "@/api/adapters/uiState";
import { pointInRings } from "../stats/statsQuery";
export interface DeviceRow {
  key: string;
  code: string;
  type: string;
  category: string;
  onoff: string;
  lng: number;
  lat: number;
  raw: RawFeature<RawPointProperties>;
}
export type DeviceScope = "all" | "view" | "draw";
export interface DeviceFilters {
  scope: DeviceScope;
  types: string[];
  rings?: number[][][];
}
export const DEFAULT_DEVICE_FILTERS: DeviceFilters = {
  scope: "all",
  types: []
};
export interface DeviceBucket {
  key: string;
  count: number;
  share: number;
}
export interface DeviceStats {
  rows: DeviceRow[];
  total: number;
  byType: DeviceBucket[];
  byCategory: DeviceBucket[];
  scopeNote: string;
}
export interface DeviceQueryState {
  filters: DeviceFilters;
  result: DeviceStats | null;
  view: StateView;
  loading: boolean;
  searched: boolean;
}
export const DEVICE_STATUS_NOTE =
  "统计范围是地图上已加载的管点。阀门开关大量为空，空表示「未知」，不是「关闭」。";
export const LEGACY_DEVICE_TYPES: readonly string[] = [
  "测压点",
  "阀门",
  "节点",
  "排泥阀",
  "排气阀",
  "其它管点",
  "水表",
  "水库",
  "消防栓",
  "用户"
];
const EMPTY_TYPE = "（未标注类型）";
function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}
export function deviceRows(
  points: readonly RawFeature<RawPointProperties>[]
): DeviceRow[] {
  const rows: DeviceRow[] = [];
  for (const raw of points) {
    const geometry = raw.geometry as
      | {
          coordinates?: unknown;
        }
      | undefined;
    const coords = geometry?.coordinates;
    if (!Array.isArray(coords)) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const properties = raw.properties;
    rows.push({
      key: String(properties?.OBJECTID ?? `${lng},${lat}`),
      code: text(properties?.PNO),
      type: text(properties?.SCODE) || EMPTY_TYPE,
      category: text(properties?.FEATURE),
      onoff: text(properties?.ONOFF),
      lng,
      lat,
      raw
    });
  }
  return rows;
}
export function rowsInScope(
  rows: readonly DeviceRow[],
  filters: DeviceFilters,
  geometry: {
    view?: {
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
    } | null;
  }
): DeviceRow[] {
  if (filters.scope === "view") {
    const view = geometry.view;
    if (!view) return [];
    return rows.filter(
      row =>
        row.lng >= view.minX &&
        row.lng <= view.maxX &&
        row.lat >= view.minY &&
        row.lat <= view.maxY
    );
  }
  if (filters.scope === "draw") {
    const rings = filters.rings;
    if (!rings?.length) return [];
    return rows.filter(row => pointInRings(rings, row.lng, row.lat));
  }
  return [...rows];
}
function buckets(
  rows: readonly DeviceRow[],
  keyOf: (row: DeviceRow) => string
): DeviceBucket[] {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  const total = rows.length;
  return [...map.entries()]
    .map(([key, count]) => ({
      key,
      count,
      share: total === 0 ? 0 : Math.round((count / total) * 1000) / 1000
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "zh"));
}
function typeBuckets(
  rows: readonly DeviceRow[],
  expected: readonly string[]
): DeviceBucket[] {
  const counted = buckets(rows, row => row.type);
  const byKey = new Map(counted.map(item => [item.key, item]));
  const keys = [...new Set([...expected, ...counted.map(item => item.key)])];
  return keys
    .map(key => byKey.get(key) ?? { key, count: 0, share: 0 })
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "zh"));
}
export function computeDeviceStats(
  rows: readonly DeviceRow[],
  filters: DeviceFilters,
  geometry: {
    view?: {
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
    } | null;
  }
): DeviceStats {
  const scoped = rowsInScope(rows, filters, geometry);
  const picked = filters.types.filter(Boolean);
  const filtered = picked.length
    ? scoped.filter(row => picked.includes(row.type))
    : scoped;
  return {
    rows: filtered,
    total: filtered.length,
    byType: typeBuckets(filtered, picked.length ? picked : LEGACY_DEVICE_TYPES),
    byCategory: buckets(filtered, row => row.category || "（未标注节点类型）"),
    scopeNote: scopeNote(filters)
  };
}
function scopeNote(filters: DeviceFilters): string {
  if (filters.scope === "view") {
    return "视野口径：只统计当前地图视野矩形内的管点（前端按已装载坐标判定）。";
  }
  if (filters.scope === "draw") {
    return "绘制范围口径：按图上画出的多边形做「点在面内」判定；矩形与圆都换算成同一种环，圆是 64 边形近似。";
  }
  return "全网口径：统计地图上已加载的全部管点。";
}
export function deviceTypes(rows: readonly DeviceRow[]): string[] {
  const counter = new Map<string, number>();
  for (const row of rows) {
    counter.set(row.type, (counter.get(row.type) ?? 0) + 1);
  }
  const extras = [...counter.entries()]
    .filter(([type]) => !LEGACY_DEVICE_TYPES.includes(type))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh"))
    .map(([type]) => type);
  return [...LEGACY_DEVICE_TYPES, ...extras];
}
export function emptyDeviceState(): DeviceQueryState {
  return {
    filters: { ...DEFAULT_DEVICE_FILTERS, types: [] },
    result: null,
    view: { state: "ready", message: "", retryable: false },
    loading: false,
    searched: false
  };
}
