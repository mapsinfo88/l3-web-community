import { describe, expect, it } from "vitest";
import {
  ANALYSIS_ITEMS,
  INITIAL_STATE,
  MEASURE_ITEMS,
  currentAnalysisItem,
  currentMeasureItem,
  enterAnalysis,
  enterMeasure,
  exitMode,
  modeLabel,
  selectionLive,
  setCursor
} from "../modes";
describe("清单与交付状态", () => {
  it("量测四项齐全且全部真实实现", () => {
    expect(MEASURE_ITEMS.map(item => item.kind)).toEqual([
      "distance",
      "area",
      "clearance",
      "depth"
    ]);
    expect(MEASURE_ITEMS.every(item => item.delivered)).toBe(true);
    expect(MEASURE_ITEMS.every(item => item.hint.length > 8)).toBe(true);
  });
  it("分析十项已交付（S3 三项 + B1 覆土/缓冲 + B3 两种批量 + B7 区域综合 + B8 火灾 + B9 范围拆迁），每项都写清第一步怎么点", () => {
    expect(ANALYSIS_ITEMS.map(item => item.kind)).toEqual([
      "connectivity",
      "burst",
      "valve",
      "cover",
      "buffer",
      "verticalBatch",
      "clearanceBatch",
      "region",
      "fire",
      "demolition"
    ]);
    expect(ANALYSIS_ITEMS.every(item => item.delivered)).toBe(true);
    expect(ANALYSIS_ITEMS.every(item => item.hint.length > 8)).toBe(true);
  });
});
describe("光标态（平移 / 选择）", () => {
  it("默认停在平移：进页面先浏览，点图不改选中", () => {
    expect(INITIAL_STATE.mode).toBe("pan");
    expect(INITIAL_STATE.cursor).toBe("pan");
    expect(selectionLive(INITIAL_STATE)).toBe(false);
  });
  it("切到选择只改光标口径，不动选中要素", () => {
    const next = setCursor(INITIAL_STATE, "select");
    expect(next).toEqual({
      mode: "select",
      cursor: "select",
      measure: null,
      analysis: null
    });
    expect(setCursor(next, "select")).toBe(next);
  });
  it("只有选择态点图才改选中——这就是「专心挪视野」的用处", () => {
    expect(selectionLive(setCursor(INITIAL_STATE, "pan"))).toBe(false);
    expect(selectionLive(setCursor(INITIAL_STATE, "select"))).toBe(true);
    expect(modeLabel(setCursor(INITIAL_STATE, "pan"))).toBe("平移");
    expect(modeLabel(setCursor(INITIAL_STATE, "select"))).toBe("选择");
  });
  it("切光标态会把量测/分析槽位清掉（光标态与临时模式互斥）", () => {
    const measuring = enterMeasure(
      { mode: "select", cursor: "select", measure: null, analysis: null },
      "depth"
    );
    expect(setCursor(measuring, "pan")).toEqual({
      mode: "pan",
      cursor: "pan",
      measure: null,
      analysis: null
    });
  });
});
describe("进入与退出", () => {
  it("进量测：记上量测项，把分析槽清空，光标态原样保留", () => {
    const next = enterMeasure(
      { mode: "analysis", cursor: "pan", measure: null, analysis: "burst" },
      "distance"
    );
    expect(next).toEqual({
      mode: "measure",
      cursor: "pan",
      measure: "distance",
      analysis: null
    });
  });
  it("进分析：记上分析项，把量测槽清空，光标态原样保留", () => {
    const next = enterAnalysis(
      {
        mode: "measure",
        cursor: "select",
        measure: "distance",
        analysis: null
      },
      "burst"
    );
    expect(next).toEqual({
      mode: "analysis",
      cursor: "select",
      measure: null,
      analysis: "burst"
    });
  });
  it("退出模式只改模式，不清空选中要素", () => {
    const measuring = enterMeasure(INITIAL_STATE, "clearance");
    expect(exitMode(measuring)).toEqual(INITIAL_STATE);
    expect(exitMode(INITIAL_STATE)).toBe(INITIAL_STATE);
  });
  it("退出回到进入前停的那一态：从选择进的回选择，从平移进的回平移", () => {
    const selecting = setCursor(INITIAL_STATE, "select");
    expect(exitMode(enterMeasure(selecting, "area"))).toEqual(selecting);
    expect(exitMode(enterMeasure(INITIAL_STATE, "area"))).toEqual(
      INITIAL_STATE
    );
  });
});
describe("模式独占", () => {
  it("只有选择模式允许点击改写选中", () => {
    expect(selectionLive(INITIAL_STATE)).toBe(false);
    expect(selectionLive(setCursor(INITIAL_STATE, "select"))).toBe(true);
    expect(selectionLive(enterMeasure(INITIAL_STATE, "depth"))).toBe(false);
    expect(
      selectionLive({
        mode: "analysis",
        cursor: "select",
        measure: null,
        analysis: "burst"
      })
    ).toBe(false);
  });
  it("模式名只有一处出处：顶栏与抽屉拿到的是同一句话", () => {
    expect(modeLabel(INITIAL_STATE)).toBe("平移");
    expect(modeLabel(setCursor(INITIAL_STATE, "select"))).toBe("选择");
    expect(modeLabel(enterMeasure(INITIAL_STATE, "area"))).toBe("量测 · 面积");
    expect(
      modeLabel({
        mode: "analysis",
        cursor: "select",
        measure: null,
        analysis: "valve"
      })
    ).toBe("分析 · 关阀建议");
  });
  it("当前量测项取不到就是 null（模式与槽位不会自相矛盾）", () => {
    expect(currentMeasureItem(INITIAL_STATE)).toBeNull();
    expect(
      currentMeasureItem(enterMeasure(INITIAL_STATE, "depth"))?.label
    ).toBe("埋深");
  });
  it("当前分析项同样取不到就是 null，取得时标题与模式名同源", () => {
    expect(currentAnalysisItem(INITIAL_STATE)).toBeNull();
    expect(
      currentAnalysisItem(enterMeasure(INITIAL_STATE, "depth"))
    ).toBeNull();
    expect(
      currentAnalysisItem(enterAnalysis(INITIAL_STATE, "valve"))?.label
    ).toBe("关阀建议");
  });
});
