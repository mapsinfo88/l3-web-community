import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import { isFailure } from "@/api/adapters/envelope";
import {
  LAYER_DEVICES,
  LAYER_PIPES,
  SOURCE_DISTRICT
} from "@/shared/gis/map/baselineStyle";
import { loadBoundary } from "./layerData";
import {
  addBasemapLayers,
  entriesOf,
  loadBasemapFeatures,
  loadBasemapManifest
} from "./basemapSource";
const BOUNDARY_URL = "gis/boundary/xianjie.json";
const MANIFEST_URL = "gis/basemap/manifest.json";
const FIRST_TIER = "L1";
export async function loadBaseContext(
  map: LibreMap,
  signal?: AbortSignal
): Promise<void> {
  const boundary = await loadBoundary(BOUNDARY_URL, signal);
  if (!isFailure(boundary))
    (map.getSource(SOURCE_DISTRICT) as GeoJSONSource | undefined)?.setData(
      boundary.data as never
    );
  const manifest = await loadBasemapManifest(MANIFEST_URL, signal);
  if (isFailure(manifest)) return;
  await Promise.all(
    entriesOf(manifest.data, FIRST_TIER).map(async entry => {
      const out = await loadBasemapFeatures(
        `gis/basemap/${entry.file}`,
        signal
      );
      if (!isFailure(out))
        addBasemapLayers(map, entry, out.data, LAYER_PIPES, LAYER_DEVICES);
    })
  );
}
