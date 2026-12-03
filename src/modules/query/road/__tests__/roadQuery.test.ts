import { describe, expect, it } from "vitest";
import type { RawRoadQueryResult } from "@/api/gis";
import {
  boundsOfFeatures,
  bufferText,
  DEFAULT_BUFFER_KM,
  extentLabel,
  extentOf,
  extentText,
  filterFeatures,
  filterRows,
  highlightFeatures,
  MAX_BUFFER_KM,
  normalizeBufferKm,
  normalizeRoadKeyword,
  roadKindCounts,
  roadRowKindLabel,
  roadTableRows,
  type RoadFeature
} from "../roadQuery";
const line = (objectid: number, road: string) => ({
  type: "Feature" as const,
  geometry: {
    type: "LineString",
    coordinates: [
      [116.178, 39.931],
      [116.179, 39.932]
    ]
  },
  properties: {
    OBJECTID: objectid,
    MATERIAL: "PE",
    D_S: "DN200",
    ROAD: road,
    STATUS: "Open",
    S_POINT: "P1",
    E_POINT: "P2",
    LLENGTH: "120.5",
    S_DEEP: 1.2,
    E_DEEP: 1.2,
    S_H: 55.3,
    E_H: 55.1
  }
});
const point = (objectid: number, road: string) => ({
  type: "Feature" as const,
  geometry: { type: "Point", coordinates: [116.18, 39.94] },
  properties: {
    OBJECTID: objectid,
    SCODE: "阀门",
    FEATURE: "阀门井",
    PNO: "FM-0001",
    MATERIAL: "铸铁",
    SPEC: "DN150",
    DEEP: 2,
    ROAD: road,
    ONOFF: null,
    STAURS: "正常",
    EXP_NO: "P2"
  }
});
function fixture(
  lines: ReturnType<typeof line>[] = [],
  points: ReturnType<typeof point>[] = []
): RawRoadQueryResult {
  return {
    road: "学院",
    extent: { minX: 116.1779, minY: 39.9309, maxX: 116.1801, maxY: 39.9331 },
    extentSource: "address",
    extentCached: false,
    lines: { type: "FeatureCollection", features: lines } as never,
    points: { type: "FeatureCollection", features: points } as never,
    roadGroups: [
      {
        road: "学院路",
        lineCount: lines.length,
        pointCount: points.length,
        length: 120.5
      }
    ],
    summary: {
      lineCount: lines.length,
      pointCount: points.length,
      valveCount: points.length,
      totalLength: 120.5,
      roadCount: 1
    }
  };
}
describe("道路名关键词归一", () => {
  it("空白与超长都挡在发请求之前", () => {
    expect(normalizeRoadKeyword("").ok).toBe(false);
    expect(normalizeRoadKeyword("   ").ok).toBe(false);
    expect(normalizeRoadKeyword("路".repeat(101)).ok).toBe(false);
    expect(normalizeRoadKeyword("  学院路  ").value).toBe("学院路");
  });
});
describe("结果表行", () => {
  it("管段在前、节点在后，row-key 带 kind 前缀避免 OBJECTID 重号", () => {
    const rows = roadTableRows(
      fixture([line(1, "学院路")], [point(1, "学院路")])
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].key).toBe("line-1");
    expect(rows[1].key).toBe("point-1");
    expect(rows[0].kind).toBe("line");
    expect(rows[0].diameter).toBe("DN200");
    expect(rows[0].length).toBe(120.5);
    expect(rows[0].detail).toBe("P1 → P2");
    expect(rows[1].length).toBeNull();
    expect(rows[1].diameter).toBe("DN150");
  });
  it("ONOFF 为空时退回 STAURS，空值统一显示 —", () => {
    const rows = roadTableRows(fixture([], [point(2, "")]));
    expect(rows[0].status).toBe("正常");
    expect(rows[0].road).toBe("—");
  });
  it("null 结果与残缺 features 都不炸", () => {
    expect(roadTableRows(null)).toEqual([]);
    const broken = fixture();
    (
      broken.lines as unknown as {
        features: unknown;
      }
    ).features = null;
    (
      broken.points as unknown as {
        features: unknown;
      }
    ).features = null;
    expect(roadTableRows(broken)).toEqual([]);
  });
});
describe("高亮要素与包围盒", () => {
  it("两份 FC 合并成一个 highlight 数组", () => {
    const result = fixture([line(1, "学院路")], [point(2, "学院路")]);
    expect(highlightFeatures(result)).toHaveLength(2);
    expect(highlightFeatures(result)[0].geometry.type).toBe("LineString");
    expect(highlightFeatures(null)).toEqual([]);
  });
  it("混合 LineString + Point 算出并集包围盒", () => {
    const result = fixture([line(1, "学院路")], [point(2, "学院路")]);
    expect(boundsOfFeatures(highlightFeatures(result))).toEqual({
      minX: 116.178,
      minY: 39.931,
      maxX: 116.18,
      maxY: 39.94
    });
  });
  it("单点退化成零面积盒（调用方自行加 padding）", () => {
    const features = [point(1, "学院路")] as unknown as RoadFeature[];
    expect(boundsOfFeatures(features)).toEqual({
      minX: 116.18,
      minY: 39.94,
      maxX: 116.18,
      maxY: 39.94
    });
  });
  it("坏坐标与空集合不产生包围盒", () => {
    expect(boundsOfFeatures([])).toBeNull();
    const bad = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [NaN, 39.9] },
      properties: {}
    } as unknown as RoadFeature;
    expect(boundsOfFeatures([bad])).toBeNull();
  });
});
describe("道路空间范围（0.1.0-roadextent）", () => {
  it("范围原样透传；缺字段或非有限数一律当没有", () => {
    expect(extentOf(fixture())).toEqual({
      minX: 116.1779,
      minY: 39.9309,
      maxX: 116.1801,
      maxY: 39.9331
    });
    expect(extentOf(null)).toBeNull();
    expect(extentOf({ ...fixture(), extent: null })).toBeNull();
    expect(
      extentOf({
        ...fixture(),
        extent: { minX: Number.NaN, minY: 39.9, maxX: 116.2, maxY: 39.94 }
      })
    ).toBeNull();
  });
  it("来源文案必须点明「ROAD 列为空」，否则用户会以为是路名匹配出来的", () => {
    expect(extentLabel(fixture())).toContain("地址属性");
    expect(extentLabel({ ...fixture(), extentSource: "road-layer" })).toContain(
      "中心线"
    );
    expect(extentLabel({ ...fixture(), extentSource: "none" })).toBe(
      "未解析出范围"
    );
    expect(extentLabel(null)).toBe("");
  });
  it("坐标串固定 6 位小数：同一范围只有一种显示", () => {
    expect(extentText(fixture())).toBe(
      "116.177900, 39.930900 → 116.180100, 39.933100"
    );
    expect(extentText({ ...fixture(), extent: null })).toBe("");
  });
});
describe("走廊缓冲（0.1.0-roadbuffer）", () => {
  it("空值按默认、0 合法、超限与负数被挡下", () => {
    expect(normalizeBufferKm("")).toEqual({
      ok: true,
      value: DEFAULT_BUFFER_KM,
      error: ""
    });
    expect(normalizeBufferKm(undefined)).toEqual({
      ok: true,
      value: DEFAULT_BUFFER_KM,
      error: ""
    });
    expect(normalizeBufferKm(0)).toEqual({ ok: true, value: 0, error: "" });
    expect(normalizeBufferKm("0.5").value).toBe(0.5);
    expect(normalizeBufferKm(-0.1).ok).toBe(false);
    expect(normalizeBufferKm(MAX_BUFFER_KM + 0.1).ok).toBe(false);
    expect(normalizeBufferKm("abc").ok).toBe(false);
    expect(normalizeBufferKm(Number.NaN).ok).toBe(false);
  });
  it("文案把 km 换算成米，0 单独说清楚", () => {
    expect(bufferText(0.025)).toBe("0.025 km（25 m）");
    expect(bufferText(0.1)).toBe("0.1 km（100 m）");
    expect(bufferText(1)).toBe("1 km");
    expect(bufferText(0)).toBe("0（仅中心线）");
    expect(bufferText(undefined)).toContain("0.025 km");
  });
});
describe("结果过滤：管段 / 节点 / 阀门", () => {
  const pointOf = (objectid: number, scode: string | null) => {
    const base = point(objectid, "学院路");
    return {
      ...base,
      properties: { ...base.properties, SCODE: scode }
    };
  };
  it("阀门从 SCODE 精确取，前后空格不影响，其它管点不是阀门", () => {
    const rows = roadTableRows(
      fixture(
        [line(1, "学院路"), line(2, "学院路")],
        [
          pointOf(11, "阀门"),
          pointOf(12, " 阀门 "),
          pointOf(13, "消防栓"),
          pointOf(14, null)
        ]
      )
    );
    expect(rows.filter(row => row.isValve).map(row => row.objectid)).toEqual([
      "11",
      "12"
    ]);
    expect(rows[0].pointType).toBe("");
    expect(rows[0].isValve).toBe(false);
  });
  it("四档计数：阀门是节点的子集，不能与节点相加", () => {
    const counts = roadKindCounts(
      roadTableRows(
        fixture(
          [line(1, "学院路")],
          [pointOf(11, "阀门"), pointOf(12, "消防栓"), pointOf(13, "水表")]
        )
      )
    );
    expect(counts).toEqual({ all: 4, line: 1, point: 3, valve: 1 });
  });
  it("filterRows 各档互不越界，all 返回副本不共享引用", () => {
    const rows = roadTableRows(
      fixture([line(1, "学院路")], [pointOf(11, "阀门"), pointOf(12, "消防栓")])
    );
    expect(filterRows(rows, "line").map(row => row.key)).toEqual(["line-1"]);
    expect(filterRows(rows, "point").map(row => row.key)).toEqual([
      "point-11",
      "point-12"
    ]);
    expect(filterRows(rows, "valve").map(row => row.key)).toEqual(["point-11"]);
    expect(filterRows(rows, "all")).toHaveLength(3);
    expect(filterRows(rows, "all")).not.toBe(rows);
  });
  it("类型标签把阀门单列，不会在节点里被淹掉", () => {
    const rows = roadTableRows(
      fixture([line(1, "学院路")], [pointOf(11, "阀门"), pointOf(12, "水表")])
    );
    expect(rows.map(roadRowKindLabel)).toEqual(["管段", "阀门", "节点"]);
  });
  it("地图要素按同档过滤：地图与表格不能各说各话", () => {
    const features = highlightFeatures(
      fixture([line(1, "学院路")], [pointOf(11, "阀门"), pointOf(12, "消防栓")])
    );
    expect(features).toHaveLength(3);
    expect(filterFeatures(features, "all")).toHaveLength(3);
    expect(filterFeatures(features, "line")).toHaveLength(1);
    expect(filterFeatures(features, "point")).toHaveLength(2);
    const valves = filterFeatures(features, "valve");
    expect(valves).toHaveLength(1);
    expect(
      (
        valves[0].properties as {
          OBJECTID: number;
        }
      ).OBJECTID
    ).toBe(11);
    expect(filterFeatures(features, "all")).not.toBe(features);
  });
});
