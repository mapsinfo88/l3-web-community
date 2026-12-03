import dayjs from "dayjs";
import { wireTimeToMillis } from "@/utils/wireTime";
import type { MonitorAllData, RawDevice, RawWaterCell } from "@/api/monitor";
import type { AlarmSettingRecord } from "@/api/system";
import { COORD_SANITY_BOX } from "@/shared/gis/layers/devicePoints";
import type {
  DevicePoint,
  HeroType,
  HeroView,
  OffmapGroup,
  OverviewInput,
  OverviewViewModel,
  RunState,
  StatusDevice,
  StatusSummary
} from "./types";
const HOUR_MS = 3600000;
const DAY_MS = 86400000;
export function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}
export function asText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}
export function coordInBox(lon: number, lat: number): boolean {
  return (
    lon >= COORD_SANITY_BOX.minX &&
    lon <= COORD_SANITY_BOX.maxX &&
    lat >= COORD_SANITY_BOX.minY &&
    lat <= COORD_SANITY_BOX.maxY
  );
}
export function deviceCoord(row: RawDevice): {
  lon: number;
  lat: number;
} | null {
  const lon = asNumber(row?.lon);
  const lat = asNumber(row?.lat);
  return lon === null || lat === null || !coordInBox(lon, lat)
    ? null
    : { lon, lat };
}
export function wireCoord(row: { lon1?: unknown; lat2?: unknown }): {
  lon: number;
  lat: number;
} | null {
  const lon = asNumber(row?.lon1);
  const lat = asNumber(row?.lat2);
  return lon === null || lat === null || !coordInBox(lon, lat)
    ? null
    : { lon, lat };
}
export function readMillis(value: unknown): number | null {
  return wireTimeToMillis(value);
}
export function formatMillis(millis: number | null): string | null {
  if (millis === null || !Number.isFinite(millis)) return null;
  return dayjs(millis).format("YYYY-MM-DD HH:mm:ss");
}
export function isCategoryRow(row: RawDevice): boolean {
  const name = asText(row?.deviceName).trim();
  const type = asText(row?.deviceType).trim();
  return (
    name !== "" && name === type && (type === "水源井" || type === "监测点")
  );
}
export function isSuspect(value: number | null): boolean {
  return value !== null && (value < 0 || value > 300);
}
export function staleOf(millis: number | null, anchor: number | null): boolean {
  return millis !== null && anchor !== null && millis < anchor - HOUR_MS;
}
function heroTypeOf(deviceType: string): HeroType | null {
  if (deviceType.includes("水厂")) return "水厂";
  if (deviceType.includes("加压站")) return "加压站";
  if (deviceType.includes("监测点") || deviceType.includes("测压点"))
    return "监测点";
  return null;
}
const TYPE_ORDER: Record<HeroType, number> = {
  水厂: 0,
  加压站: 1,
  监测点: 2
};
interface FieldSpec {
  key: string;
  label: string;
}
const HERO_FIELDS: Record<HeroType, FieldSpec[]> = {
  水厂: [
    { key: "outWaterPress", label: "出水压力" },
    { key: "outInstantFlow", label: "瞬时流量" },
    { key: "outTurbidity", label: "出厂浊度" },
    { key: "outChlorine", label: "出水余氯" }
  ],
  加压站: [
    { key: "outWaterPress", label: "出水压力" },
    { key: "inWaterPress", label: "进水压力" },
    { key: "outInstantFlow", label: "瞬时流量" },
    { key: "totalFlow", label: "累计流量" }
  ],
  监测点: [{ key: "press", label: "压力" }]
};
const WELL_FIELDS: FieldSpec[] = [
  { key: "outPress", label: "出水压力" },
  { key: "waterLevel", label: "水位" },
  { key: "outInstantFlow", label: "瞬时流量" },
  { key: "totalFlow", label: "累计流量" }
];
interface Reading {
  value: number | null;
  fieldLabel: string;
  millis: number | null;
  coord: {
    lon: number;
    lat: number;
  } | null;
}
function pickReading(row: unknown, fields: readonly FieldSpec[]): Reading {
  const source = (row ?? {}) as Record<string, unknown>;
  const millis = readMillis(source.valueDate);
  const coord = wireCoord(
    source as {
      lon1?: unknown;
      lat2?: unknown;
    }
  );
  for (const field of fields) {
    const value = asNumber(source[field.key]);
    if (value !== null)
      return { value, fieldLabel: field.label, millis, coord };
  }
  return {
    value: null,
    fieldLabel: fields[0]?.label ?? "读数",
    millis,
    coord
  };
}
function groupRowsByCode(rows: readonly unknown[]): Map<string, unknown[]> {
  const map = new Map<string, unknown[]>();
  for (const row of rows) {
    const code = rowCode(row);
    if (!code) continue;
    const list = map.get(code);
    if (list) list.push(row);
    else map.set(code, [row]);
  }
  return map;
}
function pickLatestReading(
  rows: readonly unknown[],
  fields: readonly FieldSpec[]
): Reading & {
  fallback: boolean;
} {
  if (rows.length === 0) {
    return { ...pickReading(null, fields), fallback: false };
  }
  const ordered = rows
    .map((row, index) => ({
      row,
      index,
      millis: readMillis(
        (
          row as {
            valueDate?: unknown;
          } | null
        )?.valueDate
      )
    }))
    .sort(
      (a, b) =>
        (b.millis ?? -Infinity) - (a.millis ?? -Infinity) || a.index - b.index
    );
  for (let i = 0; i < ordered.length; i += 1) {
    const reading = pickReading(ordered[i].row, fields);
    if (reading.value !== null) return { ...reading, fallback: i > 0 };
  }
  return { ...pickReading(ordered[0].row, fields), fallback: false };
}
export function anchorOf(rows: readonly unknown[]): number | null {
  let max: number | null = null;
  for (const row of rows) {
    const millis = readMillis(
      (
        row as {
          valueDate?: unknown;
        } | null
      )?.valueDate
    );
    if (millis !== null && (max === null || millis > max)) max = millis;
  }
  return max;
}
function monitorRows(data: MonitorAllData): unknown[] {
  if (!data) return [];
  return [
    ...(data["水厂"] ?? []),
    ...(data["加压站"] ?? []),
    ...(data["监测点"] ?? []),
    ...(data["水源井"] ?? []),
    ...(data["大用户"] ?? [])
  ];
}
function rowCode(row: unknown): string {
  return asText(
    (
      row as {
        code?: unknown;
      } | null
    )?.code
  );
}
function thresholdOf(
  code: string,
  settings: readonly AlarmSettingRecord[]
): {
  lower: number;
  upper: number;
} | null {
  const hit = settings.find(item => asText(item?.alarmCode) === code);
  if (!hit) return null;
  const lower = asNumber(hit.lowerLimit);
  const upper = asNumber(hit.upperLimit);
  return lower === null || upper === null ? null : { lower, upper };
}
function mergeDevices(
  level2: readonly RawDevice[],
  subDevices: readonly RawDevice[]
): RawDevice[] {
  const byCode = new Map<string, RawDevice>();
  for (const row of [...level2, ...subDevices]) {
    if (!row || isCategoryRow(row)) continue;
    const code = asText(row.code);
    if (!code || byCode.has(code)) continue;
    byCode.set(code, row);
  }
  return [...byCode.values()];
}
function readingIndex(rows: readonly unknown[]): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const row of rows) {
    const code = rowCode(row);
    if (code && !map.has(code)) map.set(code, row);
  }
  return map;
}
export function buildHeroes(
  devices: readonly RawDevice[],
  data: MonitorAllData,
  settings: readonly AlarmSettingRecord[],
  settingsKnown: boolean,
  anchor: number | null
): HeroView[] {
  const byCode = groupRowsByCode(monitorRows(data));
  const heroes: HeroView[] = [];
  const seen = new Set<string>();
  for (const device of devices) {
    const code = asText(device.code);
    const type = heroTypeOf(asText(device.deviceType));
    if (!code || !type || seen.has(code)) continue;
    seen.add(code);
    const coord = deviceCoord(device);
    const reading = pickLatestReading(
      byCode.get(code) ?? [],
      HERO_FIELDS[type]
    );
    const position = coord ?? reading.coord;
    if (!position) continue;
    const millis = reading.millis;
    heroes.push({
      code,
      name: asText(device.deviceName) || code,
      type,
      lon: position.lon,
      lat: position.lat,
      value: reading.value,
      fieldLabel: reading.fieldLabel,
      unit: null,
      valueDate: formatMillis(millis),
      valueMillis: millis,
      hasReading: reading.value !== null,
      fallback: reading.fallback,
      threshold: thresholdOf(code, settings),
      thresholdKnown: settingsKnown,
      stale: staleOf(millis, anchor),
      suspect: isSuspect(reading.value)
    });
  }
  return heroes.sort(
    (a, b) =>
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.code.localeCompare(b.code)
  );
}
export function buildClustered(
  devices: readonly RawDevice[],
  heroCodes: ReadonlySet<string>,
  wells: readonly RawWaterCell[],
  anchor: number | null
): DevicePoint[] {
  const wellRows = readingIndex(wells);
  const out: DevicePoint[] = [];
  for (const device of devices) {
    const code = asText(device.code);
    if (!code || heroCodes.has(code)) continue;
    const coord = deviceCoord(device);
    if (!coord) continue;
    const reading = pickReading(wellRows.get(code), WELL_FIELDS);
    const millis = reading.millis;
    out.push({
      code,
      name: asText(device.deviceName) || code,
      type: asText(device.deviceType) || "设备",
      lon: coord.lon,
      lat: coord.lat,
      value: reading.value,
      fieldLabel: reading.fieldLabel,
      valueDate: formatMillis(millis),
      stale: staleOf(millis, anchor),
      suspect: isSuspect(reading.value)
    });
  }
  return out;
}
export function buildOffmap(devices: readonly RawDevice[]): OffmapGroup[] {
  const counts = new Map<string, number>();
  for (const device of devices) {
    if (deviceCoord(device)) continue;
    const type = asText(device.deviceType) || "未分类";
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}
export interface ScreenPoint<T> {
  x: number;
  y: number;
  item: T;
}
export interface ScreenCluster<T> {
  x: number;
  y: number;
  items: T[];
}
export function clusterScreenPoints<T>(
  points: readonly ScreenPoint<T>[],
  radius = 56,
  scatterZoom = false
): ScreenCluster<T>[] {
  if (scatterZoom)
    return points.map(point => ({
      x: point.x,
      y: point.y,
      items: [point.item]
    }));
  const clusters: Array<
    ScreenCluster<T> & {
      count: number;
    }
  > = [];
  for (const point of points) {
    const found = clusters.find(
      cluster => Math.hypot(cluster.x - point.x, cluster.y - point.y) <= radius
    );
    if (found) {
      const count = found.count + 1;
      found.x += (point.x - found.x) / count;
      found.y += (point.y - found.y) / count;
      found.count = count;
      found.items.push(point.item);
    } else {
      clusters.push({
        x: point.x,
        y: point.y,
        items: [point.item],
        count: 1
      });
    }
  }
  return clusters.map(({ x, y, items }) => ({ x, y, items }));
}
export function buildOverviewViewModel(
  input: OverviewInput
): OverviewViewModel {
  const devices = mergeDevices(input.level2, input.subDevices);
  const anchor = anchorOf([...input.wells, ...monitorRows(input.monitorAll)]);
  const heroes = buildHeroes(
    devices,
    input.monitorAll,
    input.settings,
    input.settingsKnown,
    anchor
  );
  const clustered = buildClustered(
    devices,
    new Set(heroes.map(hero => hero.code)),
    input.wells,
    anchor
  );
  const offmap = buildOffmap(devices);
  return {
    heroes,
    clustered,
    offmap,
    offmapCount: offmap.reduce((sum, group) => sum + group.count, 0),
    mapCount: heroes.length + clustered.length,
    anchorMillis: anchor,
    staleCount:
      heroes.filter(hero => hero.stale).length +
      clustered.filter(point => point.stale).length
  };
}
export function dayWindow(anchor: number | null): {
  start: number;
  end: number;
} | null {
  if (anchor === null) return null;
  return { start: anchor - DAY_MS, end: anchor };
}
export interface RunStatusRow {
  code?: unknown;
  deviceName?: unknown;
  deviceType?: unknown;
  pumpRunStatus?: unknown;
  failureStatus?: unknown;
  valueDate?: unknown;
}
export interface StatusInput {
  wells: readonly RunStatusRow[];
  pumps: readonly RunStatusRow[];
  parentNameByCode: ReadonlyMap<string, string>;
  anchor: number | null;
}
export function runStateOf(row: RunStatusRow): RunState {
  const fault = asNumber(row?.failureStatus);
  const run = asNumber(row?.pumpRunStatus);
  if (fault === 1) return "fault";
  if (run === 1) return "run";
  if (run === 0) return "stop";
  return "unknown";
}
const STATE_ORDER: Record<RunState, number> = {
  fault: 0,
  stop: 1,
  unknown: 2,
  run: 3
};
export const RUN_STATE_LABEL: Record<RunState, string> = {
  run: "运行",
  stop: "停止",
  fault: "故障",
  unknown: "未知"
};
export const RUN_STATE_TONE: Record<
  RunState,
  "danger" | "warn" | "ok" | undefined
> = {
  fault: "danger",
  stop: "warn",
  run: "ok",
  unknown: undefined
};
export function buildStatusList(input: StatusInput): {
  summary: StatusSummary;
  devices: StatusDevice[];
} {
  const devices: StatusDevice[] = [];
  const seen = new Set<string>();
  const push = (row: RunStatusRow, typeHint: string, parentName: string) => {
    const code = asText(row?.code);
    if (!code || seen.has(code)) return;
    seen.add(code);
    const millis = readMillis(row?.valueDate);
    const type = asText(row?.deviceType) || typeHint;
    devices.push({
      code,
      name: asText(row?.deviceName) || code,
      type,
      parentName,
      state: runStateOf(row),
      valueDate: formatMillis(millis),
      valueMillis: millis,
      stale: staleOf(millis, input.anchor)
    });
  };
  for (const row of input.wells) push(row, "水源井", "");
  for (const row of input.pumps) {
    const code = asText(row?.code);
    push(row, "泵", input.parentNameByCode.get(code) ?? "");
  }
  devices.sort(
    (a, b) =>
      STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
      a.type.localeCompare(b.type) ||
      a.name.localeCompare(b.name) ||
      a.code.localeCompare(b.code)
  );
  const summary: StatusSummary = {
    run: 0,
    stop: 0,
    fault: 0,
    unknown: 0,
    total: devices.length,
    asOf: null,
    noFaultSensor: 0
  };
  let latest = -Infinity;
  for (const device of devices) {
    summary[device.state] += 1;
    if (device.valueMillis !== null && device.valueMillis > latest)
      latest = device.valueMillis;
  }
  for (const row of [...input.wells, ...input.pumps])
    if (asNumber(row?.failureStatus) === null) summary.noFaultSensor += 1;
  summary.asOf = latest === -Infinity ? null : formatMillis(latest);
  return { summary, devices };
}
