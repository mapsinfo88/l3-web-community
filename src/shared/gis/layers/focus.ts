import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import type { AnyFeature } from "./layerData";
import type { DeviceFeature } from "./devicePoints";
export type FocusField = "objectid" | "pno" | "device";
export type FocusLayerId = "pipes" | "points" | "devices";
export interface FocusTarget {
  readonly by: FocusField;
  readonly value: string;
}
export interface FeaturePools {
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly points: readonly RawFeature<RawPointProperties>[];
  readonly devices: readonly DeviceFeature[];
}
export interface FocusMatch {
  readonly feature: AnyFeature | DeviceFeature;
  readonly layerId: FocusLayerId;
}
export function parseFocusQuery(
  query: Record<string, unknown>
): FocusTarget | null {
  const raw = query.focus;
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;
  const by: FocusField =
    query.by === "pno" ? "pno" : query.by === "device" ? "device" : "objectid";
  return { by, value };
}
const LOOKUP: Record<
  FocusField,
  {
    field: string;
    layers: readonly FocusLayerId[];
  }
> = {
  objectid: { field: "OBJECTID", layers: ["pipes", "points"] },
  pno: { field: "PNO", layers: ["points"] },
  device: { field: "code", layers: ["devices"] }
};
function propText(properties: unknown, field: string): string {
  return String(
    (properties as Record<string, unknown> | undefined)?.[field] ?? ""
  );
}
export function findFeature(
  pools: FeaturePools,
  by: FocusField,
  value: string
): FocusMatch | null {
  if (!value) return null;
  const rule = LOOKUP[by];
  const ordered: readonly [
    FocusLayerId,
    readonly (AnyFeature | DeviceFeature)[]
  ][] = [
    ["pipes", pools.pipes],
    ["points", pools.points],
    ["devices", pools.devices]
  ];
  for (const [layerId, list] of ordered) {
    if (!rule.layers.includes(layerId)) continue;
    const hit = list.find(
      feature => propText(feature.properties, rule.field) === value
    );
    if (hit) return { feature: hit, layerId };
  }
  return null;
}
