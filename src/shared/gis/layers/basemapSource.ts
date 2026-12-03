import type { Map as LibreMap } from "maplibre-gl";
import type { Outcome } from "@/api/adapters/envelope";
import { publicUrl } from "./layerData";
import {
  basemapLabelLayersFor,
  basemapLayersFor
} from "@/shared/gis/map/basemapStyle";
import type { BasemapLayerEntry, BasemapManifest } from "./basemapTypes";
export type { BasemapLayerEntry, BasemapManifest };
export interface BasemapBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
export function parseManifest(raw: unknown): BasemapManifest | null {
  if (!isPlainObject(raw) || !Array.isArray(raw.layers)) return null;
  const layers: BasemapLayerEntry[] = [];
  for (const item of raw.layers) {
    if (!isPlainObject(item)) continue;
    if (typeof item.id !== "string" || typeof item.file !== "string") continue;
    const bbox =
      Array.isArray(item.bbox) && item.bbox.length === 4
        ? (item.bbox as unknown as [number, number, number, number])
        : null;
    layers.push({
      id: item.id,
      label: typeof item.label === "string" ? item.label : item.id,
      group: item.group === "L2" ? "L2" : "L1",
      file: item.file,
      defaultOn: item.defaultOn === true,
      minzoom: numberOr(item.minzoom, 0),
      bbox: bbox as BasemapLayerEntry["bbox"],
      geometryTypes: Array.isArray(item.geometryTypes)
        ? item.geometryTypes.filter(v => typeof v === "string")
        : [],
      features: numberOr(item.features, 0),
      bytesRaw: numberOr(item.bytesRaw, 0)
    });
  }
  if (!layers.length) return null;
  return {
    kind: typeof raw.kind === "string" ? raw.kind : "l3-basemap-snapshot",
    snapshotAt: typeof raw.snapshotAt === "string" ? raw.snapshotAt : "",
    source: typeof raw.source === "string" ? raw.source : "",
    projection: typeof raw.projection === "string" ? raw.projection : "",
    layers,
    notExported: Array.isArray(raw.notExported)
      ? raw.notExported.filter(isPlainObject).map(item => ({
          table: String(item.table ?? ""),
          reason: String(item.reason ?? "")
        }))
      : [],
    empty: Array.isArray(raw.empty)
      ? raw.empty.filter(v => typeof v === "string")
      : []
  };
}
export function entriesOf(
  manifest: BasemapManifest | null,
  group: "L1" | "L2"
): BasemapLayerEntry[] {
  if (!manifest) return [];
  return manifest.layers.filter(entry => entry.group === group);
}
export function boundsIntersect(
  bbox: readonly [number, number, number, number] | null,
  view: BasemapBounds | null
): boolean {
  if (!bbox || !view) return false;
  const [west, south, east, north] = bbox;
  return (
    view.west <= east &&
    view.east >= west &&
    view.south <= north &&
    view.north >= south
  );
}
export function pilotVisible(
  entry: BasemapLayerEntry,
  zoom: number,
  view: BasemapBounds | null,
  minZoom: number
): boolean {
  if (zoom < minZoom) return false;
  return boundsIntersect(entry.bbox, view);
}
async function fetchJson(
  url: string,
  signal?: AbortSignal
): Promise<Outcome<unknown>> {
  try {
    const response = await fetch(publicUrl(url), { signal });
    if (!response.ok) {
      return {
        ok: false,
        kind: "http",
        message: `底图文件读取失败（HTTP ${response.status}）`,
        shape: "transport",
        status: response.status
      };
    }
    return {
      ok: true,
      data: (await response.json()) as unknown,
      shape: "bare_json",
      noData: false
    };
  } catch (error) {
    if ((error as Error)?.name === "AbortError") {
      return {
        ok: false,
        kind: "canceled",
        message: "",
        shape: "transport",
        status: 0
      };
    }
    return {
      ok: false,
      kind: "network",
      message: "底图产物不可用，地图只有底色",
      shape: "transport",
      status: 0
    };
  }
}
export async function loadBasemapManifest(
  url: string,
  signal?: AbortSignal
): Promise<Outcome<BasemapManifest>> {
  const outcome = await fetchJson(url, signal);
  if (outcome.ok === false) return outcome;
  const manifest = parseManifest(outcome.data);
  if (!manifest) {
    return {
      ok: false,
      kind: "parse",
      message: "底图清单格式不对（缺 layers 或没有可用层）",
      shape: "transport",
      status: 0
    };
  }
  return { ...outcome, data: manifest };
}
export async function loadBasemapFeatures(
  url: string,
  signal?: AbortSignal
): Promise<Outcome<unknown>> {
  return fetchJson(url, signal);
}
export function addBasemapLayers(
  map: LibreMap,
  entry: BasemapLayerEntry,
  data: unknown,
  beforeId: string,
  labelBeforeId?: string
): void {
  const source = `basemap-${entry.id}`;
  if (!map.getSource(source)) {
    map.addSource(source, { type: "geojson", data: data as never });
  } else {
    (
      map.getSource(source) as {
        setData?: (d: unknown) => void;
      }
    )?.setData?.(data);
  }
  for (const layer of basemapLayersFor(entry)) {
    if (!map.getLayer(layer.id)) map.addLayer(layer, beforeId);
  }
  for (const layer of basemapLabelLayersFor(entry)) {
    if (!map.getLayer(layer.id)) map.addLayer(layer, labelBeforeId ?? beforeId);
  }
}
