import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import type {
  RawFeature,
  RawFeatureCollection,
  RawPipeProperties
} from "@/api/gis";
import { DISTRICT_EXTENT } from "@/shared/gis/map/extent";
import { asNumber, asText } from "../overviewViewModel";
import {
  buildPipeChains,
  pointToSegmentDistance,
  segmentCoords,
  type ChainBuildResult,
  type ChainCollection
} from "./pipeChains";
import { OV_SOURCE_DISTRICT, OV_SOURCE_PIPES } from "./overviewStyle";
type Collection = RawFeatureCollection<Record<string, unknown>>;
type PipeCollection = RawFeatureCollection<RawPipeProperties>;
function setCollection(
  map: LibreMap,
  sourceId: string,
  collection: unknown
): void {
  const source = map.getSource(sourceId) as GeoJSONSource | undefined;
  if (!source) return;
  source.setData(collection as Parameters<GeoJSONSource["setData"]>[0]);
}
export function setBoundary(map: LibreMap, collection: Collection): void {
  setCollection(map, OV_SOURCE_DISTRICT, collection);
}
export function setOverviewBasemap(
  map: LibreMap,
  sourceId: string,
  collection: unknown
): void {
  setCollection(map, sourceId, collection);
}
const chainCache = new WeakMap<PipeCollection, ChainCollection>();
const statsCache = new WeakMap<PipeCollection, ChainBuildResult>();
function chainsOf(collection: PipeCollection): ChainCollection {
  const cached = chainCache.get(collection);
  if (cached) return cached;
  const result = buildPipeChains(collection);
  chainCache.set(collection, result.collection);
  statsCache.set(collection, result);
  return result.collection;
}
export function pipeChainStats(
  collection: PipeCollection | null
): ChainBuildResult | null {
  if (!collection) return null;
  const cached = statsCache.get(collection);
  if (cached) return cached;
  const result = buildPipeChains(collection);
  statsCache.set(collection, result);
  chainCache.set(collection, result.collection);
  return result;
}
export function setPipes(map: LibreMap, collection: PipeCollection): void {
  setCollection(map, OV_SOURCE_PIPES, chainsOf(collection));
}
export function fitToDistrict(map: LibreMap): void {
  map.fitBounds(DISTRICT_EXTENT, {
    padding: { top: 56, right: 320, bottom: 150, left: 380 },
    duration: 0,
    maxZoom: 13.2
  });
}
export function pipeCount(collection: PipeCollection | null): number {
  return collection?.features?.length ?? 0;
}
export function nearestPipe(
  map: LibreMap,
  point: {
    x: number;
    y: number;
  },
  features: readonly RawFeature<RawPipeProperties>[],
  maxPx = 8
): RawFeature<RawPipeProperties> | null {
  if (!features.length) return null;
  const center = map.unproject([point.x, point.y]);
  const east = map.unproject([point.x + 32, point.y]);
  const south = map.unproject([point.x, point.y + 32]);
  const dLon = Math.abs(east.lng - center.lng) * 2 + 1e-6;
  const dLat = Math.abs(south.lat - center.lat) * 2 + 1e-6;
  const minX = center.lng - dLon;
  const maxX = center.lng + dLon;
  const minY = center.lat - dLat;
  const maxY = center.lat + dLat;
  let best: RawFeature<RawPipeProperties> | null = null;
  let bestDistance = maxPx;
  for (const feature of features) {
    const coords = segmentCoords(feature);
    if (!coords) continue;
    const [a, b] = coords;
    if (
      Math.min(a[0], b[0]) > maxX ||
      Math.max(a[0], b[0]) < minX ||
      Math.min(a[1], b[1]) > maxY ||
      Math.max(a[1], b[1]) < minY
    )
      continue;
    const pa = map.project(a);
    const pb = map.project(b);
    const distance = pointToSegmentDistance(point, pa, pb);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = feature;
      if (distance < 1.5) break;
    }
  }
  return best;
}
export function pipeFactRows(feature: RawFeature<RawPipeProperties>): Array<{
  label: string;
  value: string;
}> {
  const p = feature?.properties ?? ({} as RawPipeProperties);
  const diameter = asNumber(p.D_S);
  const sH = asNumber(p.S_H);
  const eH = asNumber(p.E_H);
  return [
    { label: "OBJECTID", value: asText(p.OBJECTID) || "—" },
    { label: "材质", value: asText(p.MATERIAL) || "空/其它" },
    { label: "管径", value: diameter === null ? "—" : `DN${diameter}` },
    {
      label: "高程 S_H/E_H",
      value: `${sH === null ? "缺" : sH.toFixed(2)} / ${eH === null ? "缺" : eH.toFixed(2)} m`
    },
    { label: "所在道路", value: asText(p.ROAD) || "—" }
  ];
}
