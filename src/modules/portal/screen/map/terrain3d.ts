import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import type { Outcome } from "@/api/adapters/envelope";
import type { RawFeatureCollection } from "@/api/gis";
import { publicUrl } from "@/shared/gis/layers/layerData";
import { OV_SOURCE_BUILDINGS, OV_SOURCE_DEM } from "./overview3dLayers";
export type Collection = RawFeatureCollection<Record<string, unknown>>;
export interface TerrainStatus {
  state: "off" | "loading" | "ready" | "error";
  message?: string;
  buildings?: number;
}
export const BUILDINGS_PATH = "gis/buildings/shijingshan-buildings.json";
export const BUILDINGS_GZ_PATH = `${BUILDINGS_PATH}.gz`;
export const VIEW3D = { pitch: 55, bearing: -12 } as const;
export const VIEW2D = { pitch: 0, bearing: 0 } as const;
export const TERRAIN_EXAGGERATION = 1;
function supportsGzipStream(): boolean {
  return typeof DecompressionStream !== "undefined";
}
async function readCollection(response: Response): Promise<Collection> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzip) {
    if (!supportsGzipStream()) throw new Error("当前浏览器不支持 gzip 解压流");
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text()) as Collection;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as Collection;
}
type FailureOutcome = Extract<
  Outcome<Collection>,
  {
    ok: false;
  }
>;
export async function loadBuildings(
  signal?: AbortSignal
): Promise<Outcome<Collection>> {
  const candidates = supportsGzipStream()
    ? [BUILDINGS_GZ_PATH, BUILDINGS_PATH]
    : [BUILDINGS_PATH];
  let lastFailure: FailureOutcome | null = null;
  for (const candidate of candidates) {
    try {
      const response = await fetch(publicUrl(candidate), { signal });
      if (!response.ok) {
        lastFailure = {
          ok: false,
          kind: "http",
          message: `建筑面文件读取失败（HTTP ${response.status}）`,
          shape: "transport",
          status: response.status
        };
        continue;
      }
      let value: Collection;
      try {
        value = await readCollection(response);
      } catch {
        lastFailure = {
          ok: false,
          kind: "parse",
          message: `建筑面解压失败（${candidate}）`,
          shape: "bare_json",
          status: response.status
        };
        continue;
      }
      if (
        value?.type !== "FeatureCollection" ||
        !Array.isArray(value.features)
      ) {
        return {
          ok: false,
          kind: "parse",
          message: "建筑面文件不是 FeatureCollection",
          shape: "bare_json",
          status: response.status
        };
      }
      return {
        ok: true,
        data: value,
        shape: "bare_json",
        noData: value.features.length === 0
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
      lastFailure = {
        ok: false,
        kind: "network",
        message: "建筑面不可用，三维只剩地形与管网",
        shape: "transport",
        status: 0
      };
    }
  }
  return (
    lastFailure ?? {
      ok: false,
      kind: "network",
      message: "建筑面不可用，三维只剩地形与管网",
      shape: "transport",
      status: 0
    }
  );
}
export function setBuildings(map: LibreMap, collection: Collection): void {
  const source = map.getSource(OV_SOURCE_BUILDINGS) as
    | GeoJSONSource
    | undefined;
  source?.setData(
    collection as unknown as Parameters<GeoJSONSource["setData"]>[0]
  );
}
export function enter3d(map: LibreMap): void {
  map.setTerrain({ source: OV_SOURCE_DEM, exaggeration: TERRAIN_EXAGGERATION });
  map.setSky({
    "sky-color": "#0a1626",
    "horizon-color": "#12263c",
    "fog-color": "#0b1420",
    "sky-horizon-blend": 0.6,
    "horizon-fog-blend": 0.5,
    "fog-ground-blend": 0.4,
    "atmosphere-blend": 0.6
  });
  map.setLight({
    anchor: "viewport",
    color: "#dcecff",
    intensity: 0.32,
    position: [1.4, 210, 55]
  });
}
export function exit3d(map: LibreMap): void {
  map.setTerrain(null);
  map.setLight({
    anchor: "viewport",
    color: "#ffffff",
    intensity: 0.5,
    position: [1.15, 210, 30]
  });
}
