import type { RawDevice, RawWaterCell, MonitorAllData } from "@/api/monitor";
import type { AlarmSettingRecord } from "@/api/system";
export type HeroType = "水厂" | "加压站" | "监测点";
export interface HeroView {
  code: string;
  name: string;
  type: HeroType;
  lon: number;
  lat: number;
  value: number | null;
  fieldLabel: string;
  unit: string | null;
  valueDate: string | null;
  valueMillis: number | null;
  hasReading: boolean;
  fallback: boolean;
  threshold: {
    lower: number;
    upper: number;
  } | null;
  thresholdKnown: boolean;
  stale: boolean;
  suspect: boolean;
}
export interface DevicePoint {
  code: string;
  name: string;
  type: string;
  lon: number;
  lat: number;
  value: number | null;
  fieldLabel: string;
  valueDate: string | null;
  stale: boolean;
  suspect: boolean;
}
export interface OffmapGroup {
  type: string;
  count: number;
}
export interface AsOf {
  reading: string | null;
  alarm: string | null;
  ops: string | null;
}
export interface OverviewViewModel {
  heroes: HeroView[];
  clustered: DevicePoint[];
  offmap: OffmapGroup[];
  offmapCount: number;
  mapCount: number;
  anchorMillis: number | null;
  staleCount: number;
}
export interface OverviewInput {
  level2: readonly RawDevice[];
  subDevices: readonly RawDevice[];
  wells: readonly RawWaterCell[];
  monitorAll: MonitorAllData;
  settings: readonly AlarmSettingRecord[];
  settingsKnown: boolean;
}
export interface TagAnchor {
  x: number;
  y: number;
  code: string;
}
export interface FactTarget {
  kind: "device" | "pipe" | "alarm" | "todo" | "cluster";
  key: string;
  title: string;
  subtitle: string;
  rows: Array<{
    label: string;
    value: string;
  }>;
  warning?: string;
}
export interface ListRow {
  key: string;
  label: string;
  value: string;
  note: string;
  factKey?: string;
  stale?: boolean;
  tone?: "danger" | "warn" | "ok";
}
export type RunState = "run" | "stop" | "fault" | "unknown";
export interface StatusDevice {
  code: string;
  name: string;
  type: string;
  parentName: string;
  state: RunState;
  valueDate: string | null;
  valueMillis: number | null;
  stale: boolean;
}
export interface StatusSummary {
  run: number;
  stop: number;
  fault: number;
  unknown: number;
  total: number;
  asOf: string | null;
  noFaultSensor: number;
}
