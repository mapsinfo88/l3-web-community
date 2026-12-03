import {
  readCover,
  readElevation,
  type Measure
} from "@/shared/gis/analysis/section";
export const CLEARANCE_LIMITS = {
  horizontalM: 1,
  verticalM: 0.15,
  depthM: 0.7,
  searchWindowM: 10,
  recordByWarn: 500,
  recordByDist: 100
} as const;
const EARTH_R = 6378137;
export type Position = [number, number];
function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
function project(points: readonly Position[], lat0: number): number[][] {
  const k = Math.cos(toRad(lat0));
  return points.map(([lon, lat]) => [
    toRad(lon) * EARTH_R * k,
    toRad(lat) * EARTH_R
  ]);
}
export function distanceMeters(
  a: readonly [number, number],
  b: readonly [number, number]
): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function polylineLengthMeters(line: readonly Position[]): number {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) {
    total += distanceMeters(line[i - 1], line[i]);
  }
  return total;
}
function distancePointToSegment(
  p: readonly number[],
  a: readonly number[],
  b: readonly number[]
): number {
  const t = closestT(p, a, b);
  return Math.hypot(
    p[0] - (a[0] + t * (b[0] - a[0])),
    p[1] - (a[1] + t * (b[1] - a[1]))
  );
}
export interface AlongPosition {
  fraction: number;
}
export interface NearestResult {
  distanceM: number;
  first: AlongPosition;
  second: AlongPosition;
}
interface LineMetrics {
  planar: number[][];
  cum: number[];
  total: number;
}
function metricsOf(line: readonly Position[], lat0: number): LineMetrics {
  const cum = [0];
  for (let i = 1; i < line.length; i += 1) {
    cum.push(cum[i - 1] + distanceMeters(line[i - 1], line[i]));
  }
  return {
    planar: project(line, lat0),
    cum,
    total: cum[cum.length - 1]
  };
}
function fractionOf(metrics: LineMetrics, meters: number): number {
  return metrics.total === 0 ? 0 : meters / metrics.total;
}
export function nearestBetweenLines(
  first: readonly Position[],
  second: readonly Position[]
): NearestResult | null {
  if (first.length < 2 || second.length < 2) return null;
  const lat0 =
    (first.reduce((sum, p) => sum + p[1], 0) +
      second.reduce((sum, p) => sum + p[1], 0)) /
    (first.length + second.length);
  const a = metricsOf(first, lat0);
  const b = metricsOf(second, lat0);
  let best = Number.POSITIVE_INFINITY;
  let result: NearestResult | null = null;
  for (let i = 0; i < a.planar.length - 1; i += 1) {
    for (let j = 0; j < b.planar.length - 1; j += 1) {
      const gap = segmentGap(
        a.planar[i],
        a.planar[i + 1],
        b.planar[j],
        b.planar[j + 1]
      );
      if (!(gap.distanceM < best)) continue;
      best = gap.distanceM;
      result = {
        distanceM: gap.distanceM,
        first: {
          fraction: fractionOf(
            a,
            a.cum[i] + (a.cum[i + 1] - a.cum[i]) * gap.onFirst
          )
        },
        second: {
          fraction: fractionOf(
            b,
            b.cum[j] + (b.cum[j + 1] - b.cum[j]) * gap.onSecond
          )
        }
      };
    }
  }
  return result;
}
export function segmentGap(
  p1: readonly number[],
  p2: readonly number[],
  p3: readonly number[],
  p4: readonly number[]
): {
  distanceM: number;
  onFirst: number;
  onSecond: number;
} {
  const d1x = p2[0] - p1[0];
  const d1y = p2[1] - p1[1];
  const d2x = p4[0] - p3[0];
  const d2y = p4[1] - p3[1];
  const px = p3[0] - p1[0];
  const py = p3[1] - p1[1];
  const det = d2x * d1y - d1x * d2y;
  if (det !== 0) {
    const t = (d2x * py - d2y * px) / det;
    const s = (d1x * py - d1y * px) / det;
    if (t >= 0 && t <= 1 && s >= 0 && s <= 1) {
      return { distanceM: 0, onFirst: t, onSecond: s };
    }
  }
  const options = [
    {
      distanceM: distancePointToSegment(p1, p3, p4),
      onFirst: 0,
      onSecond: closestT(p1, p3, p4)
    },
    {
      distanceM: distancePointToSegment(p2, p3, p4),
      onFirst: 1,
      onSecond: closestT(p2, p3, p4)
    },
    {
      distanceM: distancePointToSegment(p3, p1, p2),
      onFirst: closestT(p3, p1, p2),
      onSecond: 0
    },
    {
      distanceM: distancePointToSegment(p4, p1, p2),
      onFirst: closestT(p4, p1, p2),
      onSecond: 1
    }
  ];
  return options.reduce((win, item) =>
    item.distanceM < win.distanceM ? item : win
  );
}
function closestT(
  p: readonly number[],
  a: readonly number[],
  b: readonly number[]
): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return 0;
  return Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / lenSq)
  );
}
export function valueAlong(
  values: readonly [number | null, number | null],
  fraction: number
): number | null {
  const [start, end] = values;
  if (start === null || end === null) return null;
  return start + (end - start) * Math.max(0, Math.min(1, fraction));
}
function trimClosedRing(ring: readonly Position[]): Position[] {
  if (ring.length < 2) return ring.slice();
  const first = ring[0];
  const last = ring[ring.length - 1];
  return first[0] === last[0] && first[1] === last[1]
    ? ring.slice(0, -1)
    : ring.slice();
}
export function isUsableRing(ring: readonly Position[]): boolean {
  const pts = trimClosedRing(ring);
  if (pts.length < 3) return false;
  return new Set(pts.map(([x, y]) => `${x},${y}`)).size >= 3;
}
export function polygonAreaM2(ring: readonly Position[]): number | null {
  const pts = trimClosedRing(ring);
  if (pts.length < 3) return null;
  const projected = project(
    pts,
    pts.reduce((sum, p) => sum + p[1], 0) / pts.length
  );
  let sum = 0;
  for (
    let i = 0, j = projected.length - 1;
    i < projected.length;
    j = i, i += 1
  ) {
    sum +=
      (projected[j][0] + projected[i][0]) * (projected[j][1] - projected[i][1]);
  }
  return Math.abs(sum / 2);
}
export interface ClearanceSubject {
  id: string;
  line: readonly Position[];
  elevations: readonly [unknown, unknown];
  diameterMm: number | null;
  covers: readonly [unknown, unknown];
}
export type ClearanceVerdict =
  | "computed"
  | "out-of-window"
  | "no-geometry"
  | "missing-elevation";
export interface ClearanceResult {
  id: string;
  horizontalM: number | null;
  centerDeltaM: number | null;
  verticalM: number | null;
  depthDeltaM: number | null;
  verdict: ClearanceVerdict;
  breaches: string[];
}
function radiusOf(diameterMm: number | null): number | null {
  return diameterMm === null || diameterMm <= 0 ? null : diameterMm / 2000;
}
function usablePair(
  read: (raw: unknown) => Measure,
  pair: readonly [unknown, unknown]
): [number | null, number | null] {
  return pair.map(raw => {
    const measure = read(raw);
    return measure.state === "ok" ? measure.value : null;
  }) as [number | null, number | null];
}
export function clearanceBetween(
  first: ClearanceSubject,
  second: ClearanceSubject
): ClearanceResult {
  const id = `${first.id}\u2194${second.id}`;
  const nearest = nearestBetweenLines(first.line, second.line);
  if (!nearest) {
    return {
      id,
      horizontalM: null,
      centerDeltaM: null,
      verticalM: null,
      depthDeltaM: null,
      verdict: "no-geometry",
      breaches: []
    };
  }
  const horizontalM = nearest.distanceM;
  if (horizontalM > CLEARANCE_LIMITS.searchWindowM) {
    return {
      id,
      horizontalM,
      centerDeltaM: null,
      verticalM: null,
      depthDeltaM: null,
      verdict: "out-of-window",
      breaches: []
    };
  }
  const centerA = valueAlong(
    usablePair(readElevation, first.elevations),
    nearest.first.fraction
  );
  const centerB = valueAlong(
    usablePair(readElevation, second.elevations),
    nearest.second.fraction
  );
  const radiusA = radiusOf(first.diameterMm);
  const radiusB = radiusOf(second.diameterMm);
  const centerDeltaM =
    centerA === null || centerB === null ? null : Math.abs(centerA - centerB);
  const verticalM =
    centerA === null || centerB === null || radiusA === null || radiusB === null
      ? null
      : centerA > centerB
        ? centerA - radiusA - (centerB + radiusB)
        : centerB - radiusB - (centerA + radiusA);
  const coverA = valueAlong(
    usablePair(readCover, first.covers),
    nearest.first.fraction
  );
  const coverB = valueAlong(
    usablePair(readCover, second.covers),
    nearest.second.fraction
  );
  const centerCoverA =
    coverA === null || radiusA === null ? null : coverA + radiusA;
  const centerCoverB =
    coverB === null || radiusB === null ? null : coverB + radiusB;
  const depthDeltaM =
    centerCoverA === null || centerCoverB === null
      ? null
      : Math.abs(centerCoverA - centerCoverB);
  const breaches: string[] = [];
  if (horizontalM < CLEARANCE_LIMITS.horizontalM) {
    breaches.push(
      `水平净距 ${horizontalM.toFixed(2)} m < 限值 ${CLEARANCE_LIMITS.horizontalM} m`
    );
  }
  if (verticalM !== null && verticalM < CLEARANCE_LIMITS.verticalM) {
    breaches.push(
      `垂直净距 ${verticalM.toFixed(2)} m < 限值 ${CLEARANCE_LIMITS.verticalM} m`
    );
  }
  if (depthDeltaM !== null && depthDeltaM < CLEARANCE_LIMITS.depthM) {
    breaches.push(
      `中心埋深差 ${depthDeltaM.toFixed(2)} m < 限值 ${CLEARANCE_LIMITS.depthM} m`
    );
  }
  return {
    id,
    horizontalM,
    centerDeltaM,
    verticalM,
    depthDeltaM,
    verdict:
      centerDeltaM === null || verticalM === null
        ? "missing-elevation"
        : "computed",
    breaches
  };
}
export interface DepthReading {
  label: string;
  coverM: number | null;
  centerCoverM: number | null;
  tooShallow: boolean;
}
export function depthReading(
  raw: unknown,
  diameterMm: number | null,
  label: string
): DepthReading {
  const measure = readCover(raw);
  const cover = measure.state === "ok" ? measure.value : null;
  const radius = radiusOf(diameterMm);
  return {
    label,
    coverM: cover,
    centerCoverM: cover === null || radius === null ? null : cover + radius,
    tooShallow: cover !== null && cover < CLEARANCE_LIMITS.depthM
  };
}
export function pointToPolylineMeters(
  point: Position,
  line: readonly Position[]
): number | null {
  if (line.length < 2) return null;
  const lat0 =
    (point[1] + line.reduce((sum, p) => sum + p[1], 0)) / (line.length + 1);
  const planar = project(line, lat0);
  const p = project([point], lat0)[0];
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < planar.length - 1; i += 1) {
    const d = distancePointToSegment(p, planar[i], planar[i + 1]);
    if (d < best) best = d;
  }
  return best;
}
export function pointInRing(
  point: Position,
  ring: readonly Position[]
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}
export function polylineIntersectsRing(
  line: readonly Position[],
  ring: readonly Position[]
): boolean {
  if (!line.length || ring.length < 3) return false;
  if (line.some(p => pointInRing(p, ring))) return true;
  if (line.length < 2) return false;
  const lat0 = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
  const a = project(line, lat0);
  const b = project(ring, lat0);
  for (let i = 0; i < a.length - 1; i += 1) {
    for (let j = 0, k = b.length - 1; j < b.length; k = j, j += 1) {
      if (segmentGap(a[i], a[i + 1], b[k], b[j]).distanceM === 0) return true;
    }
  }
  return false;
}
export function depthReadings(
  covers: readonly [unknown, unknown],
  diameterMm: number | null,
  labels: readonly [string, string] = ["起点", "终点"]
): DepthReading[] {
  return covers.map((raw, index) =>
    depthReading(raw, diameterMm, labels[index])
  );
}
export interface ClippedPiece {
  readonly points: readonly Position[];
  readonly lengthM: number;
}
const CLIP_EPS = 1e-12;
function crossTOnFirst(
  a: readonly number[],
  b: readonly number[],
  c: readonly number[],
  d: readonly number[]
): number | null {
  const d1x = b[0] - a[0];
  const d1y = b[1] - a[1];
  const d2x = d[0] - c[0];
  const d2y = d[1] - c[1];
  const det = d1x * d2y - d1y * d2x;
  if (det === 0) return null;
  const ox = c[0] - a[0];
  const oy = c[1] - a[1];
  const t = (ox * d2y - oy * d2x) / det;
  const s = (ox * d1y - d1x * oy) / det;
  if (t < 0 || t > 1 || s < 0 || s > 1) return null;
  return t;
}
function pointAt(
  a: readonly number[],
  b: readonly number[],
  t: number
): [number, number] {
  if (t <= 0) return [a[0], a[1]];
  if (t >= 1) return [b[0], b[1]];
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}
export function clipLineToRing(
  line: readonly Position[],
  ring: readonly Position[]
): ClippedPiece[] {
  const pts = trimClosedRing(ring);
  if (pts.length < 3 || line.length < 2) return [];
  const pieces: ClippedPiece[] = [];
  let current: Position[] | null = null;
  const close = (): void => {
    if (!current) return;
    pieces.push({ points: current, lengthM: polylineLengthMeters(current) });
    current = null;
  };
  for (let i = 0; i < line.length - 1; i += 1) {
    const a = line[i];
    const b = line[i + 1];
    const marks: number[] = [0, 1];
    for (let j = pts.length - 1, k = 0; k < pts.length; j = k, k += 1) {
      const t = crossTOnFirst(a, b, pts[j], pts[k]);
      if (t !== null) marks.push(t);
    }
    marks.sort((x, y) => x - y);
    for (let m = 0; m < marks.length - 1; m += 1) {
      const t0 = marks[m];
      const t1 = marks[m + 1];
      if (t1 - t0 < CLIP_EPS) continue;
      if (pointInRing(pointAt(a, b, (t0 + t1) / 2), pts)) {
        if (!current) current = [pointAt(a, b, t0)];
        current.push(pointAt(a, b, t1));
      } else close();
    }
  }
  close();
  return pieces;
}
