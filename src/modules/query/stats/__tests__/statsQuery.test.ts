import { describe, expect, it } from "vitest";
import type { RawStatsResult } from "@/api/gis";
import {
  DIMENSION_LABELS,
  barWidth,
  bucketDetail,
  bucketValue,
  bucketsOf,
  defaultFiltersFor,
  districtShapes,
  emptyNote,
  isComprehensive,
  isRegionMode,
  lengthText,
  pointInRings,
  shareText,
  totalsCards
} from "../statsQuery";
const square = (x: number, y: number, size = 0.01): number[][][] => [
  [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y]
  ]
];
const statsResult = (over: Partial<RawStatsResult> = {}): RawStatsResult => ({
  scope: "all",
  scopeBBox: null,
  scopeNote: "全网口径",
  totals: {
    lineCount: 10,
    pointCount: 20,
    valveCount: 3,
    totalLength: 1234.5,
    avgLength: 123.45,
    materialCount: 2,
    addressCount: 5
  },
  byMaterial: [
    { key: "PE", lineCount: 6, length: 800, share: 0.648 },
    { key: "铸铁", lineCount: 4, length: 434.5, share: 0.352 }
  ],
  byDiameter: [{ key: "200", lineCount: 10, length: 1234.5, share: 1 }],
  byStatus: [{ key: "Open", lineCount: 10, length: 1234.5, share: 1 }],
  byAddress: [{ key: "学院路", lineCount: 3, length: 300, share: 0.243 }],
  byAddressOmitted: 12,
  byPointType: [{ key: "阀门", count: 3, share: 0.15 }],
  byPointFeature: [{ key: "节点", count: 20, share: 1 }],
  facets: {
    materials: ["PE", "铸铁"],
    statuses: ["Open"],
    pointTypes: ["阀门"],
    features: ["节点"],
    onoffs: ["开启", "关闭", "故障"],
    diameters: [200],
    lineCount: 10,
    pointCount: 20
  },
  ...over
});
describe("统计模式 → 默认口径", () => {
  it("区域模式默认按行政区（真库有 4 个区界），其余默认全网", () => {
    expect(defaultFiltersFor("regionLength").scope).toBe("view");
    expect(defaultFiltersFor("regionComprehensive").scope).toBe("view");
    expect(defaultFiltersFor("length").scope).toBe("all");
    expect(defaultFiltersFor("comprehensive").scope).toBe("all");
  });
  it("区域/综合的判定各自独立，别混成一个布尔", () => {
    expect(isRegionMode("regionLength")).toBe(true);
    expect(isRegionMode("length")).toBe(false);
    expect(isComprehensive("comprehensive")).toBe(true);
    expect(isComprehensive("regionComprehensive")).toBe(true);
    expect(isComprehensive("regionLength")).toBe(false);
  });
});
describe("区界图层的解析", () => {
  const collection = (
    features: Array<{
      properties?: unknown;
      geometry?: unknown;
    }>
  ) => ({ features });
  it("Polygon 直接用；没有 NAME 的要素跳过（选不中也不该出现在下拉里）", () => {
    const list = districtShapes(
      collection([
        {
          properties: { NAME: "石景山区" },
          geometry: { type: "Polygon", coordinates: square(116.1, 39.9) }
        },
        {
          properties: {},
          geometry: { type: "Polygon", coordinates: square(116.2, 39.9) }
        }
      ])
    );
    expect(list.map(item => item.name)).toEqual(["石景山区"]);
  });
  it("MultiPolygon 取面积最大的主体并记下部件数（飞地不能悄悄丢）", () => {
    const list = districtShapes(
      collection([
        {
          properties: { NAME: "门头沟区" },
          geometry: {
            type: "MultiPolygon",
            coordinates: [square(116.1, 39.9, 0.001), square(116.3, 39.9, 0.05)]
          }
        }
      ])
    );
    expect(list).toHaveLength(1);
    expect(list[0].parts).toBe(2);
    expect(list[0].bbox.maxX - list[0].bbox.minX).toBeGreaterThan(0.04);
  });
  it("空集合与 null 都返回空数组，不抛错", () => {
    expect(districtShapes(null)).toEqual([]);
    expect(districtShapes({ features: [] })).toEqual([]);
  });
});
describe("点在面内（设备统计的区域判定，与后端同一套外环减洞）", () => {
  const outer = square(0, 0, 10);
  it("环内为真、环外为假", () => {
    expect(pointInRings(outer, 5, 5)).toBe(true);
    expect(pointInRings(outer, 20, 5)).toBe(false);
  });
  it("洞里的点不算在区域内", () => {
    const hole = [
      [2, 2],
      [3, 2],
      [3, 3],
      [2, 3],
      [2, 2]
    ];
    expect(pointInRings([...outer, hole], 2.5, 2.5)).toBe(false);
    expect(pointInRings([...outer, hole], 5, 5)).toBe(true);
  });
  it("没有环时返回 true（不做区域限制）", () => {
    expect(pointInRings([], 999, 999)).toBe(true);
  });
});
describe("统计结果的展示换算", () => {
  it("主维度取对应分组，未知维度退回材质", () => {
    const data = statsResult();
    expect(bucketsOf(data, "diameter")).toBe(data.byDiameter);
    expect(bucketsOf(data, "address")).toBe(data.byAddress);
    expect(bucketsOf(data, "status")).toBe(data.byStatus);
    expect(bucketsOf(data, "material")).toBe(data.byMaterial);
    expect(bucketsOf(null, "material")).toEqual([]);
  });
  it("四个维度都有中文名（下拉里不能出现英文字段名）", () => {
    expect(Object.values(DIMENSION_LABELS)).toEqual([
      "材质",
      "管径",
      "地址",
      "状态"
    ]);
  });
  it("份额小于 0.1% 显示 <0.1%，不写成 0.0%（后者看起来像没数据）", () => {
    expect(shareText(0.0001)).toBe("<0.1%");
    expect(shareText(0.1234)).toBe("12.3%");
    expect(shareText(0)).toBe("—");
    expect(shareText(undefined)).toBe("—");
  });
  it("长度 ≥1 km 用 km，短段用整数米", () => {
    expect(lengthText(1234.5)).toBe("1.2 km");
    expect(lengthText(999.6)).toBe("1000 m");
    expect(lengthText(0)).toBe("0");
  });
  it("条形宽度按本组最大值归一，且最小 2%（否则小桶看不见）", () => {
    expect(barWidth(100, 100)).toBe(100);
    expect(barWidth(1, 1000)).toBe(2);
    expect(barWidth(0, 0)).toBe(0);
  });
  it("桶的主指标优先取长度，其次数量", () => {
    expect(bucketValue({ key: "PE", length: 800, share: 0.6 })).toBe(800);
    expect(bucketValue({ key: "阀门", count: 3, share: 0.1 })).toBe(3);
    expect(bucketValue({ key: "x", lineCount: 4, share: 0.1 })).toBe(4);
  });
  it("桶的读数把段数/点数/长度/份额拼成一句", () => {
    expect(
      bucketDetail({ key: "PE", lineCount: 6, length: 800, share: 0.648 })
    ).toBe("6 段 · 800 m · 64.8%");
    expect(bucketDetail({ key: "阀门", count: 3, share: 0.15 })).toBe(
      "3 个 · 15.0%"
    );
  });
  it("总量卡四张：总长 / 管段 / 管点 / 地址，地址卡写明 ROAD 列为空", () => {
    const cards = totalsCards(statsResult().totals);
    expect(cards.map(card => card.label)).toEqual([
      "管段总长",
      "管段",
      "管点",
      "地址"
    ]);
    expect(cards[3].hint).toContain("ROAD");
    expect(totalsCards(null)).toEqual([]);
  });
  it("空态说明区分「库里没有」与「这个范围没有」", () => {
    const empty = {
      lineCount: 0,
      pointCount: 0,
      valveCount: 0,
      totalLength: 0,
      avgLength: 0,
      materialCount: 0,
      addressCount: 0
    };
    expect(emptyNote(statsResult({ totals: empty, scope: "all" }))).toContain(
      "库里没有"
    );
    expect(
      emptyNote(statsResult({ totals: empty, scope: "polygon" }))
    ).toContain("范围内没有");
    expect(emptyNote(statsResult())).toBe("");
    expect(emptyNote(null)).toBe("");
  });
});
