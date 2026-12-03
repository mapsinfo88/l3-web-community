import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
export type QueryFeature =
  | RawFeature<RawPipeProperties>
  | RawFeature<RawPointProperties>;
export type QueryKindFilter = "all" | "line" | "point" | "valve";
export interface QueryRow {
  key: string;
  kind: "line" | "point";
  objectid: string;
  road: string;
  material: string;
  diameter: string;
  length: number | null;
  status: string;
  detail: string;
  pointType: string;
  isValve: boolean;
  feature: QueryFeature;
}
export interface QueryBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
const EMPTY = "—";
function text(value: unknown): string {
  if (value === null || value === undefined) return EMPTY;
  const s = String(value).trim();
  return s === "" ? EMPTY : s;
}
function toLength(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
export function pipeRow(feature: RawFeature<RawPipeProperties>): QueryRow {
  const p = feature.properties ?? ({} as RawPipeProperties);
  return {
    key: `line-${text(p.OBJECTID)}`,
    kind: "line",
    objectid: text(p.OBJECTID),
    road: text(p.ROAD),
    material: text(p.MATERIAL),
    diameter: text(p.D_S),
    length: toLength(p.LLENGTH),
    status: text(p.STATUS),
    detail: `${text(p.S_POINT)} → ${text(p.E_POINT)}`,
    pointType: "",
    isValve: false,
    feature
  };
}
export function pointRow(feature: RawFeature<RawPointProperties>): QueryRow {
  const p = feature.properties ?? ({} as RawPointProperties);
  const pointType =
    p.SCODE === null || p.SCODE === undefined ? "" : String(p.SCODE).trim();
  return {
    key: `point-${text(p.OBJECTID)}`,
    kind: "point",
    objectid: text(p.OBJECTID),
    road: text(p.ROAD),
    material: text(p.MATERIAL),
    diameter: text(p.SPEC),
    length: null,
    status: text(p.ONOFF) === EMPTY ? text(p.STAURS) : text(p.ONOFF),
    detail: `${text(p.SCODE)} / ${text(p.FEATURE)} / ${text(p.PNO)}`,
    pointType,
    isValve: pointType === "阀门",
    feature
  };
}
export function tableRows(
  lines: RawFeature<RawPipeProperties>[] | undefined,
  points: RawFeature<RawPointProperties>[] | undefined
): QueryRow[] {
  return [
    ...(Array.isArray(lines) ? lines.map(pipeRow) : []),
    ...(Array.isArray(points) ? points.map(pointRow) : [])
  ];
}
export interface QueryKindCounts {
  all: number;
  line: number;
  point: number;
  valve: number;
}
export function kindCounts(rows: readonly QueryRow[]): QueryKindCounts {
  let line = 0;
  let point = 0;
  let valve = 0;
  for (const row of rows) {
    if (row.kind === "line") {
      line += 1;
      continue;
    }
    point += 1;
    if (row.isValve) valve += 1;
  }
  return { all: rows.length, line, point, valve };
}
export function filterRows(
  rows: readonly QueryRow[],
  filter: QueryKindFilter
): QueryRow[] {
  switch (filter) {
    case "line":
      return rows.filter(row => row.kind === "line");
    case "point":
      return rows.filter(row => row.kind === "point");
    case "valve":
      return rows.filter(row => row.isValve);
    default:
      return [...rows];
  }
}
export function kindLabel(row: QueryRow): string {
  if (row.kind === "line") return "管段";
  return row.isValve ? "阀门" : "节点";
}
export function filterFeatures(
  features: readonly QueryFeature[],
  filter: QueryKindFilter
): QueryFeature[] {
  if (filter === "all") return [...features];
  return features.filter(feature => {
    const isPoint =
      (
        feature.geometry as
          | {
              type?: string;
            }
          | undefined
      )?.type === "Point";
    if (filter === "line") return !isPoint;
    if (filter === "point") return isPoint;
    const scode = (feature.properties as RawPointProperties | undefined)?.SCODE;
    return isPoint && typeof scode === "string" && scode.trim() === "阀门";
  });
}
function collectCoords(node: unknown, out: number[][]): void {
  if (!Array.isArray(node)) return;
  const x = node[0];
  const y = node[1];
  if (
    typeof x === "number" &&
    typeof y === "number" &&
    Number.isFinite(x) &&
    Number.isFinite(y)
  ) {
    out.push([x, y]);
    return;
  }
  for (const child of node) collectCoords(child, out);
}
export function boundsOfFeatures(
  features: readonly {
    geometry?: {
      coordinates?: unknown;
    } | null;
  }[]
): QueryBounds | null {
  const coords: number[][] = [];
  for (const feature of features) {
    const geometry = feature?.geometry as Record<string, unknown> | undefined;
    collectCoords(geometry?.coordinates, coords);
  }
  if (coords.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of coords) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}
export function boundsPair(
  bounds: QueryBounds | null
): [[number, number], [number, number]] | null {
  if (!bounds) return null;
  return [
    [bounds.minX, bounds.minY],
    [bounds.maxX, bounds.maxY]
  ];
}
