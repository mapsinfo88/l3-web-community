import { describe, expect, it } from "vitest";
import {
  buildYunyingView,
  formatYunyingValue,
  YUNYING_NO_SENSOR_KEYS,
  YUNYING_PAIRS,
  YUNYING_REFRESH_MS,
  YUNYING_SINGLES,
  YUNYING_STRUCTURAL_NULL_KEYS,
  yunyingColumns,
  yunyingNotes,
  type YunyingKey
} from "../yunyingMetrics";
const CONTRACT_KEYS: YunyingKey[] = [
  "daytotalflow",
  "dmaPJCXL",
  "dmaPJLSL",
  "yzOutWaterPress",
  "wltOutWaterPress",
  "minPress",
  "wltMinPress",
  "yzOutTurbidity",
  "wltOutTurbidity",
  "yzOutChlorine",
  "wltOutChlorine",
  "yzOutCSYD",
  "wltOutCSYD"
];
const REAL_ROW = {
  daytotalflow: 44875.0,
  dmaPJCXL: null,
  dmaPJLSL: null,
  yzOutWaterPress: 0.35,
  wltOutWaterPress: null,
  minPress: -0.2,
  wltMinPress: null,
  yzOutTurbidity: 0.16,
  wltOutTurbidity: null,
  yzOutChlorine: null,
  wltOutChlorine: null,
  yzOutCSYD: 412.69,
  wltOutCSYD: null
};
describe("运营指标带版式：逐格对齐老 maps2.jsp", () => {
  it("3 个单列 + 5 组双列，13 键每个恰好出现一次", () => {
    expect(YUNYING_SINGLES.map(column => column.key)).toEqual([
      "daytotalflow",
      "dmaPJCXL",
      "dmaPJLSL"
    ]);
    expect(YUNYING_PAIRS.map(group => group.label)).toEqual([
      "出水压力",
      "管网末端压力",
      "出厂浊度",
      "出水余氯",
      "出水硬度"
    ]);
    const keys = yunyingColumns().map(column => column.key);
    expect(keys).toHaveLength(13);
    expect(new Set(keys).size).toBe(13);
    expect(keys.sort()).toEqual([...CONTRACT_KEYS].sort());
  });
  it("每组固定杨庄在左、五里坨在右", () => {
    for (const group of YUNYING_PAIRS) {
      expect(group.columns.map(column => column.label)).toEqual([
        "杨庄",
        "五里坨"
      ]);
    }
  });
  it("刷新周期钉死 125s（老 busTimer.js 的 125000ms）", () => {
    expect(YUNYING_REFRESH_MS).toBe(125000);
  });
  it("结构性缺失就是实测的三键，不多不少", () => {
    expect([...YUNYING_STRUCTURAL_NULL_KEYS].sort()).toEqual([
      "dmaPJCXL",
      "dmaPJLSL",
      "wltMinPress"
    ]);
  });
});
describe("formatYunyingValue：空值不补 0，数值两位小数", () => {
  it("null / undefined / NaN / Infinity 一律 —", () => {
    expect(formatYunyingValue(null)).toBe("—");
    expect(formatYunyingValue(undefined)).toBe("—");
    expect(formatYunyingValue(Number.NaN)).toBe("—");
    expect(formatYunyingValue(Number.POSITIVE_INFINITY)).toBe("—");
  });
  it("数值保留两位，含 0 与负数", () => {
    expect(formatYunyingValue(44875)).toBe("44875.00");
    expect(formatYunyingValue(0.35)).toBe("0.35");
    expect(formatYunyingValue(0)).toBe("0.00");
    expect(formatYunyingValue(-0.2)).toBe("-0.20");
    expect(formatYunyingValue(412.69)).toBe("412.69");
  });
});
describe("buildYunyingView：真库一行摊成表格", () => {
  it("实测行逐格对得上，空列画 —", () => {
    const view = buildYunyingView(REAL_ROW);
    expect(view.singles.map(cell => cell.text)).toEqual(["44875.00", "—", "—"]);
    expect(view.pairs).toHaveLength(5);
    expect(view.pairs[0].cells.map(cell => cell.text)).toEqual(["0.35", "—"]);
    expect(view.pairs[1].cells.map(cell => cell.text)).toEqual(["-0.20", "—"]);
    expect(view.pairs[4].cells.map(cell => cell.text)).toEqual(["412.69", "—"]);
  });
  it("row 为空时整张表都是 —，不抛异常", () => {
    for (const row of [null, undefined]) {
      const view = buildYunyingView(row);
      expect(view.singles.every(cell => cell.text === "—")).toBe(true);
      expect(
        view.pairs.every(group => group.cells.every(cell => cell.text === "—"))
      ).toBe(true);
    }
  });
});
describe("yunyingNotes：结构与本刻分开说", () => {
  it("结构性缺失单独一条，且只提三键", () => {
    const notes = yunyingNotes(REAL_ROW);
    const structural = notes.find(note => note.includes("存储过程只回 10 列"));
    expect(structural).toBeTruthy();
    expect(structural).toContain("DMA 平均产销率");
    expect(structural).toContain("DMA 平均漏损率");
    expect(structural).toContain("管网末端压力·五里坨");
  });
  it("设备无测点的列单独一条，不与结构性缺失混在一起", () => {
    const notes = yunyingNotes(REAL_ROW);
    const noSensor = notes.find(note => note.includes("设备无此测点"));
    expect(noSensor).toBeTruthy();
    expect(noSensor).toContain("出水余氯·杨庄");
    expect(noSensor).toContain("出水压力·五里坨");
    expect(noSensor).toContain("出厂浊度·五里坨");
    expect(noSensor).toContain("出水余氯·五里坨");
    expect(noSensor).toContain("出水硬度·五里坨");
    expect(noSensor).not.toContain("DMA 平均产销率");
    expect(noSensor).not.toContain("管网末端压力·五里坨");
  });
  it("无测点的五键不多不少", () => {
    expect([...YUNYING_NO_SENSOR_KEYS].sort()).toEqual(
      [
        "wltOutWaterPress",
        "wltOutTurbidity",
        "wltOutChlorine",
        "wltOutCSYD",
        "yzOutChlorine"
      ].sort()
    );
    const structural = new Set<string>(YUNYING_STRUCTURAL_NULL_KEYS);
    for (const key of YUNYING_NO_SENSOR_KEYS)
      expect(structural.has(key)).toBe(false);
  });
  it("真有列但为空时才出现「本刻无值」，无测点不混进来", () => {
    expect(
      yunyingNotes(REAL_ROW).find(note => note.includes("本刻无值"))
    ).toBeUndefined();
    const notes = yunyingNotes({ ...REAL_ROW, minPress: null });
    const missing = notes.find(note => note.includes("本刻无值"));
    expect(missing).toContain("管网末端压力·杨庄");
    expect(missing).not.toContain("出水余氯·杨庄");
    expect(missing).not.toContain("DMA 平均产销率");
  });
  it("其余列齐全时只剩结构性那条，不编造缺数", () => {
    const full = {
      ...REAL_ROW,
      wltOutWaterPress: 0.3,
      wltOutTurbidity: 0.2,
      yzOutChlorine: 0.4,
      wltOutChlorine: 0.41,
      wltOutCSYD: 380
    };
    const notes = yunyingNotes(full);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("存储过程只回 10 列");
  });
  it("没有行时不编造缺口", () => {
    expect(yunyingNotes(null)).toEqual([]);
    expect(yunyingNotes(undefined)).toEqual([]);
  });
});
