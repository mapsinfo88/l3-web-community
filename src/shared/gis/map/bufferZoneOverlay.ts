import type { Coordinates, ImageSource, Map as LibreMap } from "maplibre-gl";
import type { Position } from "@/shared/gis/analysis/measure";
import { LAYER_SELECTED_LINE } from "./baselineStyle";
export const SOURCE_BUFFER_ZONE = "analysis-buffer-zone";
export const LAYER_BUFFER_ZONE = "analysis-buffer-zone";
export const BUFFER_ZONE_ANCHOR = LAYER_SELECTED_LINE;
export interface BufferZoneState {
  readonly lines: readonly (readonly Position[])[];
  readonly points: readonly Position[];
  readonly radiusM: number;
}
export interface BufferZoneBounds {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}
const MAX_SIDE = 4096;
const MIN_SIDE = 64;
const ZONE_COLOR = "#ff5a5f";
const ZONE_ALPHA = 0.2;
const M_PER_DEG_LAT = 111320;
const TRANSPARENT_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
export function bufferZoneBounds(
  state: BufferZoneState
): BufferZoneBounds | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  const visit = (p: Position): void => {
    if (p[0] < minLng) minLng = p[0];
    if (p[0] > maxLng) maxLng = p[0];
    if (p[1] < minLat) minLat = p[1];
    if (p[1] > maxLat) maxLat = p[1];
  };
  for (const p of state.points) visit(p);
  for (const line of state.lines) for (const p of line) visit(p);
  if (!Number.isFinite(minLng) || state.radiusM <= 0) return null;
  const lat0 = (minLat + maxLat) / 2;
  const dLat = state.radiusM / M_PER_DEG_LAT;
  const dLng =
    state.radiusM / (M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180));
  return {
    west: minLng - dLng,
    south: minLat - dLat,
    east: maxLng + dLng,
    north: maxLat + dLat
  };
}
export function drawBufferZone(
  canvas: HTMLCanvasElement,
  state: BufferZoneState,
  bounds: BufferZoneBounds
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const lat0 = (bounds.north + bounds.south) / 2;
  const mx = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  const sx = w / ((bounds.east - bounds.west) * mx);
  const sy = h / ((bounds.north - bounds.south) * M_PER_DEG_LAT);
  const s = (sx + sy) / 2;
  const px = (p: Position): [number, number] => [
    (p[0] - bounds.west) * mx * sx,
    (bounds.north - p[1]) * M_PER_DEG_LAT * sy
  ];
  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = ZONE_COLOR;
  ctx.fillStyle = ZONE_COLOR;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2 * state.radiusM * s;
  for (const line of state.lines) {
    if (line.length < 2) continue;
    ctx.beginPath();
    line.forEach((p, index) => {
      const [x, y] = px(p);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  for (const p of state.points) {
    const [x, y] = px(p);
    ctx.beginPath();
    ctx.arc(x, y, state.radiusM * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = `rgba(0, 0, 0, ${ZONE_ALPHA})`;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
}
export class BufferZoneOverlay {
  private readonly map: LibreMap;
  private state: BufferZoneState | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private builtZoom = Number.NaN;
  constructor(map: LibreMap) {
    this.map = map;
    map.on("zoomend", this.onZoomEnd);
  }
  setState(state: BufferZoneState | null): void {
    this.state = state;
    if (!state) {
      this.teardown();
      return;
    }
    this.rebuild();
  }
  destroy(): void {
    this.map.off("zoomend", this.onZoomEnd);
    this.state = null;
    this.teardown();
  }
  private onZoomEnd = (): void => {
    if (!this.state) return;
    if (Math.abs(this.map.getZoom() - this.builtZoom) < 0.25) return;
    this.rebuild();
  };
  private teardown(): void {
    if (this.map.getLayer(LAYER_BUFFER_ZONE)) {
      this.map.removeLayer(LAYER_BUFFER_ZONE);
    }
    if (this.map.getSource(SOURCE_BUFFER_ZONE)) {
      this.map.removeSource(SOURCE_BUFFER_ZONE);
    }
    this.canvas = null;
    this.builtZoom = Number.NaN;
  }
  private rebuild(): void {
    const state = this.state;
    if (!state) return;
    const bounds = bufferZoneBounds(state);
    if (!bounds) {
      this.teardown();
      return;
    }
    const zoom = this.map.getZoom();
    const lat0 = (bounds.north + bounds.south) / 2;
    const cosLat = Math.cos((lat0 * Math.PI) / 180);
    const widthM = (bounds.east - bounds.west) * M_PER_DEG_LAT * cosLat;
    const heightM = (bounds.north - bounds.south) * M_PER_DEG_LAT;
    const screenMpp = (40075016.686 * cosLat) / 512 / 2 ** zoom;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const mpp = Math.max(
      screenMpp / dpr,
      widthM / MAX_SIDE,
      heightM / MAX_SIDE
    );
    const w = Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(widthM / mpp)));
    const h = Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(heightM / mpp)));
    const canvas = this.canvas ?? document.createElement("canvas");
    this.canvas = canvas;
    canvas.width = w;
    canvas.height = h;
    drawBufferZone(canvas, state, bounds);
    this.builtZoom = zoom;
    const coordinates: Coordinates = [
      [bounds.west, bounds.north],
      [bounds.east, bounds.north],
      [bounds.east, bounds.south],
      [bounds.west, bounds.south]
    ];
    const existing = this.map.getSource(SOURCE_BUFFER_ZONE) as
      | ImageSource
      | undefined;
    if (existing) {
      existing.updateImage({ image: canvas, coordinates });
    } else {
      this.map.addSource(SOURCE_BUFFER_ZONE, {
        type: "image",
        url: TRANSPARENT_PIXEL,
        coordinates
      });
      (this.map.getSource(SOURCE_BUFFER_ZONE) as ImageSource).updateImage({
        image: canvas,
        coordinates
      });
    }
    if (!this.map.getLayer(LAYER_BUFFER_ZONE)) {
      this.map.addLayer(
        {
          id: LAYER_BUFFER_ZONE,
          type: "raster",
          source: SOURCE_BUFFER_ZONE,
          paint: {
            "raster-opacity": 1,
            "raster-fade-duration": 0,
            "raster-resampling": "linear"
          }
        },
        BUFFER_ZONE_ANCHOR
      );
    }
  }
}
