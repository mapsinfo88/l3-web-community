import type { RawYunYing } from "@/api/monitor";
export const YUNYING_REFRESH_MS = 125000;
export type YunyingKey = keyof RawYunYing;
export interface YunyingColumn {
  key: YunyingKey;
  label: string;
}
export interface YunyingGroup {
  label: string;
  columns: [YunyingColumn, YunyingColumn];
}
export const YUNYING_SINGLES: YunyingColumn[] = [
  { key: "daytotalflow", label: "日供水总量" },
  { key: "dmaPJCXL", label: "DMA 平均产销率" },
  { key: "dmaPJLSL", label: "DMA 平均漏损率" }
];
export const YUNYING_PAIRS: YunyingGroup[] = [
  {
    label: "出水压力",
    columns: [
      { key: "yzOutWaterPress", label: "杨庄" },
      { key: "wltOutWaterPress", label: "五里坨" }
    ]
  },
  {
    label: "管网末端压力",
    columns: [
      { key: "minPress", label: "杨庄" },
      { key: "wltMinPress", label: "五里坨" }
    ]
  },
  {
    label: "出厂浊度",
    columns: [
      { key: "yzOutTurbidity", label: "杨庄" },
      { key: "wltOutTurbidity", label: "五里坨" }
    ]
  },
  {
    label: "出水余氯",
    columns: [
      { key: "yzOutChlorine", label: "杨庄" },
      { key: "wltOutChlorine", label: "五里坨" }
    ]
  },
  {
    label: "出水硬度",
    columns: [
      { key: "yzOutCSYD", label: "杨庄" },
      { key: "wltOutCSYD", label: "五里坨" }
    ]
  }
];
export const YUNYING_STRUCTURAL_NULL_KEYS: YunyingKey[] = [
  "dmaPJCXL",
  "dmaPJLSL",
  "wltMinPress"
];
export const YUNYING_NO_SENSOR_KEYS: YunyingKey[] = [
  "wltOutWaterPress",
  "wltOutTurbidity",
  "wltOutChlorine",
  "wltOutCSYD",
  "yzOutChlorine"
];
export const YUNYING_NO_SENSOR_REASON: Partial<Record<YunyingKey, string>> = {
  wltOutWaterPress: "c13 无出厂压力测点",
  wltOutTurbidity: "c13 无出厂浊度测点",
  wltOutChlorine: "c13 无出厂余氯测点",
  wltOutCSYD: "c13 无出厂硬度测点",
  yzOutChlorine: "c24 无出厂余氯测点"
};
function fullLabelOf(key: YunyingKey): string {
  const single = YUNYING_SINGLES.find(column => column.key === key);
  if (single) return single.label;
  for (const group of YUNYING_PAIRS) {
    const column = group.columns.find(item => item.key === key);
    if (column) return `${group.label}·${column.label}`;
  }
  return key;
}
export function yunyingColumns(): YunyingColumn[] {
  return [...YUNYING_SINGLES, ...YUNYING_PAIRS.flatMap(group => group.columns)];
}
export function formatYunyingValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(2);
}
export interface YunyingCell {
  key: YunyingKey;
  label: string;
  text: string;
}
export interface YunyingPairView {
  label: string;
  cells: YunyingCell[];
}
export interface YunyingView {
  singles: YunyingCell[];
  pairs: YunyingPairView[];
}
export function buildYunyingView(
  row: Partial<Record<YunyingKey, number | null>> | null | undefined
): YunyingView {
  const pick = (column: YunyingColumn): YunyingCell => ({
    key: column.key,
    label: column.label,
    text: formatYunyingValue(row?.[column.key])
  });
  return {
    singles: YUNYING_SINGLES.map(pick),
    pairs: YUNYING_PAIRS.map(group => ({
      label: group.label,
      cells: group.columns.map(pick)
    }))
  };
}
export function yunyingNotes(
  row: Partial<Record<YunyingKey, number | null>> | null | undefined
): string[] {
  if (!row) return [];
  const structuralKeys = new Set<YunyingKey>(YUNYING_STRUCTURAL_NULL_KEYS);
  const noSensorKeys = new Set<YunyingKey>(YUNYING_NO_SENSOR_KEYS);
  const isBlank = (key: YunyingKey) =>
    row[key] === null || row[key] === undefined;
  const notes: string[] = [];
  if (YUNYING_STRUCTURAL_NULL_KEYS.length > 0) {
    notes.push(
      `存储过程只回 10 列，${YUNYING_STRUCTURAL_NULL_KEYS.map(fullLabelOf).join("、")}` +
        " 不在结果集里，恒为—；不补 0、不估算。"
    );
  }
  const noSensor = YUNYING_NO_SENSOR_KEYS.filter(isBlank).map(fullLabelOf);
  if (noSensor.length > 0) {
    notes.push(
      `设备无此测点：${noSensor.join("、")}。` +
        "杨庄 c24 有 13 个测点但缺出厂余氯；五里坨 c13 在台账里只有清水池液位。" +
        "这几格永远不会有值，等刷新也没用。"
    );
  }
  const missing = yunyingColumns()
    .filter(column => !structuralKeys.has(column.key))
    .filter(column => !noSensorKeys.has(column.key))
    .filter(column => isBlank(column.key))
    .map(column => fullLabelOf(column.key));
  if (missing.length > 0) {
    notes.push(
      `本刻无值：${missing.join("、")}。值在结果集里但当前为空，不代表 0。`
    );
  }
  return notes;
}
