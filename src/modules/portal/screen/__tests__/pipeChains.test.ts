import { describe, expect, it } from "vitest";
import type {
  RawFeature,
  RawFeatureCollection,
  RawPipeProperties
} from "@/api/gis";
import {
  buildPipeChains,
  materialKeyOf,
  pipeBandOf,
  pointToSegmentDistance,
  segmentCoords
} from "../map/pipeChains";
type Coord = [number, number];
function segment(
  objectId: number,
  start: Coord,
  end: Coord,
  options: {
    material?: string;
    diameter?: number;
    startPoint?: string | null;
    endPoint?: string | null;
  } = {}
): RawFeature<RawPipeProperties> {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates: [start, end] },
    properties: {
      OBJECTID: objectId,
      MATERIAL: options.material ?? "铸铁",
      D_S: options.diameter ?? 150,
      ROAD: null,
      STATUS: null,
      S_POINT: options.startPoint ?? null,
      E_POINT: options.endPoint ?? null,
      LLENGTH: 0,
      S_DEEP: 0,
      E_DEEP: 0,
      S_H: 0,
      E_H: 0
    }
  };
}
function collection(
  features: RawFeature<RawPipeProperties>[]
): RawFeatureCollection<RawPipeProperties> {
  return { type: "FeatureCollection", features };
}
function drawnSegmentCount(result: ReturnType<typeof buildPipeChains>): number {
  return result.collection.features.reduce((sum, feature) => {
    const chains = (
      feature.geometry as {
        coordinates: Coord[][];
      }
    ).coordinates;
    return (
      sum + chains.reduce((n, chain) => n + Math.max(0, chain.length - 1), 0)
    );
  }, 0);
}
describe("设色分组口径", () => {
  it("管径档与主图 PIPE_LINE_WIDTH 的 step 断点一致", () => {
    expect([99, 100, 199, 200, 399, 400, 599, 600].map(pipeBandOf)).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4
    ]);
    expect(pipeBandOf(null)).toBe(0);
  });
  it("材质归一：三类真值保留，其余走兜底", () => {
    expect(
      materialKeyOf({ MATERIAL: "铸铁" } as unknown as RawPipeProperties)
    ).toBe("铸铁");
    expect(
      materialKeyOf({ MATERIAL: "PE" } as unknown as RawPipeProperties)
    ).toBe("PE");
    expect(
      materialKeyOf({ MATERIAL: "镀锌" } as unknown as RawPipeProperties)
    ).toBe("空/其它");
    expect(
      materialKeyOf({ MATERIAL: null } as unknown as RawPipeProperties)
    ).toBe("空/其它");
  });
});
describe("几何读取与命中", () => {
  it("LineString 取首尾两点，非法几何返回 null", () => {
    expect(segmentCoords(segment(1, [1, 2], [3, 4]))).toEqual([
      [1, 2],
      [3, 4]
    ]);
    const broken = segment(1, [1, 2], [3, 4]);
    broken.geometry = { type: "LineString", coordinates: [[1, 2]] };
    expect(segmentCoords(broken)).toBeNull();
  });
  it("点到线段距离：垂足、端点、退化线段", () => {
    expect(
      pointToSegmentDistance({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })
    ).toBeCloseTo(3, 5);
    expect(
      pointToSegmentDistance({ x: -2, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 })
    ).toBeCloseTo(2, 5);
    expect(
      pointToSegmentDistance({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })
    ).toBeCloseTo(5, 5);
  });
});
describe("合批", () => {
  it("首尾端点相接的三段串成一条连续链", () => {
    const result = buildPipeChains(
      collection([
        segment(1, [0, 0], [1, 0], { startPoint: "A", endPoint: "B" }),
        segment(2, [1, 0], [2, 0], { startPoint: "B", endPoint: "C" }),
        segment(3, [2, 0], [3, 0], { startPoint: "C", endPoint: "D" })
      ])
    );
    expect(result.groupCount).toBe(1);
    expect(result.chainCount).toBe(1);
    expect(result.joinedSegments).toBe(3);
    expect(result.looseSegments).toBe(0);
    const chains = (
      result.collection.features[0].geometry as {
        coordinates: Coord[][];
      }
    ).coordinates;
    expect(chains[0]).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0]
    ]);
  });
  it("反向相接也能串；端点号为空时退回坐标相接", () => {
    const result = buildPipeChains(
      collection([
        segment(1, [1, 0], [2, 0], { startPoint: "B", endPoint: "C" }),
        segment(2, [0, 0], [1, 0], { startPoint: "A", endPoint: "B" }),
        segment(3, [2, 0], [3, 0]),
        segment(4, [3, 0], [4, 0])
      ])
    );
    expect(result.segmentCount).toBe(4);
    expect(result.looseSegments).toBe(0);
    expect(drawnSegmentCount(result)).toBe(4);
  });
  it("分叉与孤段单独成两点线，仍不丢段", () => {
    const result = buildPipeChains(
      collection([
        segment(1, [0, 0], [1, 0], { startPoint: "A", endPoint: "B" }),
        segment(2, [1, 0], [2, 0], { startPoint: "B", endPoint: "C" }),
        segment(3, [1, 0], [1, 1], { startPoint: "B", endPoint: "D" }),
        segment(4, [9, 9], [9, 10], { startPoint: "X", endPoint: "Y" })
      ])
    );
    expect(result.segmentCount).toBe(4);
    expect(drawnSegmentCount(result)).toBe(4);
    expect(result.looseSegments).toBeGreaterThanOrEqual(1);
  });
  it("按材质 × 管径档分组，每组 properties 仍可供设色表达式求值", () => {
    const result = buildPipeChains(
      collection([
        segment(1, [0, 0], [1, 0], { material: "铸铁", diameter: 150 }),
        segment(2, [1, 0], [2, 0], { material: "铸铁", diameter: 150 }),
        segment(3, [3, 0], [4, 0], { material: "PE", diameter: 300 }),
        segment(4, [5, 0], [6, 0], { material: "钢", diameter: 800 })
      ])
    );
    expect(result.groupCount).toBe(3);
    expect(result.segmentCount).toBe(4);
    expect(drawnSegmentCount(result)).toBe(4);
    const byMaterial = new Map(
      result.collection.features.map(feature => [
        feature.properties.MATERIAL,
        feature.properties
      ])
    );
    expect(byMaterial.get("铸铁")?.segCount).toBe(2);
    expect(byMaterial.get("铸铁")?.D_S).toBe(150);
    expect(byMaterial.get("PE")?.D_S).toBe(300);
    expect(byMaterial.get("钢")?.D_S).toBe(800);
  });
  it("空集合输出空 FeatureCollection，不炸", () => {
    const result = buildPipeChains(collection([]));
    expect(result.collection.features).toEqual([]);
    expect(result.groupCount).toBe(0);
    expect(result.segmentCount).toBe(0);
  });
});
