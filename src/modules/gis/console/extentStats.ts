import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import { featureCoordinates } from "@/shared/gis/layers/layerData";
import { DS_BANDS } from "@/shared/gis/layers/classifyPaint";
import { diameterOf } from "../workspace/summary";
export interface BBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}
export interface ExtentStats {
  readonly pipeCount: number;
  readonly pointCount: number;
  readonly valveCount: number;
  readonly byDiameter: readonly {
    label: string;
    count: number;
  }[];
  readonly loaded: boolean;
}
export const EMPTY_STATS: ExtentStats = {
  pipeCount: 0,
  pointCount: 0,
  valveCount: 0,
  byDiameter: DS_BANDS.map(band => ({ label: band.label, count: 0 })),
  loaded: false
};
function overlaps(feature: RawFeature<RawPipeProperties>, box: BBox): boolean {
  const points = featureCoordinates(feature);
  if (!points.length) return false;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return !(
    maxX < box.minX ||
    minX > box.maxX ||
    maxY < box.minY ||
    minY > box.maxY
  );
}
function inside([x, y]: [number, number], box: BBox): boolean {
  return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
}
function bandOf(diameter: number | null): number {
  if (diameter === null) return -1;
  return DS_BANDS.findIndex(band => diameter < band.lt);
}
export function statsInExtent(
  pipes: readonly RawFeature<RawPipeProperties>[],
  points: readonly RawFeature<RawPointProperties>[],
  box: BBox
): ExtentStats {
  const counts = DS_BANDS.map(() => 0);
  let unknownDiameter = 0;
  let pipeCount = 0;
  for (const pipe of pipes) {
    if (!overlaps(pipe, box)) continue;
    pipeCount += 1;
    const band = bandOf(diameterOf(pipe.properties.D_S));
    if (band < 0) unknownDiameter += 1;
    else counts[band] += 1;
  }
  let pointCount = 0;
  let valveCount = 0;
  for (const point of points) {
    const [first] = featureCoordinates(point);
    if (!first || !inside(first, box)) continue;
    pointCount += 1;
    if (point.properties.SCODE === "阀门") valveCount += 1;
  }
  const byDiameter: {
    label: string;
    count: number;
  }[] = DS_BANDS.map((band, index) => ({
    label: band.label,
    count: counts[index]
  }));
  if (unknownDiameter > 0) {
    byDiameter.push({ label: "管径未知", count: unknownDiameter });
  }
  return {
    pipeCount,
    pointCount,
    valveCount,
    byDiameter,
    loaded: pipes.length > 0 || points.length > 0
  };
}
export function boundsOf(
  north: number,
  south: number,
  east: number,
  west: number
): BBox {
  return { minX: west, minY: south, maxX: east, maxY: north };
}
