import type { ExpressionSpecification } from "maplibre-gl";
export const DS_BANDS = [
  { label: "DN<100", lt: 100 },
  { label: "DN100–199", lt: 200 },
  { label: "DN200–399", lt: 400 },
  { label: "DN400–599", lt: 600 },
  { label: "DN≥600", lt: Infinity }
] as const;
export const MATERIAL_CLASSES = [
  { key: "铸铁", color: "#4d7fff" },
  { key: "PE", color: "#2fbf8f" },
  { key: "钢", color: "#f2a33c" },
  { key: "其它", color: "#8b93a7" }
] as const;
export const STATUS_IS_SINGLE_VALUED = true;
export const SCODE_CLASSES = [
  { key: "节点", color: "#7f8aa3", radius: 2 },
  { key: "水表", color: "#43b6d6", radius: 3 },
  { key: "阀门", color: "#e8555a", radius: 4 },
  { key: "消防栓", color: "#ff7bb0", radius: 4 },
  { key: "排气阀", color: "#c58cff", radius: 3 },
  { key: "测压点", color: "#7dd36b", radius: 3 },
  { key: "用户", color: "#d6c14a", radius: 3 },
  { key: "其它管点", color: "#8b93a7", radius: 2 }
] as const;
export const HIDDEN_POINT_TYPES = ["节点", "其它管点"] as const;
export function pointVisibleFilter(): ExpressionSpecification {
  return [
    "all",
    ...HIDDEN_POINT_TYPES.map(
      type =>
        [
          "!=",
          ["coalesce", ["get", "SCODE"], ""],
          type
        ] as ExpressionSpecification
    )
  ];
}
export const DEVICE_CLASSES = [
  { key: "水源井", color: "#5ec8ff", radius: 6 },
  { key: "监测点", color: "#b07bff", radius: 5 }
] as const;
export const DEVICE_FALLBACK = { color: "#8b93a7", radius: 4 } as const;
export const VALVE_STATE_CLASSES = [
  { key: "开启", color: "#2fbf8f" },
  { key: "关闭", color: "#e8555a" },
  { key: "故障", color: "#f2a33c" }
] as const;
export const VALVE_STATE_UNKNOWN = { key: "", color: "#9aa3b8" } as const;
const numericField = (field: string): ExpressionSpecification => [
  "to-number",
  ["get", field],
  0
];
const textField = (field: string): ExpressionSpecification => [
  "coalesce",
  ["get", field],
  ""
];
export const VALVE_STATE_COLOR: ExpressionSpecification = [
  "match",
  textField("ONOFF"),
  "开启",
  VALVE_STATE_CLASSES[0].color,
  "关闭",
  VALVE_STATE_CLASSES[1].color,
  "故障",
  VALVE_STATE_CLASSES[2].color,
  VALVE_STATE_UNKNOWN.color
];
export const PIPE_LINE_WIDTH: ExpressionSpecification = [
  "step",
  numericField("D_S"),
  0.8,
  100,
  1.4,
  200,
  2.2,
  400,
  3.2,
  600,
  4.5
];
export const PIPE_LINE_COLOR: ExpressionSpecification = [
  "match",
  textField("MATERIAL"),
  "铸铁",
  MATERIAL_CLASSES[0].color,
  "PE",
  MATERIAL_CLASSES[1].color,
  "钢",
  MATERIAL_CLASSES[2].color,
  MATERIAL_CLASSES[3].color
];
export const DEVICE_COLOR: ExpressionSpecification = [
  "match",
  textField("deviceType"),
  "水源井",
  DEVICE_CLASSES[0].color,
  "监测点",
  DEVICE_CLASSES[1].color,
  DEVICE_FALLBACK.color
];
export const DEVICE_RADIUS: ExpressionSpecification = [
  "match",
  textField("deviceType"),
  "水源井",
  DEVICE_CLASSES[0].radius,
  "监测点",
  DEVICE_CLASSES[1].radius,
  DEVICE_FALLBACK.radius
];
export const LEGEND = {
  pipeMaterial: MATERIAL_CLASSES.map(item => ({
    label: item.key,
    color: item.color
  })),
  pipeDiameter: DS_BANDS.map((band, index) => ({
    label: band.label,
    width: [0.8, 1.4, 2.2, 3.2, 4.5][index]
  })),
  pointType: SCODE_CLASSES.filter(
    item => !(HIDDEN_POINT_TYPES as readonly string[]).includes(item.key)
  ).map(item => ({
    label: item.key,
    color: item.color
  })),
  deviceType: DEVICE_CLASSES.map(item => ({
    label: item.key,
    color: item.color
  })),
  valveState: [
    ...VALVE_STATE_CLASSES.map(item => ({
      label: item.key,
      color: item.color
    })),
    { label: "状态未知", color: VALVE_STATE_UNKNOWN.color }
  ]
} as const;
