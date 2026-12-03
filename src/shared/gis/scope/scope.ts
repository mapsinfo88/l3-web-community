export interface ScopePoint {
  x: number;
  y: number;
}
export interface ScopeGeometry {
  area: string;
  line: string;
  polyline: ScopePoint[];
  polygon: ScopePoint[];
}
export interface ScopeLabels {
  column: string;
  areaKey: string;
  lineKey: string;
  thumbAria: string;
  editTitle: string;
  readTitle: string;
  areaField: string;
  lineField: string;
  areaPlaceholder: string;
  linePlaceholder: string;
  lineColumn: string;
}
const EMPTY_SCOPE: ScopeGeometry = {
  area: "",
  line: "",
  polyline: [],
  polygon: []
};
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
function pointsOf(raw: unknown): ScopePoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(p => (p ?? {}) as Record<string, unknown>)
    .filter(p => isFiniteNumber(p.x) && isFiniteNumber(p.y))
    .map(p => ({ x: p.x as number, y: p.y as number }));
}
export function parseScope(raw: string | null | undefined): ScopeGeometry {
  if (!raw) return { ...EMPTY_SCOPE };
  try {
    const root = JSON.parse(raw) as Record<string, unknown> | null;
    if (!root || typeof root !== "object") return { ...EMPTY_SCOPE };
    return {
      area: typeof root.linearea === "string" ? root.linearea : "",
      line: typeof root.linepoint === "string" ? root.linepoint : "",
      polyline: pointsOf(root.polyline),
      polygon: pointsOf(root.polygon)
    };
  } catch {
    return { ...EMPTY_SCOPE };
  }
}
export function buildScope(input: {
  area: string;
  line: string;
  polyline: ScopePoint[];
  polygon: ScopePoint[];
}): string {
  const root: Record<string, unknown> = {
    linearea: input.area,
    linepoint: input.line
  };
  if (input.polyline.length > 0) {
    root.polyline = input.polyline.map(p => ({
      x: p.x,
      y: p.y,
      hasSignIn: 0,
      signInTime: ""
    }));
  }
  if (input.polygon.length > 0) {
    root.polygon = input.polygon.map(p => ({ x: p.x, y: p.y }));
  }
  return JSON.stringify(root);
}
export function hasScopeGeometry(scope: ScopeGeometry): boolean {
  return scope.polyline.length > 0 || scope.polygon.length > 0;
}
export function scopeSummary(raw: string | null | undefined): string {
  if (!raw) return "未选择";
  const scope = parseScope(raw);
  const parts: string[] = [];
  if (scope.polyline.length > 0) parts.push(`折线 ${scope.polyline.length} 点`);
  if (scope.polygon.length > 0) parts.push(`区域面 ${scope.polygon.length} 点`);
  if (parts.length === 0)
    return raw.trim() ? "已存地图数据（无顶点）" : "未选择";
  return parts.join("，");
}
export interface AreaDisplay {
  area: string;
  line: string;
  hasText: boolean;
  hasGeometry: boolean;
  hasContent: boolean;
  text: string;
  scopeSummary: string;
}
export function areaDisplay(row: {
  area?: string | null;
  line?: string | null;
  mapScope?: string | null;
}): AreaDisplay {
  const scope = parseScope(row.mapScope);
  const area = (row.area || scope.area || "").trim();
  const line = (row.line || scope.line || "").trim();
  const hasText = area !== "" || line !== "";
  const hasGeometry = hasScopeGeometry(scope);
  return {
    area,
    line,
    hasText,
    hasGeometry,
    hasContent: hasText || hasGeometry,
    text:
      [area, line].filter(Boolean).join(" / ") ||
      (hasGeometry ? "已画地图范围" : ""),
    scopeSummary: scopeSummary(row.mapScope)
  };
}
export interface ScopeThumb {
  width: number;
  height: number;
  polygon: string;
  polyline: string;
  lineEnds: ScopePoint[];
  pointCount: number;
}
const THUMB_PAD = 6;
function thumbPointsOf(
  pts: ScopePoint[],
  bounds: {
    minX: number;
    minY: number;
    scale: number;
    offsetX: number;
    offsetY: number;
    height: number;
  }
): string {
  return pts
    .map(p => {
      const x = bounds.offsetX + (p.x - bounds.minX) * bounds.scale;
      const y =
        bounds.offsetY + (bounds.height - (p.y - bounds.minY) * bounds.scale);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
export function scopeThumb(
  raw: string | null | undefined,
  width = 120,
  height = 56
): ScopeThumb | null {
  const scope = parseScope(raw);
  const all = [...scope.polygon, ...scope.polyline];
  if (all.length === 0) return null;
  const xs = all.map(p => p.x);
  const ys = all.map(p => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = maxX - minX || 1;
  const h = maxY - minY || 1;
  const scale = Math.min(
    (width - THUMB_PAD * 2) / w,
    (height - THUMB_PAD * 2) / h
  );
  const offsetX = (width - w * scale) / 2;
  const offsetY = (height - h * scale) / 2;
  const bounds = { minX, minY, scale, offsetX, offsetY, height };
  const linePts = scope.polyline;
  const lineEnds =
    linePts.length >= 2 ? [linePts[0], linePts[linePts.length - 1]] : [];
  return {
    width,
    height,
    polygon: thumbPointsOf(scope.polygon, bounds),
    polyline: thumbPointsOf(linePts, bounds),
    lineEnds: lineEnds.map(p => {
      const x = bounds.offsetX + (p.x - bounds.minX) * bounds.scale;
      const y =
        bounds.offsetY + (bounds.height - (p.y - bounds.minY) * bounds.scale);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    }),
    pointCount: all.length
  };
}
