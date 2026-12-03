import {
  Map as LibreMap,
  NavigationControl,
  ScaleControl,
  getWorkerUrl,
  setWorkerUrl,
  type StyleSpecification
} from "maplibre-gl";
import mapWorkerSource from "maplibre-gl/dist/maplibre-gl-worker.mjs?raw";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_CENTER, MAP_START_ZOOM, MAX_BOUNDS } from "./extent";
import { baselineStyle } from "./baselineStyle";
import { BASEMAP_FONT_FILE } from "./basemapStyle";
import { publicUrl } from "../layers/layerData";
export interface BaseMapOptions {
  style?: StyleSpecification;
  center?: [number, number];
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
  interactive3d?: boolean;
  zoomControl?: boolean;
  scaleControl?: boolean;
  maxPitch?: number;
  localIdeographFontFamily?: string | false;
  onError?: (message: string) => void;
  onFatal?: (message: string) => void;
  onReady?: (map: LibreMap) => void;
}
export interface BaseMapHandle {
  map: LibreMap;
  dispose: () => void;
}
export function createBaseMap(
  container: HTMLElement,
  options: BaseMapOptions = {}
): BaseMapHandle {
  const previousWorkerUrl = getWorkerUrl();
  const workerBlobUrl = URL.createObjectURL(
    new Blob([mapWorkerSource], { type: "text/javascript" })
  );
  setWorkerUrl(workerBlobUrl);
  const immersive3d = options.interactive3d === true;
  const map = new LibreMap({
    container,
    style:
      options.style ?? baselineStyle({ fontUrl: publicUrl(BASEMAP_FONT_FILE) }),
    center: options.center ?? MAP_CENTER,
    zoom: options.zoom ?? MAP_START_ZOOM,
    minZoom: options.minZoom ?? 10,
    maxZoom: options.maxZoom ?? 18,
    maxBounds: MAX_BOUNDS,
    localIdeographFontFamily:
      options.localIdeographFontFamily === undefined
        ? "'Microsoft YaHei','PingFang SC','Noto Sans CJK SC','Source Han Sans SC',sans-serif"
        : options.localIdeographFontFamily,
    pitchWithRotate: immersive3d,
    dragRotate: immersive3d,
    touchPitch: immersive3d,
    maxPitch: immersive3d ? (options.maxPitch ?? 75) : 0,
    attributionControl: false,
    renderWorldCopies: false
  });
  if (!immersive3d) map.touchZoomRotate.disableRotation();
  if (options.zoomControl !== false)
    map.addControl(
      new NavigationControl({
        showCompass: immersive3d,
        visualizePitch: immersive3d
      }),
      "bottom-right"
    );
  if (options.scaleControl !== false)
    map.addControl(
      new ScaleControl({ maxWidth: 120, unit: "metric" }),
      "bottom-right"
    );
  map.on("load", () => options.onReady?.(map));
  map.on("error", event => {
    options.onError?.(
      `地图出现渲染错误：${event.error?.message ?? "WebGL 或本地地图资源不可用"}`
    );
  });
  map.on("webglcontextlost", () => {
    options.onFatal?.(
      "WebGL 上下文已丢失，地图暂不可用。请恢复浏览器图形加速后重试。"
    );
  });
  return {
    map,
    dispose: () => {
      map.remove();
      if (getWorkerUrl() === workerBlobUrl) setWorkerUrl(previousWorkerUrl);
      URL.revokeObjectURL(workerBlobUrl);
    }
  };
}
