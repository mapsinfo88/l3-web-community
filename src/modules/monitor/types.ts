import dayjs from "dayjs";
import { wireTimeToMillis, wireTimeToText } from "@/utils/wireTime";
import type {
  RawAddChlorine,
  RawArea,
  RawAreaRelate,
  RawBigUser,
  RawCompStation,
  RawDevice,
  RawPressPoint,
  RawPressureStation,
  RawPumpRoom,
  RawWaterCell,
  RawWaterWorks
} from "@/api/monitor";
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}
function toText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}
function toRunning(value: unknown): boolean | null {
  const n = toNumber(value);
  return n === null ? null : n !== 0;
}
function toBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  const n = toNumber(value);
  if (n !== null) return n !== 0;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}
const toMillis = wireTimeToMillis;
const toDateTimeText = wireTimeToText;
export interface WaterCellView {
  code: string;
  parentCode: string;
  name: string;
  deviceType: string;
  lng: number | null;
  lat: number | null;
  collectedAt: number | null;
  collectedAtText: string;
  pumpRunning: boolean | null;
  faulty: boolean | null;
  electricPower: number | null;
  outInstantFlow: number | null;
  totalFlow: number | null;
  waterLevel: number | null;
  outPress: number | null;
  raw: RawWaterCell;
}
export function toWaterCellView(item: RawWaterCell): WaterCellView {
  const millis = toMillis(item?.valueDate);
  return {
    code: toText(item?.code),
    parentCode: toText(item?.parentcode),
    name: toText(item?.deviceName),
    deviceType: toText(item?.deviceType),
    lng: toNumber(item?.lon1),
    lat: toNumber(item?.lat2),
    collectedAt: millis,
    collectedAtText:
      millis === null ? "" : dayjs(millis).format("YYYY-MM-DD HH:mm:ss"),
    pumpRunning: toRunning(item?.pumpRunStatus),
    faulty: toBool(item?.failureStatus),
    electricPower: toNumber(item?.electricPower),
    outInstantFlow: toNumber(item?.outInstantFlow),
    totalFlow: toNumber(item?.totalFlow),
    waterLevel: toNumber(item?.waterLevel),
    outPress: toNumber(item?.outPress),
    raw: item
  };
}
export interface AuxiliaryReading {
  label: string;
  running: boolean | null;
  faulty: boolean | null;
  electricPower: number | null;
}
const AUXILIARY_FIELDS = [
  {
    label: "1# 增压泵",
    running: "addPumpRunStatus1",
    faulty: "addfailureStatus1",
    power: "electricPower1"
  },
  {
    label: "2# 增压泵",
    running: "addPumpRunStatus2",
    faulty: "addfailureStatus2",
    power: "electricPower2"
  }
] as const;
export function toAuxiliaryReadings(item: RawWaterCell): AuxiliaryReading[] {
  return AUXILIARY_FIELDS.map(field => ({
    label: field.label,
    running: toRunning(item[field.running]),
    faulty: toBool(item[field.faulty]),
    electricPower: toNumber(item[field.power])
  }));
}
export interface DeviceNodeView {
  id: number | null;
  code: string;
  parentCode: string;
  name: string;
  deviceType: string;
  levels: string;
  isLeaf: boolean;
  extendAttr: string;
  lng: number | null;
  lat: number | null;
  raw: RawDevice;
}
export function toDeviceView(item: RawDevice): DeviceNodeView {
  const isLeaf = toText(item?.isleaf);
  return {
    id: toNumber(item?.id),
    code: toText(item?.code),
    parentCode: toText(item?.parentcode),
    name: toText(item?.deviceName),
    deviceType: toText(item?.deviceType),
    levels: toText(item?.levels),
    isLeaf: isLeaf === "1" || isLeaf.toLowerCase() === "true",
    extendAttr: toText(item?.extendAttr),
    lng: toNumber(item?.lon),
    lat: toNumber(item?.lat),
    raw: item
  };
}
export interface DeviceTree extends DeviceNodeView {
  children?: DeviceTree[];
}
export function buildDeviceTree(items: RawDevice[]): DeviceTree[] {
  const nodes = items.map(toDeviceView) as DeviceTree[];
  const byCode = new Map(nodes.map(n => [n.code, n]));
  const roots: DeviceTree[] = [];
  for (const node of nodes) {
    const parent = node.parentCode ? byCode.get(node.parentCode) : undefined;
    if (parent) {
      (parent.children ??= []).push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
export function showNumber(value: number | null, digits = 2): string {
  if (value === null) return "—";
  return value.toFixed(digits);
}
export function showText(value: string | null | undefined): string {
  return value ? value : "—";
}
export function showBool(
  value: boolean | null,
  yes: string,
  no: string
): string {
  if (value === null) return "—";
  return value ? yes : no;
}
export interface WaterWorksView {
  code: string;
  name: string;
  deviceType: string;
  lng: number | null;
  lat: number | null;
  collectedAtText: string;
  inTotalFlow: number | null;
  inInstantFlow: number | null;
  inTurbidity: number | null;
  outTotalFlow: number | null;
  outInstantFlow: number | null;
  outInstantFlow2: number | null;
  outWaterPress: number | null;
  outTurbidity: number | null;
  outChlorine: number | null;
  poolLevel1: number | null;
  poolLevel2: number | null;
  poolLevel3: number | null;
  upperLimit: number | null;
  lowerLimit: number | null;
}
export function toWaterWorksView(item: RawWaterWorks): WaterWorksView {
  return {
    code: toText(item?.code),
    name: toText(item?.waterworkName) || toText(item?.deviceName),
    deviceType: toText(item?.deviceType),
    lng: toNumber(item?.lon1),
    lat: toNumber(item?.lat2),
    collectedAtText: toDateTimeText(item?.valueDate),
    inTotalFlow: toNumber(item?.inTotalFlow),
    inInstantFlow: toNumber(item?.inInstantFlow),
    inTurbidity: toNumber(item?.inTurbidity),
    outTotalFlow: toNumber(item?.outTotalFlow),
    outInstantFlow: toNumber(item?.outInstantFlow),
    outInstantFlow2: toNumber(item?.outInstantFlow2),
    outWaterPress: toNumber(item?.outWaterPress),
    outTurbidity: toNumber(item?.outTurbidity),
    outChlorine: toNumber(item?.outChlorine),
    poolLevel1: toNumber(item?.poolLevel1),
    poolLevel2: toNumber(item?.poolLevel2),
    poolLevel3: toNumber(item?.poolLevel3),
    upperLimit: toNumber(item?.upper_Limit),
    lowerLimit: toNumber(item?.lower_Limit)
  };
}
export interface PumpRoomView {
  code: string;
  name: string;
  running: boolean | null;
  faulty: boolean | null;
  electricPower: number | null;
  collectedAtText: string;
}
export function toPumpRoomView(item: RawPumpRoom): PumpRoomView {
  return {
    code: toText(item?.code),
    name: toText(item?.deviceName),
    running: toRunning(item?.pumpRunStatus),
    faulty: toBool(item?.failureStatus),
    electricPower: toNumber(item?.electricPower),
    collectedAtText: toDateTimeText(item?.valueDate)
  };
}
export interface ChlorineTankView {
  code: string;
  name: string;
  running: boolean | null;
  valveOpen: boolean | null;
  tankLevel: number | null;
  dosage: number | null;
  outChlorine: number | null;
  collectedAtText: string;
}
export function toChlorineTankView(item: RawAddChlorine): ChlorineTankView {
  return {
    code: toText(item?.code),
    name: toText(item?.deviceName),
    running: toRunning(item?.pumpRunStatus),
    valveOpen: toBool(item?.valveSwitchStatus),
    tankLevel: toNumber(item?.chlorineTankLevel),
    dosage: toNumber(item?.dosage),
    outChlorine: toNumber(item?.outChlorine),
    collectedAtText: toDateTimeText(item?.valueDate)
  };
}
export interface PressureStationView {
  code: string;
  name: string;
  running: boolean | null;
  faulty: boolean | null;
  electricPower: number | null;
  collectedAtText: string;
}
export function toPressureStationView(
  item: RawPressureStation
): PressureStationView {
  return {
    code: toText(item?.code),
    name: toText(item?.deviceName) || toText(item?.deviceName2),
    running: toRunning(item?.pumpRunStatus),
    faulty: toBool(item?.failureStatus),
    electricPower: toNumber(item?.electricPower),
    collectedAtText: toDateTimeText(item?.valueDate)
  };
}
export interface CompStationView {
  code: string;
  name: string;
  deviceType: string;
  inWaterPress: number | null;
  outWaterPress: number | null;
  outInstantFlow: number | null;
  totalFlow: number | null;
  collectedAtText: string;
}
export function toCompStationView(item: RawCompStation): CompStationView {
  return {
    code: toText(item?.code),
    name: toText(item?.deviceName) || toText(item?.deviceName2),
    deviceType: toText(item?.deviceType),
    inWaterPress: toNumber(item?.inWaterPress),
    outWaterPress: toNumber(item?.outWaterPress),
    outInstantFlow: toNumber(item?.outInstantFlow),
    totalFlow: toNumber(item?.totalFlow),
    collectedAtText: toDateTimeText(item?.valueDate)
  };
}
export interface PressPointView {
  code: string;
  name: string;
  parentCode: string;
  deviceType: string;
  press: number | null;
  upperLimit: number | null;
  lowerLimit: number | null;
  lng: number | null;
  lat: number | null;
  collectedAtText: string;
}
export function toPressPointView(item: RawPressPoint): PressPointView {
  return {
    code: toText(item?.code),
    name: toText(item?.pressPointName) || toText(item?.deviceName),
    parentCode: toText(item?.parentcode),
    deviceType: toText(item?.deviceType),
    press: toNumber(item?.press),
    upperLimit: toNumber(item?.upper_Limit),
    lowerLimit: toNumber(item?.lower_Limit),
    lng: toNumber(item?.lon1),
    lat: toNumber(item?.lat2),
    collectedAtText: toDateTimeText(item?.valueDate)
  };
}
export interface BigUserView {
  code: string;
  name: string;
  deviceType: string;
  address: string;
  flow: number | null;
  totalFlow: number | null;
  press: number | null;
  meterType: string;
  meterKJ: string;
  lng: number | null;
  lat: number | null;
  collectedAtText: string;
}
export function toBigUserView(item: RawBigUser): BigUserView {
  return {
    code: toText(item?.code),
    name: toText(item?.deviceName),
    deviceType: toText(item?.deviceType),
    address: toText(item?.address),
    flow: toNumber(item?.flow),
    totalFlow: toNumber(item?.totalFlow),
    press: toNumber(item?.press),
    meterType: toText(item?.meterType),
    meterKJ: toText(item?.meterKJ),
    lng: toNumber(item?.lon1),
    lat: toNumber(item?.lat2),
    collectedAtText: toDateTimeText(item?.valueDate)
  };
}
export interface AreaDeviceView {
  code: string;
  name: string;
  parentCode: string;
  areaType: string;
  deviceType: string;
}
export function toAreaDeviceView(item: RawArea): AreaDeviceView {
  return {
    code: toText(item?.code) || toText(item?.areaID),
    name: toText(item?.deviceName) || toText(item?.areaName),
    parentCode: toText(item?.parentcode) || toText(item?.fAreaID),
    areaType: toText(item?.areaType),
    deviceType: toText(item?.deviceType) || "区域"
  };
}
export interface BigUserNodeView {
  code: string;
  name: string;
  parentCode: string;
  deviceType: string;
  lng: number | null;
  lat: number | null;
}
export function toBigUserNodeView(item: RawAreaRelate): BigUserNodeView {
  return {
    code: toText(item?.code) || toText(item?.meterID),
    name: toText(item?.deviceName) || toText(item?.address),
    parentCode: toText(item?.areaID),
    deviceType: toText(item?.deviceType) || "大用户",
    lng: toNumber(item?.lon) ?? toNumber(item?.longtitude),
    lat: toNumber(item?.lat) ?? toNumber(item?.latitude)
  };
}
