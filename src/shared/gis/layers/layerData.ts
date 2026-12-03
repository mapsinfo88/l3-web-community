import {
  pipeLayers,
  pipePoints,
  type GisBBox,
  type RawFeature,
  type RawFeatureCollection,
  type RawPipeProperties,
  type RawPointProperties
} from "@/api/gis";
import { selectSubDevices } from "@/api/monitor";
import type { Outcome } from "@/api/adapters/envelope";
export type AnyFeature = RawFeature<RawPipeProperties | RawPointProperties>;
export function publicUrl(path: string): string {
  const base = import.meta.env.VITE_PUBLIC_PATH ?? "";
  return `${base.endsWith("/") ? base : `${base}/`}${path}`;
}
export async function loadBoundary(
  url: string,
  signal?: AbortSignal
): Promise<Outcome<RawFeatureCollection<Record<string, unknown>>>> {
  try {
    const response = await fetch(publicUrl(url), { signal });
    if (!response.ok) {
      return {
        ok: false,
        kind: "http",
        message: `区界文件读取失败（HTTP ${response.status}）`,
        shape: "transport",
        status: response.status
      };
    }
    const text = await response.text();
    const value = JSON.parse(text) as RawFeatureCollection<
      Record<string, unknown>
    >;
    if (value?.type !== "FeatureCollection" || !Array.isArray(value.features)) {
      return {
        ok: false,
        kind: "parse",
        message: "区界文件不是 FeatureCollection",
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
    return {
      ok: false,
      kind: "network",
      message: "区界文件不可用，地图只有底色",
      shape: "transport",
      status: 0
    };
  }
}
export const loadPipeLines = (bbox?: GisBBox, signal?: AbortSignal) =>
  pipeLayers(bbox, signal);
export const loadPipePoints = (bbox?: GisBBox, signal?: AbortSignal) =>
  pipePoints(bbox, signal);
export const loadDevicePoints = (signal?: AbortSignal) =>
  selectSubDevices(signal);
export function featureCoordinates(
  feature: RawFeature<unknown>
): [number, number][] {
  const coordinates: [number, number][] = [];
  const walk = (input: unknown): void => {
    if (typeof input === "number") return;
    if (Array.isArray(input)) {
      if (typeof input[0] === "number")
        coordinates.push(input as [number, number]);
      else input.forEach(walk);
    }
  };
  walk(
    (
      feature.geometry as {
        coordinates?: unknown;
      }
    )?.coordinates
  );
  return coordinates;
}
export function featureCenter(
  feature: RawFeature<unknown>
): [number, number] | undefined {
  const coordinates = featureCoordinates(feature);
  if (!coordinates.length) return undefined;
  const xs = coordinates.map(point => point[0]);
  const ys = coordinates.map(point => point[1]);
  return [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2
  ];
}
