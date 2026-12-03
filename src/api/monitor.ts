import { callApi } from "@/api/adapters/client";
import type { Outcome } from "@/api/adapters/envelope";
import type { components } from "@/contracts-gen/monitor";
export type RawWaterCell = components["schemas"]["WaterCell"];
export type RawDevice = components["schemas"]["Device"];
export type RawArea = components["schemas"]["AreaDevice"];
export type RawAreaRelate = components["schemas"]["AreaDeviceRelate"];
export type RawWaterWorks = components["schemas"]["WaterWorks"];
export type RawPumpRoom = components["schemas"]["PumpRoom"];
export type RawAddChlorine = components["schemas"]["AddChlorine"];
export type RawPressureStation = components["schemas"]["PressureStation"];
export type RawPressPoint = components["schemas"]["PressPoint"];
export type RawCompStation = components["schemas"]["CompStation"];
export type RawBigUser = components["schemas"]["BigUser"];
export type MonitorAllData = components["schemas"]["MonitorAllData"];
export type RawYunYing = components["schemas"]["YunYing"];
export const MONITOR_TYPES = {
  waterWorks: "水厂",
  waterCell: "水源井",
  compStation: "加压站",
  pressPoint: "监测点",
  bigUser: "大用户"
} as const;
export type MonitorType = (typeof MONITOR_TYPES)[keyof typeof MONITOR_TYPES];
export async function selectAllWells(
  signal?: AbortSignal
): Promise<Outcome<RawWaterCell[]>> {
  return callApi<RawWaterCell[]>(
    {
      opId: "monnitor.selectAll",
      method: "get",
      path: "/monnitor/selectAll.do",
      signal
    },
    "array"
  );
}
export async function selectMonitorAll(
  deviceTypes: MonitorType[],
  codesByType: string[][],
  signal?: AbortSignal
): Promise<Outcome<MonitorAllData>> {
  return callApi<MonitorAllData>(
    {
      opId: "monnitor.selectMonitorAll",
      method: "get",
      path: "/monnitor/selectMonitorAll.do",
      query: {
        paras: deviceTypes.join(","),
        paras2: codesByType.map(codes => codes.join("/")).join(",")
      },
      signal
    },
    "object"
  );
}
export async function selectDevicesByLevel(
  levels: number,
  signal?: AbortSignal
): Promise<Outcome<RawDevice[]>> {
  return callApi<RawDevice[]>(
    {
      opId: "device.selectDevicesByLevel",
      method: "get",
      path: "/device/selectDevicesByLevel.do",
      query: { levels },
      signal
    },
    "array"
  );
}
export async function selectSubDevices(
  signal?: AbortSignal
): Promise<Outcome<RawDevice[]>> {
  return callApi<RawDevice[]>(
    {
      opId: "device.selectSubDevidesByIds",
      method: "get",
      path: "/device/selectSubDevidesByIds.do",
      signal
    },
    "array"
  );
}
export async function selectDevicesByParent(
  deviceType: string,
  parentcode: string,
  signal?: AbortSignal
): Promise<Outcome<RawDevice[]>> {
  return callApi<RawDevice[]>(
    {
      opId: "device.selectDevideByParentIdAndDeviceType",
      method: "get",
      path: "/device/selectDevideByParentIdAndDeviceType.do",
      query: { deviceType, parentcode },
      signal
    },
    "array"
  );
}
export async function selectAreas(
  signal?: AbortSignal
): Promise<Outcome<RawArea[]>> {
  return callApi<RawArea[]>(
    {
      opId: "area.selectAreas",
      method: "get",
      path: "/area/selectAreas.do",
      signal
    },
    "array"
  );
}
export async function selectAreaChildren(
  signal?: AbortSignal
): Promise<Outcome<RawArea[]>> {
  return callApi<RawArea[]>(
    {
      opId: "area.selectAreaByParentCodes",
      method: "get",
      path: "/area/selectAreaByParentCodes.do",
      signal
    },
    "array"
  );
}
export async function selectAreaDevices(
  areaId: string,
  signal?: AbortSignal
): Promise<Outcome<RawAreaRelate[]>> {
  return callApi<RawAreaRelate[]>(
    {
      opId: "areaRelate.selectAreaDeviceRelateByAreaId",
      method: "get",
      path: "/areaRelate/selectAreaDeviceRelateByAreaId.do",
      query: { areaId },
      signal
    },
    "array"
  );
}
export async function selectWaterWorksByCode(
  code: string,
  signal?: AbortSignal
): Promise<Outcome<RawWaterWorks[]>> {
  return callApi<RawWaterWorks[]>(
    {
      opId: "monnitor.selectWorksByCode",
      method: "get",
      path: "/monnitor/selectWorksByCode.do",
      query: { code },
      signal
    },
    "array"
  );
}
export async function selectWellsByParent(
  parentCode: string,
  signal?: AbortSignal
): Promise<Outcome<RawWaterCell[]>> {
  return callApi<RawWaterCell[]>(
    {
      opId: "monnitor.selectByDeviceTypeAndPrentCode",
      method: "get",
      path: "/monnitor/selectByDeviceTypeAndPrentCode.do",
      query: { deviceType: MONITOR_TYPES.waterCell, parentCode },
      signal
    },
    "array"
  );
}
export async function selectPressPointsByParent(
  parentCode: string,
  signal?: AbortSignal
): Promise<Outcome<RawPressPoint[]>> {
  return callApi<RawPressPoint[]>(
    {
      opId: "monnitor.selectPressPointByDeviceTypeAndPrentCode",
      method: "get",
      path: "/monnitor/selectPressPointByDeviceTypeAndPrentCode.do",
      query: { deviceType: MONITOR_TYPES.pressPoint, parentCode },
      signal
    },
    "array"
  );
}
export async function selectPressPointByCode(
  code: string,
  signal?: AbortSignal
): Promise<Outcome<RawPressPoint | null>> {
  return callApi<RawPressPoint | null>(
    {
      opId: "monnitor.selectPressPointByCode",
      method: "get",
      path: "/monnitor/selectPressPointByCode.do",
      query: { code },
      signal
    },
    "object"
  );
}
export async function selectPumpsByParent(
  parentCode: string,
  signal?: AbortSignal,
  deviceType: "配水泵" | "加压泵" = "配水泵"
): Promise<Outcome<RawPumpRoom[]>> {
  return callApi<RawPumpRoom[]>(
    {
      opId: "monnitor.selectPupmByDeviceTypeAndPrentCode",
      method: "get",
      path: "/monnitor/selectPupmByDeviceTypeAndPrentCode.do",
      query: { deviceType, parentCode },
      signal
    },
    "array"
  );
}
export async function selectChlorineTanksByParent(
  parentCode: string,
  signal?: AbortSignal
): Promise<Outcome<RawAddChlorine[]>> {
  return callApi<RawAddChlorine[]>(
    {
      opId: "monnitor.selectAddChlorineByDeviceTypeAndPrentCode",
      method: "get",
      path: "/monnitor/selectAddChlorineByDeviceTypeAndPrentCode.do",
      query: { deviceType: "加氯罐", parentCode },
      signal
    },
    "array"
  );
}
export async function selectPressureStationsByParent(
  parentCode: string,
  signal?: AbortSignal
): Promise<Outcome<RawPressureStation[]>> {
  return callApi<RawPressureStation[]>(
    {
      opId: "monnitor.selectPressureStationByDeviceTypeAndPrentCode",
      method: "get",
      path: "/monnitor/selectPressureStationByDeviceTypeAndPrentCode.do",
      query: { deviceType: "加压泵", parentCode },
      signal
    },
    "array"
  );
}
export async function selectCompStationByCode(
  code: string,
  signal?: AbortSignal
): Promise<Outcome<RawCompStation[]>> {
  return callApi<RawCompStation[]>(
    {
      opId: "monnitor.selectCompStationMonitorByCode",
      method: "get",
      path: "/monnitor/selectCompStationMonitorByCode.do",
      query: { code },
      signal
    },
    "array"
  );
}
export async function selectBigUsersByArea(
  areaId: string,
  signal?: AbortSignal
): Promise<Outcome<RawBigUser[]>> {
  return callApi<RawBigUser[]>(
    {
      opId: "bigUser.selectBigUserMonitorByAreaID",
      method: "get",
      path: "/bigUser/selectBigUserMonitorByAreaID.do",
      query: { areaId },
      signal
    },
    "array"
  );
}
export async function selectBigUserById(
  bigUserID: string,
  signal?: AbortSignal
): Promise<Outcome<RawBigUser[]>> {
  return callApi<RawBigUser[]>(
    {
      opId: "bigUser.selectBigUserMonitorByBigUserID",
      method: "get",
      path: "/bigUser/selectBigUserMonitorByBigUserID.do",
      query: { bigUserID },
      signal
    },
    "array"
  );
}
export async function selectYunYing(
  signal?: AbortSignal
): Promise<Outcome<RawYunYing[]>> {
  return callApi<RawYunYing[]>(
    {
      opId: "monnitor.selectYunYing",
      method: "get",
      path: "/monnitor/procedureUp_selectYunYing.do",
      signal
    },
    "array"
  );
}
export async function selectWaterCellByCode(
  code: string,
  signal?: AbortSignal
): Promise<Outcome<RawWaterCell | null>> {
  return callApi<RawWaterCell | null>(
    {
      opId: "monnitor.selectWaterCellByCode",
      method: "get",
      path: "/monnitor/selectWaterCellByCode.do",
      query: { code },
      signal
    },
    "object"
  );
}
export type RawSeriesPoint = components["schemas"]["PublicMonitorSeriesPoint"];
export type RawSeriesData = NonNullable<
  components["schemas"]["PublicMonitorSeriesEnvelope"]["data"]
>;
export type RawTwoSeriesData = NonNullable<
  components["schemas"]["PublicMonitorTwoSeriesEnvelope"]["data"]
>;
export type RawPressSeriesData = NonNullable<
  components["schemas"]["PublicMonitorPressSeriesEnvelope"]["data"]
>;
export interface RawPageResult<T> {
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
  dataList: T[];
}
export interface HistoryRange {
  code: string;
  startTime: string;
  endTime: string;
}
export function selectWellSeries(
  params: HistoryRange & {
    fieldName: "waterLevel" | "outInstantFlow" | "outPress" | "electricPower";
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "monnitor.selectWellSinglByCodeAndTime",
      method: "get",
      path: "/monnitor/selectWellSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectWellTwoSeries(
  params: HistoryRange & {
    twoFieldName: "waterLevel,outInstantFlow";
  },
  signal?: AbortSignal
): Promise<Outcome<RawTwoSeriesData | null>> {
  return callApi<RawTwoSeriesData | null>(
    {
      opId: "monnitor.selectWellTwoByCodeAndTime",
      method: "get",
      path: "/monnitor/selectWellTwoByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectWorksTwoSeries(
  params: HistoryRange & {
    twoFieldName: "outWaterPress,outInstantFlow";
  },
  signal?: AbortSignal
): Promise<Outcome<RawTwoSeriesData | null>> {
  return callApi<RawTwoSeriesData | null>(
    {
      opId: "monnitor.selectWorksByCodeAndTime",
      method: "get",
      path: "/monnitor/selectWorksByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectWorksSeries(
  params: HistoryRange & {
    fieldName: string;
    paraIndex: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "monnitor.selectWorkSinglByCodeAndTime",
      method: "get",
      path: "/monnitor/selectWorkSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectPumpSeries(
  params: HistoryRange & {
    fieldName: "electricPower";
    paraIndex: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "monnitor.selectPumpSinglByCodeAndTime",
      method: "get",
      path: "/monnitor/selectPumpSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectAddChlorineSeries(
  params: HistoryRange & {
    fieldName: "dosage" | "chlorineTankLevel" | "outChlorine";
    paraIndex: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "monnitor.selectAddChlorineSinglByCodeAndTime",
      method: "get",
      path: "/monnitor/selectAddChlorineSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectPressureStationSeries(
  params: HistoryRange & {
    fieldName: "electricPower";
    paraIndex: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "monnitor.selectPressureStationSinglByCodeAndTime",
      method: "get",
      path: "/monnitor/selectPressureStationSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectCompStationSeries(
  params: HistoryRange & {
    fieldName:
      | "inWaterPress"
      | "outWaterPress"
      | "totalFlow"
      | "outInstantFlow";
    paraIndex: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "monnitor.selectCompStationSinglByCodeAndTime",
      method: "get",
      path: "/monnitor/selectCompStationSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectPressPointSeries(
  params: HistoryRange,
  signal?: AbortSignal
): Promise<Outcome<RawPressSeriesData | null>> {
  return callApi<RawPressSeriesData | null>(
    {
      opId: "monnitor.selectPressPointByCodeAndTime",
      method: "get",
      path: "/monnitor/selectPressPointByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectBigUserSeries(
  params: Omit<HistoryRange, "code"> & {
    bigUserID: string;
    fieldName: "flow";
  },
  signal?: AbortSignal
): Promise<Outcome<RawSeriesData | null>> {
  return callApi<RawSeriesData | null>(
    {
      opId: "bigUser.selectBigUserMonitorSinglByCodeAndTime",
      method: "get",
      path: "/bigUser/selectBigUserMonitorSinglByCodeAndTime.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectWellHistoryPage(
  params: HistoryRange & {
    pageNo: number;
    PageSize: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawPageResult<RawWaterCell> | null>> {
  return callApi<RawPageResult<RawWaterCell> | null>(
    {
      opId: "monnitor.selectWellByCodeAndTimePage",
      method: "get",
      path: "/monnitor/selectWellByCodeAndTimePage.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectWorksHistoryPage(
  params: HistoryRange & {
    pageNo: number;
    PageSize: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawPageResult<RawWaterWorks> | null>> {
  return callApi<RawPageResult<RawWaterWorks> | null>(
    {
      opId: "monnitor.selectWorksByCodeAndTimePage",
      method: "get",
      path: "/monnitor/selectWorksByCodeAndTimePage.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectPressPointHistoryPage(
  params: HistoryRange & {
    pageNo: number;
    PageSize: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawPageResult<RawPressPoint> | null>> {
  return callApi<RawPageResult<RawPressPoint> | null>(
    {
      opId: "monnitor.selectPressPointByCodeAndTimePage",
      method: "get",
      path: "/monnitor/selectPressPointByCodeAndTimePage.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
export function selectBigUserHistoryPage(
  params: Omit<HistoryRange, "code"> & {
    bigUserID: string;
    pageNo: number;
    PageSize: number;
  },
  signal?: AbortSignal
): Promise<Outcome<RawPageResult<RawBigUser> | null>> {
  return callApi<RawPageResult<RawBigUser> | null>(
    {
      opId: "bigUser.selectBigUserMonitorByCodeAndTimePage",
      method: "get",
      path: "/bigUser/selectBigUserMonitorByCodeAndTimePage.do",
      query: { ...params },
      signal
    },
    "object"
  );
}
