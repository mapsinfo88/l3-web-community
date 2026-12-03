import { describe, expect, it } from "vitest";
import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import { EMPTY_STATS, statsInExtent } from "../extentStats";
const BOX = { minX: 116.18, minY: 39.89, maxX: 116.2, maxY: 39.91 };
function pipe(
  coordinates: number[][],
  overrides: Partial<RawPipeProperties> = {}
): RawFeature<RawPipeProperties> {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates },
    properties: {
      OBJECTID: 1,
      D_S: 300,
      ...overrides
    } as RawPipeProperties
  };
}
function point(
  coordinates: number[],
  overrides: Partial<RawPointProperties> = {}
): RawFeature<RawPointProperties> {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates },
    properties: {
      OBJECTID: 7,
      SCODE: "阀门",
      ...overrides
    } as RawPointProperties
  };
}
describe("视野统计", () => {
  it("数视野内相交的管段与管点，阀门单独计", () => {
    const stats = statsInExtent(
      [
        pipe([
          [116.185, 39.895],
          [116.19, 39.9]
        ])
      ],
      [point([116.19, 39.9]), point([116.19, 39.9], { SCODE: "水表" })],
      BOX
    );
    expect(stats.pipeCount).toBe(1);
    expect(stats.pointCount).toBe(2);
    expect(stats.valveCount).toBe(1);
    expect(stats.loaded).toBe(true);
  });
  it("横穿视野、两端都在视野外的管段也算数（按包围盒相交，不按顶点）", () => {
    const stats = statsInExtent(
      [
        pipe([
          [116.17, 39.885],
          [116.21, 39.915]
        ])
      ],
      [],
      BOX
    );
    expect(stats.pipeCount).toBe(1);
  });
  it("完全在视野外的管段不计", () => {
    const stats = statsInExtent(
      [
        pipe([
          [117.0, 40.0],
          [117.01, 40.01]
        ])
      ],
      [],
      BOX
    );
    expect(stats.pipeCount).toBe(0);
  });
  it("管径按 DS_BANDS 分档，取不出的归到『管径未知』而不是丢掉", () => {
    const stats = statsInExtent(
      [
        pipe(
          [
            [116.185, 39.895],
            [116.19, 39.9]
          ],
          { D_S: 100 }
        ),
        pipe(
          [
            [116.185, 39.895],
            [116.19, 39.9]
          ],
          { D_S: 700 }
        ),
        pipe(
          [
            [116.185, 39.895],
            [116.19, 39.9]
          ],
          { D_S: null }
        )
      ],
      [],
      BOX
    );
    const bands = Object.fromEntries(
      stats.byDiameter.map(band => [band.label, band.count])
    );
    expect(bands["DN100–199"]).toBe(1);
    expect(bands["DN≥600"]).toBe(1);
    expect(bands["管径未知"]).toBe(1);
    expect(stats.byDiameter.reduce((sum, band) => sum + band.count, 0)).toBe(
      stats.pipeCount
    );
  });
  it("什么都没装载时 loaded 为 false，界面出『装载中』而不是 0", () => {
    const stats = statsInExtent([], [], BOX);
    expect(stats.loaded).toBe(false);
    expect(stats.pipeCount).toBe(0);
    expect(EMPTY_STATS.loaded).toBe(false);
  });
});
