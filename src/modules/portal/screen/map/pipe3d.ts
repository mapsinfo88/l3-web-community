import type {
  RawFeature,
  RawFeatureCollection,
  RawPipeProperties
} from "@/api/gis";
import { valueAlong } from "@/shared/gis/analysis/measure";
import { MATERIAL_CLASSES } from "@/shared/gis/layers/classifyPaint";
import { asNumber } from "../overviewViewModel";
import { pipeBandOf } from "./pipeChains";
export const PIPE_EXAGGERATION_DEFAULT = 6;
export const PIPE_EXAGGERATION_TRUE = 1;
export const ELEVATION_CLAMP_MAX = 200;
export const PIPE_MAX_LIFT_PER_FACTOR = 10;
export type Pipe3dKind = "value" | "missing" | "bad";
export interface Pipe3dPath {
  path: [number, number, number][];
  kind: Pipe3dKind;
  color: [number, number, number, number];
  width: number;
  dash: boolean;
  endpoints: [number, number];
  objectId: number | null;
}
export interface Pipe3dCounts {
  total: number;
  value: number;
  missing: number;
  bad: number;
  invalid: number;
}
export interface Pipe3dResult {
  paths: Pipe3dPath[];
  counts: Pipe3dCounts;
  elevation: {
    min: number;
    max: number;
  } | null;
  exaggeration: number;
  baseElevation: number;
  maxLift: number;
}
export interface Pipe3dStatus {
  active: boolean;
  overlay: boolean;
  counts: Pipe3dCounts;
  elevation: {
    min: number;
    max: number;
  } | null;
  exaggeration: number;
  baseElevation: number;
  maxLift: number;
}
const WIDTH_BY_BAND = [2, 3, 4, 5, 6] as const;
const COLOR_MISSING: [number, number, number] = [132, 142, 158];
const COLOR_BAD: [number, number, number] = [255, 165, 60];
function hexToRgb(hex: string): [number, number, number] {
  const v = Number.parseInt(hex.replace("#", ""), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function materialColor(material: string | null): [number, number, number] {
  const index = MATERIAL_CLASSES.findIndex(c => c.key === material);
  return hexToRgb(MATERIAL_CLASSES[index < 0 ? 3 : index].color);
}
function endpointElevation(value: unknown): number | null {
  const n = asNumber(value);
  return n === null || n <= 0 ? null : n;
}
function coordsOf(
  feature: RawFeature<RawPipeProperties>
): [number, number][] | null {
  const coordinates = (
    feature?.geometry as
      | {
          coordinates?: unknown;
        }
      | undefined
  )?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const out: [number, number][] = [];
  for (const point of coordinates) {
    if (!Array.isArray(point)) return null;
    const lng = Number(point[0]);
    const lat = Number(point[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    out.push([lng, lat]);
  }
  return out.length >= 2 ? out : null;
}
function fractionsOf(points: [number, number][]): number[] {
  const dist = [0];
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    dist.push(dist[i - 1] + Math.hypot(dx, dy));
  }
  const total = dist[dist.length - 1];
  return total > 0
    ? dist.map(d => d / total)
    : dist.map((_, i) => i / (points.length - 1));
}
function medianOf(sorted: number[]): number {
  const n = sorted.length;
  if (!n) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
interface PreparedSegment {
  points: [number, number][];
  pair: readonly [number, number];
  kind: Pipe3dKind;
  fractions: number[];
  band: number;
  rgb: [number, number, number];
  objectId: number | null;
}
export function buildPipe3dPaths(
  collection: RawFeatureCollection<RawPipeProperties> | null,
  exaggeration: number = PIPE_EXAGGERATION_DEFAULT
): Pipe3dResult {
  const counts: Pipe3dCounts = {
    total: 0,
    value: 0,
    missing: 0,
    bad: 0,
    invalid: 0
  };
  let min = Infinity;
  let max = -Infinity;
  const factor =
    Number.isFinite(exaggeration) && exaggeration > 0
      ? exaggeration
      : PIPE_EXAGGERATION_DEFAULT;
  const maxLift = PIPE_MAX_LIFT_PER_FACTOR * factor;
  const prepared: PreparedSegment[] = [];
  const samples: number[] = [];
  for (const feature of collection?.features ?? []) {
    counts.total += 1;
    const points = coordsOf(feature);
    if (!points) {
      counts.invalid += 1;
      continue;
    }
    const props = feature.properties ?? ({} as RawPipeProperties);
    const start = endpointElevation(props.S_H);
    const end = endpointElevation(props.E_H);
    let kind: Pipe3dKind = "value";
    if (start === null || end === null) kind = "missing";
    else if (start > ELEVATION_CLAMP_MAX || end > ELEVATION_CLAMP_MAX)
      kind = "bad";
    const pair: readonly [number, number] =
      kind === "missing"
        ? [0, 0]
        : [
            Math.min(start ?? 0, ELEVATION_CLAMP_MAX),
            Math.min(end ?? 0, ELEVATION_CLAMP_MAX)
          ];
    if (kind === "value") {
      min = Math.min(min, pair[0], pair[1]);
      max = Math.max(max, pair[0], pair[1]);
      samples.push(pair[0], pair[1]);
    }
    prepared.push({
      points,
      pair,
      kind,
      fractions: fractionsOf(points),
      band: pipeBandOf(asNumber(props.D_S)),
      rgb:
        kind === "missing"
          ? COLOR_MISSING
          : kind === "bad"
            ? COLOR_BAD
            : materialColor(props.MATERIAL ?? null),
      objectId: asNumber(props.OBJECTID)
    });
    counts[kind] += 1;
  }
  const baseElevation = medianOf(samples.sort((a, b) => a - b));
  const liftOf = (h: number): number =>
    Math.min(maxLift, Math.max(0, (h - baseElevation) * factor));
  const paths: Pipe3dPath[] = prepared.map(segment => ({
    path: segment.points.map(([lng, lat], i) => [
      lng,
      lat,
      liftOf(valueAlong(segment.pair, segment.fractions[i]) ?? 0)
    ]),
    kind: segment.kind,
    color: [...segment.rgb, segment.kind === "value" ? 235 : 215] as [
      number,
      number,
      number,
      number
    ],
    width: WIDTH_BY_BAND[segment.band] ?? 2,
    dash: segment.kind !== "value",
    endpoints: [segment.pair[0], segment.pair[1]],
    objectId: segment.objectId
  }));
  return {
    paths,
    counts,
    elevation:
      Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null,
    exaggeration: factor,
    baseElevation,
    maxLift
  };
}
