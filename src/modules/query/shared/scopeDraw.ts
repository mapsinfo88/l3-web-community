import {
  distanceMeters,
  polygonAreaM2,
  type Position
} from "@/shared/gis/analysis/measure";
export type ScopeShape = "rect" | "polygon" | "circle";
export interface ScopeLngLat {
  lng: number;
  lat: number;
}
export interface ScopeDraw {
  shape: ScopeShape;
  points: ScopeLngLat[];
  cursor: ScopeLngLat | null;
  done: boolean;
}
export const SCOPE_SHAPES: readonly {
  key: ScopeShape;
  label: string;
  hint: string;
}[] = [
  { key: "rect", label: "矩形", hint: "在图上按住并拖动，松开即出范围" },
  { key: "polygon", label: "多边形", hint: "逐点点击围出边界，双击闭合" },
  { key: "circle", label: "圆", hint: "从圆心向外拖出半径，松开即出范围" }
];
export const MAX_SCOPE_VERTICES = 60;
const CIRCLE_SEGMENTS = 64;
const EARTH_RADIUS = 6378137;
export function startDraw(shape: ScopeShape): ScopeDraw {
  return { shape, points: [], cursor: null, done: false };
}
function samePoint(a: ScopeLngLat, b: ScopeLngLat): boolean {
  return a.lng === b.lng && a.lat === b.lat;
}
export function addPoint(draw: ScopeDraw, point: ScopeLngLat): ScopeDraw {
  if (draw.done) return draw;
  if (!Number.isFinite(point.lng) || !Number.isFinite(point.lat)) return draw;
  if (draw.shape === "polygon") {
    if (draw.points.length >= MAX_SCOPE_VERTICES) return draw;
    return { ...draw, points: [...draw.points, point], cursor: null };
  }
  if (draw.points.length === 0) {
    return { ...draw, points: [point], cursor: point };
  }
  const anchor = draw.points[0];
  if (samePoint(anchor, point)) return draw;
  return { ...draw, points: [anchor, point], cursor: point, done: true };
}
export function moveCursor(draw: ScopeDraw, point: ScopeLngLat): ScopeDraw {
  if (draw.done) return draw;
  if (!Number.isFinite(point.lng) || !Number.isFinite(point.lat)) return draw;
  return { ...draw, cursor: point };
}
export function finishDraw(draw: ScopeDraw): ScopeDraw {
  if (draw.done) return draw;
  const enough = draw.shape === "polygon" ? 3 : 2;
  return draw.points.length >= enough ? { ...draw, done: true } : draw;
}
export function dropRepeatedTail(draw: ScopeDraw): ScopeDraw {
  const points = [...draw.points];
  while (
    points.length >= 2 &&
    samePoint(points[points.length - 1], points[points.length - 2])
  ) {
    points.pop();
  }
  return { ...draw, points };
}
function destination(
  center: ScopeLngLat,
  distance: number,
  bearing: number
): ScopeLngLat {
  const delta = distance / EARTH_RADIUS;
  const phi1 = (center.lat * Math.PI) / 180;
  const lambda1 = (center.lng * Math.PI) / 180;
  const sinPhi2 =
    Math.sin(phi1) * Math.cos(delta) +
    Math.cos(phi1) * Math.sin(delta) * Math.cos(bearing);
  const phi2 = Math.asin(Math.min(1, Math.max(-1, sinPhi2)));
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * sinPhi2
    );
  return {
    lng: (lambda2 * 180) / Math.PI,
    lat: (phi2 * 180) / Math.PI
  };
}
function closedRing(points: readonly ScopeLngLat[]): number[][] {
  if (!points.length) return [];
  const ring = points.map(point => [point.lng, point.lat]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([...first]);
  return ring;
}
function rectRing(a: ScopeLngLat, b: ScopeLngLat): number[][] {
  const minX = Math.min(a.lng, b.lng);
  const maxX = Math.max(a.lng, b.lng);
  const minY = Math.min(a.lat, b.lat);
  const maxY = Math.max(a.lat, b.lat);
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
    [minX, minY]
  ];
}
function circleRing(center: ScopeLngLat, edge: ScopeLngLat): number[][] {
  const radius = distanceMeters([center.lng, center.lat], [edge.lng, edge.lat]);
  if (!(radius > 0)) return [];
  const ring: number[][] = [];
  for (let i = 0; i < CIRCLE_SEGMENTS; i += 1) {
    const point = destination(
      center,
      radius,
      (i / CIRCLE_SEGMENTS) * Math.PI * 2
    );
    ring.push([point.lng, point.lat]);
  }
  ring.push([...ring[0]]);
  return ring;
}
export function ringsOf(draw: ScopeDraw): number[][][] | null {
  if (!draw.done) return null;
  const ring = ringAt(draw, draw.points);
  return ring.length >= 4 ? [ring] : null;
}
export interface ScopeFeature {
  type: "Feature";
  geometry: {
    type: "Polygon" | "LineString" | "Point";
    coordinates: unknown;
  };
  properties: {
    role: "area" | "outline" | "vertex";
  };
}
function pointFeature(point: ScopeLngLat, role: "vertex"): ScopeFeature {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [point.lng, point.lat] },
    properties: { role }
  };
}
function lineFeature(
  points: readonly ScopeLngLat[],
  role: "outline"
): ScopeFeature {
  return {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: points.map(point => [point.lng, point.lat])
    },
    properties: { role }
  };
}
function polygonFeature(ring: number[][], role: "area"): ScopeFeature {
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [ring] },
    properties: { role }
  };
}
export function scopeFeatures(draw: ScopeDraw | null): ScopeFeature[] {
  if (!draw) return [];
  const { shape, points, cursor, done } = draw;
  const vertexPoints =
    shape === "circle" ? (done ? [] : points.slice(0, 1)) : points;
  const features: ScopeFeature[] = vertexPoints.map(point =>
    pointFeature(point, "vertex")
  );
  if (shape === "polygon") {
    const path =
      !done && cursor && points.length ? [...points, cursor] : points;
    if (path.length >= 2) features.push(lineFeature(path, "outline"));
    if (path.length >= 3)
      features.push(polygonFeature(closedRing(path), "area"));
    return features;
  }
  const anchor = points[0];
  const end = done ? points[1] : cursor;
  if (!anchor || !end) return features;
  if (samePoint(anchor, end)) return features;
  const ring = ringAt(draw, [anchor, end]);
  if (ring.length >= 4) features.push(polygonFeature(ring, "area"));
  if (!done) features.push(pointFeature(end, "vertex"));
  return features;
}
function ringAt(draw: ScopeDraw, points: readonly ScopeLngLat[]): number[][] {
  if (draw.shape === "rect" && points.length >= 2) {
    return rectRing(points[0], points[1]);
  }
  if (draw.shape === "circle" && points.length >= 2) {
    return circleRing(points[0], points[1]);
  }
  if (draw.shape === "polygon" && points.length >= 3) {
    return closedRing(points);
  }
  return [];
}
export interface ScopeInfo {
  areaM2: number;
  areaText: string;
  vertices: number;
  bbox: [number, number, number, number] | null;
}
export function scopeInfoOf(rings: number[][][] | null): ScopeInfo | null {
  const ring = rings?.[0];
  if (!ring || ring.length < 4) return null;
  const area = polygonAreaM2(ring as unknown as Position[]) ?? 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return {
    areaM2: area,
    areaText: areaText(area),
    vertices: Math.max(0, ring.length - 1),
    bbox: Number.isFinite(minX) ? [minX, minY, maxX, maxY] : null
  };
}
function areaText(areaM2: number): string {
  if (!Number.isFinite(areaM2) || areaM2 <= 0) return "0 m²";
  if (areaM2 >= 1000000) return `${(areaM2 / 1000000).toFixed(2)} km²`;
  if (areaM2 >= 1000) return `${(areaM2 / 1000).toFixed(2)} 千 m²`;
  return `${areaM2.toFixed(0)} m²`;
}
export function scopeHint(draw: ScopeDraw | null): string {
  if (!draw) return "选好形态后点「在地图上绘制」";
  if (draw.done) return "范围已就绪，点「统计」查看结果";
  if (draw.shape === "polygon") {
    return draw.points.length < 3
      ? `在图上点第 ${draw.points.length + 1} 个顶点（至少 3 个，双击闭合）`
      : `继续加点，或双击闭合（已 ${draw.points.length} 个）`;
  }
  if (!draw.points.length) {
    return draw.shape === "circle"
      ? "在图上点圆心并拖出半径"
      : "在图上按住并拖出矩形";
  }
  return draw.shape === "circle" ? "松开鼠标确定半径" : "松开鼠标确定对角点";
}
export function shapeLabel(shape: ScopeShape): string {
  return SCOPE_SHAPES.find(item => item.key === shape)?.label ?? shape;
}
