import type { RawDevice } from "@/api/monitor";
import type { RawFeature } from "@/api/gis";
export interface DeviceFeatureProperties {
  code: string;
  deviceName: string;
  deviceType: string;
  parentcode: string;
  levels: string;
  isleaf: string;
}
export type DeviceFeature = RawFeature<DeviceFeatureProperties>;
export const CATEGORY_LEVEL = "2";
export const COORD_SANITY_BOX = {
  minX: 115.6,
  minY: 39.5,
  maxX: 116.9,
  maxY: 40.3
} as const;
export interface DeviceSkipped {
  category: number;
  noCoord: number;
  outOfBox: number;
}
export interface DeviceLayer {
  features: DeviceFeature[];
  skipped: DeviceSkipped;
}
function toText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}
function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}
function inBox(lng: number, lat: number): boolean {
  return (
    lng >= COORD_SANITY_BOX.minX &&
    lng <= COORD_SANITY_BOX.maxX &&
    lat >= COORD_SANITY_BOX.minY &&
    lat <= COORD_SANITY_BOX.maxY
  );
}
export function toDeviceFeatures(rows: readonly RawDevice[]): DeviceLayer {
  const features: DeviceFeature[] = [];
  const skipped: DeviceSkipped = { category: 0, noCoord: 0, outOfBox: 0 };
  for (const row of rows) {
    const levels = toText(row?.levels);
    if (levels === CATEGORY_LEVEL) {
      skipped.category += 1;
      continue;
    }
    const lng = toFiniteNumber(row?.lon);
    const lat = toFiniteNumber(row?.lat);
    if (lng === null || lat === null) {
      skipped.noCoord += 1;
      continue;
    }
    if (!inBox(lng, lat)) {
      skipped.outOfBox += 1;
      continue;
    }
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: {
        code: toText(row?.code),
        deviceName: toText(row?.deviceName),
        deviceType: toText(row?.deviceType),
        parentcode: toText(row?.parentcode),
        levels,
        isleaf: toText(row?.isleaf)
      }
    });
  }
  return { features, skipped };
}
export function skippedNote(skipped: DeviceSkipped): string {
  const parts: string[] = [];
  if (skipped.category) parts.push(`${skipped.category} 行是条目类别`);
  if (skipped.noCoord) parts.push(`${skipped.noCoord} 行无坐标`);
  if (skipped.outOfBox) parts.push(`${skipped.outOfBox} 行坐标超出合理范围`);
  return parts.length ? `已剔除 ${parts.join("、")}，不进图` : "";
}
