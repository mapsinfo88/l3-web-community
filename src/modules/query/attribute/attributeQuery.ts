import type {
  AttributeApplied,
  AttributeQueryParams,
  RawAttributeQueryResult
} from "@/api/gis";
import type { StateView } from "@/api/adapters/uiState";
import {
  filterFeatures,
  filterRows,
  kindCounts,
  kindLabel,
  tableRows,
  type QueryBounds,
  type QueryFeature,
  type QueryKindFilter,
  type QueryKindCounts,
  type QueryRow
} from "../shared/rows";
export type AttributeTarget = "line" | "point";
export type AttributeFilterKey =
  | "material"
  | "minDiameter"
  | "maxDiameter"
  | "pointType"
  | "feature"
  | "onoff";
export interface AttributeFilters {
  target: AttributeTarget;
  material: string;
  minDiameter: number | null;
  maxDiameter: number | null;
  pointType: string;
  feature: string;
  onoff: string;
  rings: number[][][] | null;
  limit: number;
}
export const LIMIT_MAX = 3000;
export const LIMIT_DEFAULT = 2000;
export const LIMIT_MIN = 100;
export const LIMIT_PRESETS: readonly number[] = [500, LIMIT_DEFAULT, LIMIT_MAX];
export const MAX_DIAMETER = 10000;
export const EMPTY_FILTERS: AttributeFilters = {
  target: "line",
  material: "",
  minDiameter: null,
  maxDiameter: null,
  pointType: "",
  feature: "",
  onoff: "",
  rings: null,
  limit: LIMIT_DEFAULT
};
export interface AttributeQueryState {
  filters: AttributeFilters;
  result: RawAttributeQueryResult | null;
  kind: QueryKindFilter;
  view: StateView;
  loading: boolean;
  searched: boolean;
}
export interface AttributeCheck {
  ok: boolean;
  value: AttributeQueryParams;
  error: string;
  conditions: number;
}
function clean(value: string): string {
  return String(value ?? "").trim();
}
function hasRings(rings?: number[][][] | null): boolean {
  return !!rings?.length && !!rings[0]?.length;
}
export function conditionKeysFor(
  target: AttributeTarget
): readonly AttributeFilterKey[] {
  return target === "line"
    ? (["material", "minDiameter", "maxDiameter"] as const)
    : (["pointType", "feature", "onoff"] as const);
}
export function hasAnyCondition(
  filters: AttributeFilters,
  rings?: number[][][] | null
): boolean {
  if (hasRings(rings) || hasRings(filters.rings)) return true;
  if (filters.target === "line") {
    return (
      clean(filters.material) !== "" ||
      typeof filters.minDiameter === "number" ||
      typeof filters.maxDiameter === "number"
    );
  }
  return (
    clean(filters.pointType) !== "" ||
    clean(filters.feature) !== "" ||
    clean(filters.onoff) !== ""
  );
}
export function diameterRangeError(
  min: number | null,
  max: number | null
): string {
  for (const [raw, label] of [
    [min, "管径下限"],
    [max, "管径上限"]
  ] as const) {
    if (raw === null || raw === undefined) continue;
    if (!Number.isFinite(raw) || raw < 0 || raw > MAX_DIAMETER) {
      return `${label}应在 0 ~ ${MAX_DIAMETER} mm 之间`;
    }
  }
  if (typeof min === "number" && typeof max === "number" && min > max) {
    return "管径下限不能大于上限";
  }
  return "";
}
export function normalizeLimit(value: number | null | undefined): {
  ok: boolean;
  value: number;
  error: string;
} {
  if (value === null || value === undefined) {
    return { ok: true, value: LIMIT_DEFAULT, error: "" };
  }
  if (!Number.isFinite(value) || value < 1) {
    return { ok: false, value: LIMIT_DEFAULT, error: "单层上限需要是正数" };
  }
  return {
    ok: true,
    value: Math.min(Math.floor(value), LIMIT_MAX),
    error: ""
  };
}
export function normalizeAttributeFilters(
  filters: AttributeFilters,
  rings?: number[][][] | null
): AttributeCheck {
  const value: AttributeQueryParams = { target: filters.target };
  let conditions = 0;
  const limit = normalizeLimit(filters.limit);
  if (!limit.ok) {
    return { ok: false, value, error: limit.error, conditions: 0 };
  }
  value.limit = limit.value;
  if (filters.target === "line") {
    const material = clean(filters.material);
    if (material) {
      value.material = material;
      conditions += 1;
    }
    const rangeError = diameterRangeError(
      filters.minDiameter,
      filters.maxDiameter
    );
    if (rangeError) {
      return { ok: false, value, error: rangeError, conditions };
    }
    if (typeof filters.minDiameter === "number") {
      value.minDiameter = filters.minDiameter;
      conditions += 1;
    }
    if (typeof filters.maxDiameter === "number") {
      value.maxDiameter = filters.maxDiameter;
      conditions += 1;
    }
  } else {
    const pointType = clean(filters.pointType);
    if (pointType) {
      value.pointType = pointType;
      conditions += 1;
    }
    const feature = clean(filters.feature);
    if (feature) {
      value.feature = feature;
      conditions += 1;
    }
    const onoff = clean(filters.onoff);
    if (onoff) {
      value.onoff = onoff;
      conditions += 1;
    }
  }
  const scope = hasRings(rings) ? rings : filters.rings;
  if (hasRings(scope)) {
    value.rings = scope as number[][][];
    conditions += 1;
  }
  if (conditions === 0) {
    return {
      ok: false,
      value,
      error:
        filters.target === "line"
          ? "至少填一个管段条件（材质 / 管径区间 / 地图框选）"
          : "至少填一个管点条件（管点类型 / 节点类型 / 状态 / 地图框选）",
      conditions: 0
    };
  }
  return { ok: true, value, error: "", conditions };
}
export function switchTarget(
  filters: AttributeFilters,
  target: AttributeTarget
): AttributeFilters {
  if (target === "line") {
    if (
      filters.target === "line" &&
      filters.pointType === "" &&
      filters.feature === "" &&
      filters.onoff === ""
    ) {
      return filters;
    }
    return {
      ...filters,
      target,
      pointType: "",
      feature: "",
      onoff: ""
    };
  }
  if (
    filters.target === "point" &&
    filters.material === "" &&
    filters.minDiameter === null &&
    filters.maxDiameter === null
  ) {
    return filters;
  }
  return {
    ...filters,
    target,
    material: "",
    minDiameter: null,
    maxDiameter: null
  };
}
export function attributeRows(
  result: RawAttributeQueryResult | null
): QueryRow[] {
  if (!result) return [];
  return tableRows(result.lines?.features, result.points?.features);
}
export function attributeFeatures(
  result: RawAttributeQueryResult | null
): QueryFeature[] {
  if (!result) return [];
  const lines = Array.isArray(result.lines?.features)
    ? result.lines.features
    : [];
  const points = Array.isArray(result.points?.features)
    ? result.points.features
    : [];
  return [...lines, ...points];
}
export { filterRows, filterFeatures, kindCounts };
export function attributeBounds(
  result: RawAttributeQueryResult | null
): QueryBounds | null {
  const box = result?.applied?.bbox;
  if (box) {
    const values = [box.minX, box.minY, box.maxX, box.maxY];
    if (values.every(v => typeof v === "number" && Number.isFinite(v))) {
      return { minX: box.minX, minY: box.minY, maxX: box.maxX, maxY: box.maxY };
    }
  }
  return null;
}
export function appliedLabels(
  applied: AttributeApplied | null | undefined
): string[] {
  if (!applied) return [];
  const labels: string[] = [];
  const targetText = applied.target === "point" ? "管点" : "管段";
  labels.push(targetText);
  if (applied.material) labels.push(`材质 ${applied.material}`);
  if (
    typeof applied.minDiameter === "number" ||
    typeof applied.maxDiameter === "number"
  ) {
    const min =
      typeof applied.minDiameter === "number" ? applied.minDiameter : "不限";
    const max =
      typeof applied.maxDiameter === "number" ? applied.maxDiameter : "不限";
    labels.push(`管径 ${min} ~ ${max} mm`);
  }
  if (applied.pointType) labels.push(`管点类型 ${applied.pointType}`);
  if (applied.feature) labels.push(`节点类型 ${applied.feature}`);
  if (applied.onoff) labels.push(`状态 ${applied.onoff}`);
  if (applied.rings && applied.rings.length) labels.push("地图框选范围");
  return labels;
}
export function truncated(result: RawAttributeQueryResult | null): boolean {
  return !!result && (result.truncated?.lines || result.truncated?.points);
}
export function truncationNotes(
  result: RawAttributeQueryResult | null
): string[] {
  if (!result) return [];
  const limit = result.summary?.limit ?? LIMIT_DEFAULT;
  const notes: string[] = [];
  if (result.truncated?.lines) {
    notes.push(`管段命中数到达单层上限（${limit} 条），这一层可能不完整`);
  }
  if (result.truncated?.points) {
    notes.push(`管点命中数到达单层上限（${limit} 条），这一层可能不完整`);
  }
  return notes;
}
export interface KindOption {
  key: QueryKindFilter;
  label: string;
  count: number;
}
export function kindOptions(
  target: AttributeTarget,
  counts: QueryKindCounts
): KindOption[] {
  if (target === "line") return [];
  return [
    { key: "point", label: "管点", count: counts.point },
    { key: "valve", label: "阀门", count: counts.valve }
  ];
}
export function defaultKindFor(target: AttributeTarget): QueryKindFilter {
  return target === "line" ? "line" : "point";
}
const CSV_HEADER = [
  "类型",
  "OBJECTID",
  "材质",
  "管径/规格",
  "状态",
  "长度(米)",
  "详情"
] as const;
function csvCell(value: string): string {
  if (!/[",\r\n]/.test(value)) return value;
  return `"${value.replace(/"/g, '""')}"`;
}
export function rowsToCsv(rows: readonly QueryRow[]): string {
  const lines = [CSV_HEADER.join(",")];
  for (const row of rows) {
    lines.push(
      [
        kindLabel(row),
        row.objectid,
        row.material,
        row.diameter,
        row.status,
        row.length === null ? "" : row.length.toFixed(1),
        row.detail
      ]
        .map(value => csvCell(String(value)))
        .join(",")
    );
  }
  return lines.join("\r\n");
}
function pad2(value: number): string {
  return String(value).padStart(2, "0");
}
export function attributeCsvName(
  target: AttributeTarget,
  now: Date = new Date()
): string {
  const day = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  const time = `${pad2(now.getHours())}${pad2(now.getMinutes())}`;
  const kind = target === "line" ? "管段" : "管点";
  return `属性查询_${kind}_${day}-${time}.csv`;
}
