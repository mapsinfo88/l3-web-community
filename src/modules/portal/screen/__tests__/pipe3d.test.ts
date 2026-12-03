import { describe, expect, it } from "vitest";
import type { RawFeature, RawPipeProperties } from "@/api/gis";
import {
  PIPE_EXAGGERATION_DEFAULT,
  PIPE_EXAGGERATION_TRUE,
  PIPE_MAX_LIFT_PER_FACTOR,
  buildPipe3dPaths
} from "../map/pipe3d";
function segment(
  overrides: Partial<RawPipeProperties> = {},
  coordinates: [number, number][] = [
    [116.19, 39.93],
    [116.2, 39.94]
  ]
): RawFeature<RawPipeProperties> {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates },
    properties: {
      OBJECTID: 1,
      MATERIAL: "铸铁",
      D_S: 300,
      ROAD: null,
      STATUS: "Open",
      S_POINT: "a",
      E_POINT: "b",
      LLENGTH: 100,
      S_DEEP: 0,
      E_DEEP: 0,
      S_H: 50,
      E_H: 60,
      ...overrides
    }
  } as RawFeature<RawPipeProperties>;
}
function collection(...features: RawFeature<RawPipeProperties>[]) {
  return { type: "FeatureCollection", features } as never;
}
describe("buildPipe3dPaths · E-1 Z 只来自 S_H/E_H", () => {
  it("以真值段中位高程为 0 基准，Z = clamp((h − base) × 倍数, 0, 上限)", () => {
    const result = buildPipe3dPaths(
      collection(segment({ S_H: 50, E_H: 60, S_DEEP: 0, E_DEEP: 0 }))
    );
    expect(result.paths).toHaveLength(1);
    expect(result.baseElevation).toBe(55);
    expect(result.maxLift).toBe(
      PIPE_MAX_LIFT_PER_FACTOR * PIPE_EXAGGERATION_DEFAULT
    );
    expect(result.paths[0].path[0][2]).toBe(0);
    expect(result.paths[0].path[1][2]).toBe(30);
    expect(result.paths[0].kind).toBe("value");
    expect(result.paths[0].dash).toBe(false);
  });
  it("埋深再大也不改变 Z（埋深不参与几何表达）", () => {
    const a = buildPipe3dPaths(collection(segment({ S_DEEP: 0, E_DEEP: 0 })));
    const b = buildPipe3dPaths(collection(segment({ S_DEEP: 5, E_DEEP: 6 })));
    expect(b.paths[0].path).toEqual(a.paths[0].path);
  });
  it("多点折线按里程插值端点高程，再统一减基准并夹到上限", () => {
    const result = buildPipe3dPaths(
      collection(
        segment({ S_H: 40, E_H: 80 }, [
          [116.19, 39.93],
          [116.195, 39.93],
          [116.2, 39.93]
        ])
      )
    );
    const zs = result.paths[0].path.map(p => p[2]);
    expect(zs).toHaveLength(3);
    expect(zs[0]).toBe(0);
    expect(zs[1]).toBe(0);
    expect(zs[2]).toBe(result.maxLift);
  });
});
describe("buildPipe3dPaths · E-2 垂直夸张可回退", () => {
  it("×1 等比同时缩小倍数与上限，不改分类与路径形状", () => {
    const six = buildPipe3dPaths(
      collection(segment()),
      PIPE_EXAGGERATION_DEFAULT
    );
    const one = buildPipe3dPaths(collection(segment()), PIPE_EXAGGERATION_TRUE);
    expect(one.exaggeration).toBe(1);
    expect(one.maxLift).toBe(10);
    expect(six.maxLift).toBe(60);
    expect(one.paths[0].path[1][2]).toBe(5);
    expect(six.paths[0].path[1][2]).toBe(30);
    expect(one.counts).toEqual(six.counts);
    expect(one.paths[0].path[0][0]).toBe(six.paths[0].path[0][0]);
  });
  it("非法倍数退回 ×6，不把 Z 算成 NaN", () => {
    const result = buildPipe3dPaths(collection(segment()), 0);
    expect(result.exaggeration).toBe(6);
    expect(result.maxLift).toBe(60);
    expect(Number.isFinite(result.paths[0].path[0][2])).toBe(true);
  });
});
describe("buildPipe3dPaths · E-3 缺失 / 脏值分画法", () => {
  it("端点为 null 或 0 判缺失：z=0 灰虚线", () => {
    for (const value of [null, 0, "", "abc", -3]) {
      const result = buildPipe3dPaths(
        collection(segment({ S_H: value as never }))
      );
      expect(result.paths[0].kind).toBe("missing");
      expect(result.paths[0].dash).toBe(true);
      expect(result.paths[0].path.every(p => p[2] === 0)).toBe(true);
    }
  });
  it("脏值夹到 200 后仍封顶在 60 m，绝不刺向天空", () => {
    const result = buildPipe3dPaths(
      collection(segment({ S_H: 300, E_H: 190 }))
    );
    expect(result.paths[0].kind).toBe("bad");
    expect(result.paths[0].dash).toBe(true);
    expect(result.paths[0].endpoints).toEqual([200, 190]);
    expect(result.paths[0].path[0][2]).toBe(result.maxLift);
    expect(result.paths[0].path[1][2]).toBe(result.maxLift);
    expect(
      Math.max(...result.paths[0].path.map(p => p[2]))
    ).toBeLessThanOrEqual(60);
  });
  it("三类计数守恒，几何无效单独计", () => {
    const badGeometry = segment();
    badGeometry.geometry = { type: "LineString", coordinates: [] } as never;
    const result = buildPipe3dPaths(
      collection(
        segment(),
        segment({ S_H: null }),
        segment({ E_H: 250 }),
        badGeometry
      )
    );
    expect(result.counts).toEqual({
      total: 4,
      value: 1,
      missing: 1,
      bad: 1,
      invalid: 1
    });
    expect(result.paths).toHaveLength(3);
  });
  it("真值高程范围与基准都只统计真值段，不被脏值拉高", () => {
    const result = buildPipe3dPaths(
      collection(segment({ S_H: 40, E_H: 80 }), segment({ S_H: 300, E_H: 20 }))
    );
    expect(result.elevation).toEqual({ min: 40, max: 80 });
    expect(result.baseElevation).toBe(60);
  });
});
describe("11-09 回归 · 绝对海拔不再被当成离地高度", () => {
  it("模拟真库分布：60–80 m 为主 + 7169 m 脏值，全部 Z 落在 0..60 m", () => {
    const segments = [
      ...Array.from({ length: 40 }, (_, i) =>
        segment({ S_H: 60 + i * 0.5, E_H: 60.5 + i * 0.5 })
      ),
      segment({ S_H: 7169, E_H: 7200 })
    ];
    const result = buildPipe3dPaths(collection(...segments));
    const allZ = result.paths.flatMap(p => p.path.map(point => point[2]));
    expect(result.maxLift).toBe(60);
    expect(result.baseElevation).toBeGreaterThan(60);
    expect(result.baseElevation).toBeLessThan(80);
    expect(Math.min(...allZ)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...allZ)).toBeLessThanOrEqual(60);
    expect(allZ.some(z => z > 0 && z < 60)).toBe(true);
  });
  it("空集合基准为 0、上限仍随倍数", () => {
    const result = buildPipe3dPaths(null);
    expect(result.paths).toEqual([]);
    expect(result.elevation).toBeNull();
    expect(result.counts.total).toBe(0);
    expect(result.baseElevation).toBe(0);
    expect(result.maxLift).toBe(60);
  });
});
describe("buildPipe3dPaths · 材质 / 管径", () => {
  it("材质决定颜色，管径档决定线宽", () => {
    const cast = buildPipe3dPaths(
      collection(segment({ MATERIAL: "铸铁", D_S: 300 }))
    );
    const pe = buildPipe3dPaths(
      collection(segment({ MATERIAL: "PE", D_S: 800 }))
    );
    expect(cast.paths[0].color).not.toEqual(pe.paths[0].color);
    expect(pe.paths[0].width).toBeGreaterThan(cast.paths[0].width);
  });
});
