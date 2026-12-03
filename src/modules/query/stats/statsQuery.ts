import type { RawStatsResult, StatsBucket, StatsTotals } from "@/api/gis";
import type { StateView } from "@/api/adapters/uiState";
export type StatsMode =
  | "length"
  | "comprehensive"
  | "regionLength"
  | "regionComprehensive";
export type StatsScopeKind = "all" | "view" | "draw";
export type StatsDimension = "material" | "diameter" | "address" | "status";
export interface StatsFilters {
  scope: StatsScopeKind;
  dimension: StatsDimension;
}
export const DEFAULT_STATS_FILTERS: StatsFilters = {
  scope: "all",
  dimension: "material"
};
export interface StatsQueryState {
  filters: StatsFilters;
  result: RawStatsResult | null;
  view: StateView;
  loading: boolean;
  searched: boolean;
}
export function isRegionMode(mode: StatsMode): boolean {
  return mode === "regionLength" || mode === "regionComprehensive";
}
export function isComprehensive(mode: StatsMode): boolean {
  return mode === "comprehensive" || mode === "regionComprehensive";
}
export function defaultFiltersFor(mode: StatsMode): StatsFilters {
  return {
    scope: isRegionMode(mode) ? "view" : "all",
    dimension: "material"
  };
}
export const DIMENSION_LABELS: Record<StatsDimension, string> = {
  material: "材质",
  diameter: "管径",
  address: "地址",
  status: "状态"
};
export function bucketsOf(
  result: RawStatsResult | null,
  dimension: StatsDimension
): StatsBucket[] {
  if (!result) return [];
  switch (dimension) {
    case "diameter":
      return result.byDiameter ?? [];
    case "address":
      return result.byAddress ?? [];
    case "status":
      return result.byStatus ?? [];
    default:
      return result.byMaterial ?? [];
  }
}
export function shareText(share: number | undefined): string {
  if (typeof share !== "number" || !Number.isFinite(share) || share <= 0)
    return "—";
  const percent = share * 100;
  if (percent < 0.1) return "<0.1%";
  return `${percent.toFixed(1)}%`;
}
export function lengthText(meters: number | undefined): string {
  if (typeof meters !== "number" || !Number.isFinite(meters) || meters <= 0)
    return "0";
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}
export function barWidth(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(2, Math.round((value / max) * 100));
}
export function bucketValue(bucket: StatsBucket): number {
  if (typeof bucket.length === "number") return bucket.length;
  if (typeof bucket.count === "number") return bucket.count;
  if (typeof bucket.lineCount === "number") return bucket.lineCount;
  return 0;
}
export function bucketDetail(bucket: StatsBucket): string {
  const parts: string[] = [];
  if (typeof bucket.lineCount === "number")
    parts.push(`${bucket.lineCount} 段`);
  if (typeof bucket.pointCount === "number" && bucket.pointCount > 0)
    parts.push(`${bucket.pointCount} 个点`);
  if (typeof bucket.count === "number") parts.push(`${bucket.count} 个`);
  if (typeof bucket.length === "number") parts.push(lengthText(bucket.length));
  parts.push(shareText(bucket.share));
  return parts.join(" · ");
}
export interface TotalsCard {
  label: string;
  value: string;
  hint: string;
}
export function totalsCards(
  totals: StatsTotals | null | undefined
): TotalsCard[] {
  if (!totals) return [];
  return [
    {
      label: "管段总长",
      value: lengthText(totals.totalLength),
      hint: `平均每段 ${lengthText(totals.avgLength)}`
    },
    {
      label: "管段",
      value: `${totals.lineCount}`,
      hint: "条"
    },
    {
      label: "管点",
      value: `${totals.pointCount}`,
      hint: `其中阀门 ${totals.valveCount}`
    },
    {
      label: "地址",
      value: `${totals.addressCount}`,
      hint: "个不同地址（ROAD 列为空）"
    }
  ];
}
export interface StatsScopeRequest {
  rings?: number[][][];
  bbox?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  scope?: StatsScopeKind;
  dimension?: StatsDimension;
}
export interface DistrictShape {
  name: string;
  rings: number[][][];
  parts: number;
  bbox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}
function ringsOfPolygon(coords: unknown): number[][][] {
  if (!Array.isArray(coords)) return [];
  const rings: number[][][] = [];
  for (const ring of coords) {
    if (!Array.isArray(ring)) continue;
    const points: number[][] = [];
    for (const point of ring) {
      if (!Array.isArray(point)) continue;
      const x = Number(point[0]);
      const y = Number(point[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
    }
    if (points.length >= 3) rings.push(points);
  }
  return rings;
}
function bboxOfRings(rings: number[][][]): DistrictShape["bbox"] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY };
}
function areaOfRings(rings: number[][][]): number {
  const outer = rings[0] ?? [];
  let area = 0;
  for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
    area += outer[j][0] * outer[i][1] - outer[i][0] * outer[j][1];
  }
  return Math.abs(area / 2);
}
export function districtShapes(
  collection: {
    features?: Array<{
      geometry?: unknown;
      properties?: unknown;
    }>;
  } | null
): DistrictShape[] {
  const features = Array.isArray(collection?.features)
    ? collection.features
    : [];
  const out: DistrictShape[] = [];
  for (const feature of features) {
    const geometry = feature?.geometry as
      | {
          type?: string;
          coordinates?: unknown;
        }
      | undefined;
    if (!geometry) continue;
    const properties = (feature?.properties ?? {}) as Record<string, unknown>;
    const name = String(properties.NAME ?? properties.name ?? "").trim();
    if (!name) continue;
    let rings: number[][][] = [];
    let parts = 1;
    if (geometry.type === "Polygon") {
      rings = ringsOfPolygon(geometry.coordinates);
    } else if (
      geometry.type === "MultiPolygon" &&
      Array.isArray(geometry.coordinates)
    ) {
      parts = geometry.coordinates.length;
      let best: number[][][] = [];
      for (const polygon of geometry.coordinates) {
        const candidate = ringsOfPolygon(polygon);
        if (areaOfRings(candidate) > areaOfRings(best)) best = candidate;
      }
      rings = best;
    }
    if (rings.length === 0) continue;
    out.push({ name, rings, parts, bbox: bboxOfRings(rings) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "zh"));
}
export function pointInRings(
  rings: number[][][],
  x: number,
  y: number
): boolean {
  if (!rings.length) return true;
  if (!inRing(rings[0], x, y)) return false;
  for (let i = 1; i < rings.length; i++) {
    if (inRing(rings[i], x, y)) return false;
  }
  return true;
}
function inRing(ring: number[][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > y !== yj > y;
    if (crosses && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}
export function emptyNote(result: RawStatsResult | null): string {
  if (!result) return "";
  if (result.totals.lineCount === 0 && result.totals.pointCount === 0) {
    return result.scope === "all"
      ? "库里没有可统计的要素"
      : "该范围内没有命中要素（换个大一点的范围试试）";
  }
  return "";
}
