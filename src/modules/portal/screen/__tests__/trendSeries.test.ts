import { describe, expect, it } from "vitest";
import {
  downsample,
  emptyText,
  historyWindow,
  parseSeries,
  planTrendCalls,
  toTrendLines,
  trendSummary,
  type TrendPoint,
  type TrendSeries
} from "../trendSeries";
import type { HeroView } from "../types";
const ANCHOR = Date.parse("2016-10-09T15:18:14Z");
const DAY = 86400000;
function hero(type: HeroView["type"], code = "c24"): HeroView {
  return {
    code,
    name: "杨庄",
    type,
    lon: 116.2,
    lat: 39.92,
    value: 0.35,
    fieldLabel: "出水压力",
    unit: null,
    valueDate: "2016-10-09 15:18:14",
    valueMillis: ANCHOR,
    hasReading: true,
    fallback: false,
    threshold: null,
    thresholdKnown: true,
    stale: false,
    suspect: false
  };
}
describe("24 h 窗口", () => {
  it("锚在接口返回行的 max(valueDate)，不是浏览器当前时间", () => {
    const win = historyWindow(ANCHOR);
    expect(win).not.toBeNull();
    expect(win?.end).toBe(ANCHOR);
    expect(win?.start).toBe(ANCHOR - DAY);
    expect(win?.endTime).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(win?.startTime).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(win?.end).not.toBe(Date.now());
  });
  it("没有 anchor 就没有窗口（曲线走空态，不猜时间）", () => {
    expect(historyWindow(null)).toBeNull();
    expect(historyWindow(Number.NaN)).toBeNull();
  });
});
describe("端点分派", () => {
  it("水厂双序列、加压站两条单序列、监测点单序列", () => {
    expect(planTrendCalls(hero("水厂"))).toEqual([
      { kind: "works", label: "出水压力,瞬时流量" }
    ]);
    const comp = planTrendCalls(hero("加压站", "c23"));
    expect(comp).toHaveLength(2);
    expect(comp.every(call => call.kind === "comp")).toBe(true);
    expect(planTrendCalls(hero("监测点", "c221"))).toEqual([
      { kind: "press", label: "压力" }
    ]);
  });
});
describe("序列处理", () => {
  it("过滤 null / 非有限 / 结构不合法的点，并按时间升序", () => {
    const points = parseSeries([
      [ANCHOR, 0.35],
      [ANCHOR - 1000, null],
      [ANCHOR - 2000, Number.NaN],
      [ANCHOR - 3000, -0.2],
      "not-a-point",
      [ANCHOR - 4000]
    ]);
    expect(points).toEqual([
      [ANCHOR - 3000, -0.2],
      [ANCHOR, 0.35]
    ]);
    expect(parseSeries(null)).toEqual([]);
  });
  it("抽稀到 ≤322 点并保留首尾", () => {
    const many: TrendPoint[] = Array.from({ length: 1000 }, (_, i) => [
      ANCHOR - DAY + i,
      i / 10
    ]);
    const reduced = downsample(many, 322);
    expect(reduced.length).toBeLessThanOrEqual(322);
    expect(reduced[0]).toEqual(many[0]);
    expect(reduced[reduced.length - 1]).toEqual(many[many.length - 1]);
    expect(downsample(many.slice(0, 10), 322)).toHaveLength(10);
  });
  it("每条序列按自身极差归一，不同量纲不硬叠", () => {
    const series: TrendSeries[] = [
      {
        label: "压力",
        points: [
          [ANCHOR - DAY, 0.2],
          [ANCHOR, 0.4]
        ]
      },
      {
        label: "流量",
        points: [
          [ANCHOR - DAY, 200],
          [ANCHOR, 800]
        ]
      }
    ];
    const lines = toTrendLines(series, historyWindow(ANCHOR), 322, 92);
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.points).toHaveLength(2);
      expect(line.points[0][1]).toBeCloseTo(4 + (92 - 14), 5);
      expect(line.points[1][1]).toBeCloseTo(4, 5);
      expect(line.count).toBe(2);
    }
    expect(lines[0].color).not.toBe(lines[1].color);
  });
});
describe("空态与读屏摘要", () => {
  it("三种空态都写原因，不画假线", () => {
    expect(emptyText("no-anchor")).toContain("不画曲线");
    expect(emptyText("no-history", "c13")).toContain("c13");
    expect(emptyText("request-failed")).toContain("不画");
    expect(emptyText("guide")).toContain("常显标签");
  });
  it("aria-live 摘要含设备、序列数与点数，不写单位", () => {
    const summary = trendSummary(
      hero("水厂"),
      [
        {
          label: "出水压力",
          points: [
            [ANCHOR - DAY, 0.2],
            [ANCHOR, 0.4]
          ]
        },
        {
          label: "瞬时流量",
          points: [
            [ANCHOR - DAY, 200],
            [ANCHOR, 800]
          ]
        }
      ],
      historyWindow(ANCHOR)
    );
    expect(summary).toContain("c24");
    expect(summary).toContain("2 条序列");
    expect(summary).toContain("2 点 + 2 点");
    expect(summary).toContain("无单位");
    expect(trendSummary(null, [], null)).toContain("尚未选择设备");
  });
});
