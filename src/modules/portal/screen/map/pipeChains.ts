import type {
  RawFeature,
  RawFeatureCollection,
  RawPipeProperties
} from "@/api/gis";
import { asNumber, asText } from "../overviewViewModel";
type Coord = [number, number];
type Chain = Coord[];
export const PIPE_BAND_BREAKS = [100, 200, 400, 600] as const;
export const PIPE_BAND_REPRESENTATIVE = [50, 150, 300, 500, 800] as const;
const MATERIAL_KEYS = ["铸铁", "PE", "钢"] as const;
export interface ChainProperties {
  MATERIAL: string;
  D_S: number;
  segCount: number;
  chainCount: number;
  joinedSegments: number;
  groupKey: string;
}
export type ChainCollection = RawFeatureCollection<ChainProperties>;
export interface ChainBuildResult {
  collection: ChainCollection;
  groupCount: number;
  chainCount: number;
  segmentCount: number;
  joinedSegments: number;
  looseSegments: number;
}
export function materialKeyOf(properties: RawPipeProperties): string {
  const raw = asText(properties?.MATERIAL).trim();
  return MATERIAL_KEYS.includes(raw as (typeof MATERIAL_KEYS)[number])
    ? raw
    : "空/其它";
}
export function pipeBandOf(diameter: number | null): number {
  if (diameter === null) return 0;
  if (diameter < PIPE_BAND_BREAKS[0]) return 0;
  if (diameter < PIPE_BAND_BREAKS[1]) return 1;
  if (diameter < PIPE_BAND_BREAKS[2]) return 2;
  if (diameter < PIPE_BAND_BREAKS[3]) return 3;
  return 4;
}
export function segmentCoords(
  feature: RawFeature<RawPipeProperties>
): [Coord, Coord] | null {
  const geometry = feature?.geometry as
    | {
        coordinates?: unknown;
      }
    | undefined;
  const coordinates = geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const a = coordinates[0];
  const b = coordinates[1];
  if (!Array.isArray(a) || !Array.isArray(b)) return null;
  const ax = Number(a[0]);
  const ay = Number(a[1]);
  const bx = Number(b[0]);
  const by = Number(b[1]);
  if (![ax, ay, bx, by].every(Number.isFinite)) return null;
  return [
    [ax, ay],
    [bx, by]
  ];
}
function endpointKey(value: unknown, coord: Coord): string {
  const text = asText(value).trim();
  return text || `${coord[0].toFixed(7)},${coord[1].toFixed(7)}`;
}
interface Segment {
  start: Coord;
  end: Coord;
  startKey: string;
  endKey: string;
}
export function pointToSegmentDistance(
  point: {
    x: number;
    y: number;
  },
  a: {
    x: number;
    y: number;
  },
  b: {
    x: number;
    y: number;
  }
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}
function chainGroup(segments: readonly Segment[]): {
  chains: Chain[];
  joined: number;
  loose: number;
} {
  const byStart = new Map<string, number[]>();
  const byEnd = new Map<string, number[]>();
  segments.forEach((segment, index) => {
    const starts = byStart.get(segment.startKey) ?? [];
    starts.push(index);
    byStart.set(segment.startKey, starts);
    const ends = byEnd.get(segment.endKey) ?? [];
    ends.push(index);
    byEnd.set(segment.endKey, ends);
  });
  const used = new Uint8Array(segments.length);
  const chains: Chain[] = [];
  let joined = 0;
  let loose = 0;
  for (let i = 0; i < segments.length; i += 1) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: Chain = [segments[i].start, segments[i].end];
    let tail = segments[i].endKey;
    for (;;) {
      const next = (byStart.get(tail) ?? []).find(index => !used[index]);
      if (next === undefined) break;
      used[next] = 1;
      chain.push(segments[next].end);
      tail = segments[next].endKey;
    }
    let head = segments[i].startKey;
    for (;;) {
      const prev = (byEnd.get(head) ?? []).find(index => !used[index]);
      if (prev === undefined) break;
      used[prev] = 1;
      chain.unshift(segments[prev].start);
      head = segments[prev].startKey;
    }
    chains.push(chain);
    if (chain.length > 2) joined += chain.length - 1;
    else loose += 1;
  }
  return { chains, joined, loose };
}
export function buildPipeChains(
  source: RawFeatureCollection<RawPipeProperties>
): ChainBuildResult {
  const groups = new Map<string, Segment[]>();
  const meta = new Map<
    string,
    {
      material: string;
      band: number;
    }
  >();
  let segmentCount = 0;
  for (const feature of source?.features ?? []) {
    const coords = segmentCoords(feature);
    if (!coords) continue;
    const properties = feature?.properties ?? ({} as RawPipeProperties);
    const material = materialKeyOf(properties);
    const band = pipeBandOf(asNumber(properties?.D_S));
    const groupKey = `${material}|${band}`;
    const list = groups.get(groupKey) ?? [];
    list.push({
      start: coords[0],
      end: coords[1],
      startKey: endpointKey(properties?.S_POINT, coords[0]),
      endKey: endpointKey(properties?.E_POINT, coords[1])
    });
    groups.set(groupKey, list);
    meta.set(groupKey, { material, band });
    segmentCount += 1;
  }
  const features: RawFeature<ChainProperties>[] = [];
  let chainCount = 0;
  let joinedSegments = 0;
  let looseSegments = 0;
  for (const [groupKey, segments] of groups) {
    const { chains, joined, loose } = chainGroup(segments);
    const info = meta.get(groupKey) ?? { material: "空/其它", band: 0 };
    features.push({
      type: "Feature",
      geometry: {
        type: "MultiLineString",
        coordinates: chains
      },
      properties: {
        MATERIAL: info.material,
        D_S: PIPE_BAND_REPRESENTATIVE[info.band],
        segCount: segments.length,
        chainCount: chains.length,
        joinedSegments: joined,
        groupKey
      }
    });
    chainCount += chains.length;
    joinedSegments += joined;
    looseSegments += loose;
  }
  return {
    collection: { type: "FeatureCollection", features },
    groupCount: features.length,
    chainCount,
    segmentCount,
    joinedSegments,
    looseSegments
  };
}
