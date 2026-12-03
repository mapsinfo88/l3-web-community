export interface CurveField {
  field: string;
  secondLabel?: string;
  label: string;
  unit: string;
  digits: number;
  paraIndex?: number;
  mode?: "single" | "two" | "press";
}
export function hasCurveField(fields: CurveField[], field: string) {
  return fields.some(item => item.field === field);
}
export const WORKS_CURVE_FIELDS: CurveField[] = [
  {
    field: "outWaterPress,outInstantFlow",
    secondLabel: "瞬时流量",
    label: "出水压力",
    unit: "MPa / m³/h",
    digits: 3,
    mode: "two"
  },
  {
    field: "inTotalFlow",
    label: "进水累计流量",
    unit: "m³/h",
    digits: 1,
    paraIndex: 1
  },
  {
    field: "inInstantFlow",
    label: "进水瞬时流量",
    unit: "m³/h",
    digits: 1,
    paraIndex: 2
  },
  {
    field: "inTurbidity",
    label: "进水浊度",
    unit: "NTU",
    digits: 2,
    paraIndex: 3
  },
  {
    field: "poolLevel1",
    label: "1号清水池水位",
    unit: "m",
    digits: 2,
    paraIndex: 4
  },
  {
    field: "poolLevel2",
    label: "2号清水池水位",
    unit: "m",
    digits: 2,
    paraIndex: 5
  },
  {
    field: "poolLevel3",
    label: "3号清水池水位",
    unit: "m",
    digits: 2,
    paraIndex: 6
  },
  {
    field: "outTotalFlow",
    label: "总出水流量",
    unit: "m³/h",
    digits: 1,
    paraIndex: 7
  },
  {
    field: "outInstantFlow",
    label: "出水瞬时流量（南）",
    unit: "m³/h",
    digits: 1,
    paraIndex: 8
  },
  {
    field: "outInstantFlow2",
    label: "出水瞬时流量（北）",
    unit: "m³/h",
    digits: 1,
    paraIndex: 9
  },
  {
    field: "outWaterPress",
    label: "出水压力",
    unit: "MPa",
    digits: 3,
    paraIndex: 10
  },
  {
    field: "outTurbidity",
    label: "出水浊度",
    unit: "NTU",
    digits: 2,
    paraIndex: 11
  },
  {
    field: "outChlorine",
    label: "出水余氯",
    unit: "mg/L",
    digits: 2,
    paraIndex: 12
  },
  {
    field: "outCSYD",
    label: "硬度",
    unit: "",
    digits: 1,
    paraIndex: 13
  }
];
export const WELL_CURVE_FIELDS: CurveField[] = [
  {
    field: "waterLevel,outInstantFlow",
    secondLabel: "瞬时流量",
    label: "水位",
    unit: "m / m³/h",
    digits: 2,
    mode: "two"
  },
  { field: "waterLevel", label: "水位", unit: "m", digits: 2 },
  { field: "outInstantFlow", label: "瞬时流量", unit: "m³/h", digits: 1 },
  { field: "outPress", label: "压力", unit: "MPa", digits: 3 },
  { field: "electricPower", label: "耗电量", unit: "W", digits: 1 }
];
export const PRESS_POINT_CURVE_FIELDS: CurveField[] = [
  { field: "press", label: "压力", unit: "MPa", digits: 3, mode: "press" }
];
export const BIG_USER_CURVE_FIELDS: CurveField[] = [
  { field: "flow", label: "流量", unit: "m³/h", digits: 2 }
];
export const PUMP_CURVE_FIELDS: CurveField[] = [
  {
    field: "electricPower",
    label: "耗电量",
    unit: "W",
    digits: 1,
    paraIndex: 3
  }
];
export const CHLORINE_CURVE_FIELDS: CurveField[] = [
  {
    field: "chlorineTankLevel",
    label: "液位",
    unit: "m",
    digits: 2,
    paraIndex: 3
  },
  { field: "dosage", label: "加药量", unit: "L/h", digits: 2, paraIndex: 4 },
  {
    field: "outChlorine",
    label: "出水余氯",
    unit: "mg/L",
    digits: 2,
    paraIndex: 5
  }
];
export const STATION_CURVE_FIELDS: CurveField[] = [
  {
    field: "inWaterPress",
    label: "进水压力",
    unit: "MPa",
    digits: 3,
    paraIndex: 1
  },
  {
    field: "outWaterPress",
    label: "出水压力",
    unit: "MPa",
    digits: 3,
    paraIndex: 2
  },
  {
    field: "outInstantFlow",
    label: "出水瞬时流量",
    unit: "m³/h",
    digits: 1,
    paraIndex: 3
  },
  {
    field: "totalFlow",
    label: "出水累计流量",
    unit: "m³/h",
    digits: 1,
    paraIndex: 4
  }
];
