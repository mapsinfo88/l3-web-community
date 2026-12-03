import type { GeoJSONSource, Map as LibreMap } from "maplibre-gl";
import {
  LAYER_FLASH_LINE,
  LAYER_FLASH_POINT,
  SOURCE_FLASH
} from "./baselineStyle";
import { featureCenter } from "../layers/layerData";
export interface FlashFrame {
  width: number;
  radius: number;
  opacity: number;
}
export interface FlashOptions {
  cycles?: number;
  cycleMs?: number;
}
export const FLASH_CYCLES = 3;
export const FLASH_CYCLE_MS = 600;
const LINE_WIDTH_FROM = 9;
const LINE_WIDTH_SPREAD = 17;
const RADIUS_FROM = 10;
const RADIUS_SPREAD = 38;
export function flashFrame(
  elapsed: number,
  options: FlashOptions = {}
): FlashFrame {
  const cycleMs = Math.max(120, options.cycleMs ?? FLASH_CYCLE_MS);
  const safeElapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const t = (safeElapsed % cycleMs) / cycleMs;
  return {
    width: LINE_WIDTH_FROM + LINE_WIDTH_SPREAD * t,
    radius: RADIUS_FROM + RADIUS_SPREAD * t,
    opacity: Math.pow(1 - t, 1.2)
  };
}
let generation = 0;
function now(): number {
  return typeof performance !== "undefined" && performance.now
    ? performance.now()
    : Date.now();
}
function raf(callback: () => void): void {
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(callback);
    return;
  }
  setTimeout(callback, 16);
}
type FlashPaintProperty =
  | "line-width"
  | "line-opacity"
  | "circle-radius"
  | "circle-opacity";
function safePaint(
  map: LibreMap,
  layer: string,
  property: FlashPaintProperty,
  value: number
): void {
  try {
    if (!map.getLayer(layer)) return;
    map.setPaintProperty(layer, property, value);
  } catch {}
}
function setFlashData(map: LibreMap, features: unknown[]): void {
  try {
    const source = map.getSource(SOURCE_FLASH) as GeoJSONSource | undefined;
    source?.setData({ type: "FeatureCollection", features } as never);
  } catch {}
}
export function flashPayload(feature: unknown): unknown[] {
  const raw = feature as {
    geometry?: {
      type?: string;
    };
  } | null;
  if (!raw || raw.geometry?.type === "Point") return [feature];
  const center = featureCenter(feature as Parameters<typeof featureCenter>[0]);
  if (!center) return [feature];
  return [
    feature,
    {
      type: "Feature",
      geometry: { type: "Point", coordinates: center },
      properties: {}
    }
  ];
}
function clearFlash(map: LibreMap): void {
  setFlashData(map, []);
  safePaint(map, LAYER_FLASH_LINE, "line-width", 2);
  safePaint(map, LAYER_FLASH_LINE, "line-opacity", 0);
  safePaint(map, LAYER_FLASH_POINT, "circle-radius", RADIUS_FROM);
  safePaint(map, LAYER_FLASH_POINT, "circle-opacity", 0);
}
export function flashFeature(
  map: LibreMap,
  feature: unknown,
  options: FlashOptions = {}
): void {
  const cycles = Math.max(1, Math.round(options.cycles ?? FLASH_CYCLES));
  const cycleMs = Math.max(120, options.cycleMs ?? FLASH_CYCLE_MS);
  const total = cycles * cycleMs;
  const token = ++generation;
  setFlashData(map, flashPayload(feature));
  const start = now();
  const step = (): void => {
    if (token !== generation) return;
    const elapsed = now() - start;
    if (elapsed >= total) {
      clearFlash(map);
      return;
    }
    const frame = flashFrame(elapsed, { cycles, cycleMs });
    safePaint(map, LAYER_FLASH_LINE, "line-width", frame.width);
    safePaint(map, LAYER_FLASH_LINE, "line-opacity", frame.opacity);
    safePaint(map, LAYER_FLASH_POINT, "circle-radius", frame.radius);
    safePaint(map, LAYER_FLASH_POINT, "circle-opacity", frame.opacity);
    raf(step);
  };
  raf(step);
}
export function cancelFlash(map: LibreMap | null | undefined): void {
  if (!map) return;
  generation += 1;
  clearFlash(map);
}
