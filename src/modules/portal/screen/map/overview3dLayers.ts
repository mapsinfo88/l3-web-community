import type { LayerSpecification, Map as LibreMap } from "maplibre-gl";
export const OV_SOURCE_DEM = "ov-dem";
export const OV_SOURCE_BUILDINGS = "ov-buildings";
export const OV_LAYER_HILLSHADE = "ov-hillshade";
export const OV_LAYER_BUILDINGS = "ov-building";
export const OV_DEM_TILEJSON = "gis/terrain/tiles.json";
export interface DemTileSpec {
  tiles: string[];
  tileSize: number;
  minzoom: number;
  maxzoom: number;
  bounds: [number, number, number, number];
}
export async function loadDemTiles(tileJsonUrl: string): Promise<DemTileSpec> {
  const response = await fetch(tileJsonUrl);
  if (!response.ok) {
    throw new Error(`地形瓦片清单不可用（HTTP ${response.status}）`);
  }
  const raw = (await response.json()) as Record<string, unknown>;
  const templates = Array.isArray(raw.tiles)
    ? raw.tiles.filter(
        (v): v is string => typeof v === "string" && v.length > 0
      )
    : [];
  if (!templates.length) throw new Error("地形瓦片清单缺 tiles 模板");
  const minzoom = Number(raw.minzoom);
  const maxzoom = Number(raw.maxzoom);
  const tileSize = Number(raw.tileSize);
  const bounds = raw.bounds;
  if (!Number.isFinite(minzoom) || !Number.isFinite(maxzoom)) {
    throw new Error("地形瓦片清单缺 minzoom/maxzoom");
  }
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new Error("地形瓦片清单缺 tileSize");
  }
  if (
    !Array.isArray(bounds) ||
    bounds.length !== 4 ||
    bounds.some(v => !Number.isFinite(Number(v)))
  ) {
    throw new Error("地形瓦片清单 bounds 非法");
  }
  const dir = tileJsonUrl.slice(0, tileJsonUrl.lastIndexOf("/") + 1);
  return {
    tiles: templates.map(t =>
      /^[a-z]+:\/\//i.test(t) || t.startsWith("/")
        ? t
        : `${dir}${t.replace(/^\.\//, "")}`
    ),
    tileSize,
    minzoom,
    maxzoom,
    bounds: bounds.map(Number) as [number, number, number, number]
  };
}
const BEFORE_HILLSHADE = "ov-district-fill";
const BEFORE_BUILDINGS = "ov-district-line";
export const BUILDING_COLOR: unknown = [
  "interpolate",
  ["linear"],
  ["get", "height"],
  3,
  "#14283c",
  7.4,
  "#1c3a52",
  9.6,
  "#24506b",
  16.2,
  "#33738c",
  24.6,
  "#4c9aad",
  45.4,
  "#8fd6e2"
];
export const HILLSHADE_LAYER: LayerSpecification = {
  id: OV_LAYER_HILLSHADE,
  type: "hillshade",
  source: OV_SOURCE_DEM,
  paint: {
    "hillshade-exaggeration": 0.32,
    "hillshade-shadow-color": "#01060d",
    "hillshade-highlight-color": "#3a6a8c",
    "hillshade-accent-color": "#0b1a2a"
  }
};
export const BUILDINGS_LAYER: LayerSpecification = {
  id: OV_LAYER_BUILDINGS,
  type: "fill-extrusion",
  source: OV_SOURCE_BUILDINGS,
  paint: {
    "fill-extrusion-color": BUILDING_COLOR as never,
    "fill-extrusion-height": ["get", "height"],
    "fill-extrusion-base": 0,
    "fill-extrusion-opacity": 0.82,
    "fill-extrusion-vertical-gradient": true
  }
};
export function add3dLayers(map: LibreMap, dem: DemTileSpec): void {
  if (!map.getSource(OV_SOURCE_DEM)) {
    map.addSource(OV_SOURCE_DEM, {
      type: "raster-dem",
      tiles: dem.tiles,
      tileSize: dem.tileSize,
      minzoom: dem.minzoom,
      maxzoom: dem.maxzoom,
      bounds: dem.bounds,
      encoding: "mapbox"
    });
  }
  if (!map.getLayer(OV_LAYER_HILLSHADE)) {
    map.addLayer(HILLSHADE_LAYER, BEFORE_HILLSHADE);
  }
  if (!map.getSource(OV_SOURCE_BUILDINGS)) {
    map.addSource(OV_SOURCE_BUILDINGS, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] }
    });
  }
  if (!map.getLayer(OV_LAYER_BUILDINGS)) {
    map.addLayer(BUILDINGS_LAYER, BEFORE_BUILDINGS);
  }
}
export function remove3dLayers(map: LibreMap): void {
  for (const id of [OV_LAYER_BUILDINGS, OV_LAYER_HILLSHADE]) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  for (const id of [OV_SOURCE_BUILDINGS, OV_SOURCE_DEM]) {
    if (map.getSource(id)) map.removeSource(id);
  }
}
