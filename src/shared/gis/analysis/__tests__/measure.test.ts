import { describe, expect, it } from "vitest";
import {
  CLEARANCE_LIMITS,
  clearanceBetween,
  clipLineToRing,
  depthReadings,
  distanceMeters,
  isUsableRing,
  nearestBetweenLines,
  pointInRing,
  pointToPolylineMeters,
  polygonAreaM2,
  polylineIntersectsRing,
  polylineLengthMeters,
  valueAlong,
  type ClearanceSubject,
  type ClippedPiece
} from "../measure";
const LAT = 39.9;
const ONE_THOUSANDTH_LAT_M = 111.32;
describe("平面距离与长度", () => {
  it("同一个点之间距离是 0，且对称", () => {
    const a: [number, number] = [116.2, LAT];
    const b: [number, number] = [116.21, LAT];
    expect(distanceMeters(a, a)).toBe(0);
    expect(distanceMeters(a, b)).toBeCloseTo(distanceMeters(b, a), 6);
  });
  it("沿同一纬线走 0.01° 经 ≈ 854 m（39.9°N 上要乘 cos 纬度，不是 1113 m）", () => {
    const d = distanceMeters([116.2, LAT], [116.21, LAT]);
    expect(d).toBeGreaterThan(830);
    expect(d).toBeLessThan(880);
  });
  it("折线长度是各段之和，少于两个点不报错", () => {
    const line: [number, number][] = [
      [116.2, LAT],
      [116.2, LAT + 0.001],
      [116.2, LAT + 0.002]
    ];
    expect(polylineLengthMeters(line)).toBeCloseTo(
      ONE_THOUSANDTH_LAT_M * 2,
      -1
    );
    expect(polylineLengthMeters([[116.2, LAT]])).toBe(0);
    expect(polylineLengthMeters([])).toBe(0);
  });
});
describe("两线最近距离", () => {
  it("平行线取到恒定的垂直间隔", () => {
    const near = nearestBetweenLines(
      [
        [116.2, LAT],
        [116.201, LAT]
      ],
      [
        [116.2, LAT + 0.0001],
        [116.201, LAT + 0.0001]
      ]
    );
    expect(near).not.toBeNull();
    expect(near?.distanceM).toBeCloseTo(ONE_THOUSANDTH_LAT_M / 10, 0);
  });
  it("相交线取到约 0，且里程分数落在中间", () => {
    const near = nearestBetweenLines(
      [
        [116.2, LAT],
        [116.202, LAT + 0.002]
      ],
      [
        [116.2, LAT + 0.002],
        [116.202, LAT]
      ]
    );
    expect(near?.distanceM).toBeLessThan(0.5);
    expect(near?.first.fraction).toBeGreaterThan(0.3);
    expect(near?.first.fraction).toBeLessThan(0.7);
  });
  it("任一条只有一个点就没有线-线距离可言，返回 null 而不是 0", () => {
    expect(nearestBetweenLines([[116.2, LAT]], [[116.3, LAT]])).toBeNull();
    expect(
      nearestBetweenLines(
        [
          [116.2, LAT],
          [116.3, LAT]
        ],
        []
      )
    ).toBeNull();
  });
  it("退化段（两端重合）不除零，距离就是到那根针的距离", () => {
    const near = nearestBetweenLines(
      [
        [116.2, LAT],
        [116.2, LAT]
      ],
      [
        [116.2001, LAT],
        [116.2002, LAT]
      ]
    );
    const expected = distanceMeters([116.2, LAT], [116.2001, LAT]);
    expect(Math.abs((near?.distanceM ?? 0) - expected) / expected).toBeLessThan(
      0.001
    );
  });
});
function subject(
  id: string,
  line: [number, number][],
  elevations: [number | null, number | null],
  diameterMm: number | null,
  covers: [number | null, number | null]
): ClearanceSubject {
  return { id, line, elevations, diameterMm, covers };
}
const FLAT_EAST = (latOffset: number) =>
  [
    [116.2, LAT + latOffset],
    [116.202, LAT + latOffset]
  ] as [number, number][];
describe("两管净距判定", () => {
  it("阈值逐条对回老 config，不在前端改数", () => {
    expect(CLEARANCE_LIMITS).toMatchObject({
      horizontalM: 1,
      verticalM: 0.15,
      depthM: 0.7,
      searchWindowM: 10
    });
  });
  it("水平 0.5 m、高差 2 m、埋深差 1.8 m：只有水平净距一条违规", () => {
    const result = clearanceBetween(
      subject("1", FLAT_EAST(0), [50, 50], 300, [3, 3]),
      subject("2", FLAT_EAST(0.0000045), [52, 52], 300, [1.2, 1.2])
    );
    expect(result.verdict).toBe("computed");
    expect(result.horizontalM).toBeLessThan(CLEARANCE_LIMITS.horizontalM);
    expect(result.centerDeltaM).toBeCloseTo(2, 1);
    expect(result.verticalM).toBeCloseTo(1.7, 1);
    expect(result.depthDeltaM).toBeCloseTo(1.8, 1);
    expect(result.breaches).toHaveLength(1);
    expect(result.breaches[0]).toContain("水平净距");
  });
  it("同一高程、DN300 两管：垂直净距是负的（重叠），照实报不夹成 0", () => {
    const result = clearanceBetween(
      subject("1", FLAT_EAST(0), [50, 50], 300, [1.2, 1.2]),
      subject("2", FLAT_EAST(0.0000045), [50, 50], 300, [1.2, 1.2])
    );
    expect(result.verticalM).toBeCloseTo(-0.3, 2);
    expect(result.breaches.some(line => line.includes("垂直净距"))).toBe(true);
  });
  it("水平净距超出候选窗口就不算垂直净距：不凑数", () => {
    const result = clearanceBetween(
      subject("1", FLAT_EAST(0), [50, 50], 300, [1.2, 1.2]),
      subject("2", FLAT_EAST(0.001), [52, 52], 300, [1.2, 1.2])
    );
    expect(result.verdict).toBe("out-of-window");
    expect(result.horizontalM).toBeGreaterThan(CLEARANCE_LIMITS.searchWindowM);
    expect(result.verticalM).toBeNull();
    expect(result.breaches).toHaveLength(0);
  });
  it("两端高程缺采：算不出垂直净距，但水平净距照样给", () => {
    const result = clearanceBetween(
      subject("1", FLAT_EAST(0), [null, null], 300, [null, null]),
      subject("2", FLAT_EAST(0.0000045), [50, 50], 300, [1.2, 1.2])
    );
    expect(result.verdict).toBe("missing-elevation");
    expect(result.verticalM).toBeNull();
    expect(result.centerDeltaM).toBeNull();
    expect(result.horizontalM).not.toBeNull();
  });
  it("管径未知只能量到管中心，不假装推出管顶管底", () => {
    const result = clearanceBetween(
      subject("1", FLAT_EAST(0), [50, 50], null, [1.2, 1.2]),
      subject("2", FLAT_EAST(0.0000045), [52, 52], 300, [1.2, 1.2])
    );
    expect(result.verticalM).toBeNull();
    expect(result.centerDeltaM).toBeCloseTo(2, 1);
  });
  it("埋深全 0（未采集）时不给埋深差，也不报埋深违规", () => {
    const result = clearanceBetween(
      subject("1", FLAT_EAST(0), [50, 50], 300, [0, 0]),
      subject("2", FLAT_EAST(0.0000045), [50, 50], 300, [0, 0])
    );
    expect(result.depthDeltaM).toBeNull();
    expect(result.breaches.some(line => line.includes("埋深"))).toBe(false);
  });
});
describe("沿线插值", () => {
  it("两端值线性铺开：0 取首端、1 取末端、中间按比例", () => {
    expect(valueAlong([10, 20], 0)).toBe(10);
    expect(valueAlong([10, 20], 1)).toBe(20);
    expect(valueAlong([10, 20], 0.25)).toBeCloseTo(12.5, 6);
  });
  it("分数越界夹回两端，不 Extrapolate 出库里没有的高程", () => {
    expect(valueAlong([10, 20], -3)).toBe(10);
    expect(valueAlong([10, 20], 5)).toBe(20);
  });
  it("任一端缺采就推不出中间值，返回 null", () => {
    expect(valueAlong([null, 20], 0.5)).toBeNull();
    expect(valueAlong([10, null], 0.5)).toBeNull();
  });
});
describe("面积与埋深读数", () => {
  it("0.001° × 0.001° 的方块 ≈ 85.5 m × 111.3 m（局部平面近似）", () => {
    const ring: [number, number][] = [
      [116.2, LAT],
      [116.201, LAT],
      [116.201, LAT + 0.001],
      [116.2, LAT + 0.001]
    ];
    const area = polygonAreaM2(ring);
    const expected =
      distanceMeters([116.2, LAT], [116.201, LAT]) *
      distanceMeters([116.2, LAT], [116.2, LAT + 0.001]);
    expect(area).not.toBeNull();
    expect(Math.abs((area ?? 0) - expected) / expected).toBeLessThan(0.01);
  });
  it("闭合与不闭合的同一条环面积一致；少于三个点没有面积", () => {
    const open: [number, number][] = [
      [116.2, LAT],
      [116.201, LAT],
      [116.201, LAT + 0.001]
    ];
    expect(polygonAreaM2([...open, open[0]])).toBe(polygonAreaM2(open));
    expect(polygonAreaM2(open.slice(0, 2))).toBeNull();
  });
  it("埋深读数：中心埋深 = 管顶埋深 + 半径，小于 0.7 m 才点名", () => {
    const readings = depthReadings([1.2, 0.3], 300);
    expect(readings[0].label).toBe("起点");
    expect(readings[0].coverM).toBe(1.2);
    expect(readings[0].centerCoverM ?? 0).toBeCloseTo(1.35, 6);
    expect(readings[0].tooShallow).toBe(false);
    expect(readings[1]).toMatchObject({ coverM: 0.3, tooShallow: true });
  });
  it("缺采（0 或 null）不判成『埋深不足』，只算读不出来", () => {
    const readings = depthReadings([0, null], 300);
    expect(readings.map(row => row.tooShallow)).toEqual([false, false]);
    expect(readings[0].centerCoverM).toBeNull();
    expect(readings[1].coverM).toBeNull();
  });
  it("管径未知就不推中心埋深", () => {
    expect(depthReadings([1.2, 1.2], null)[0].centerCoverM).toBeNull();
  });
});
describe("点到折线距离（缓冲区成员判定底座）", () => {
  it("垂足落在段内时取垂直间隔，与两线最近距离同口径", () => {
    const line: [number, number][] = [
      [116.2, LAT],
      [116.201, LAT]
    ];
    const d = pointToPolylineMeters([116.2005, LAT + 0.0001], line);
    expect(d).not.toBeNull();
    expect(d ?? 0).toBeCloseTo(ONE_THOUSANDTH_LAT_M / 10, 0);
  });
  it("垂足落在段外时取到端点的距离，不是无限延长线的距离", () => {
    const line: [number, number][] = [
      [116.2, LAT],
      [116.201, LAT]
    ];
    const d = pointToPolylineMeters([116.202, LAT], line);
    expect(d ?? 0).toBeCloseTo(
      distanceMeters([116.201, LAT], [116.202, LAT]),
      0
    );
  });
  it("多段折线取各段最小值；不足两个点返回 null", () => {
    const line: [number, number][] = [
      [116.2, LAT],
      [116.201, LAT],
      [116.201, LAT + 0.001]
    ];
    const d = pointToPolylineMeters([116.201 + 0.0001, LAT + 0.0005], line);
    expect(d ?? 0).toBeLessThan(15);
    expect(pointToPolylineMeters([116.2, LAT], [[116.2, LAT]])).toBeNull();
    expect(pointToPolylineMeters([116.2, LAT], [])).toBeNull();
  });
});
describe("环包含与相交（覆土拉框成员判定底座）", () => {
  const ring: [number, number][] = [
    [116.2, LAT],
    [116.201, LAT],
    [116.201, LAT + 0.001],
    [116.2, LAT + 0.001],
    [116.2, LAT]
  ];
  it("环内为真、环外为假", () => {
    expect(pointInRing([116.2005, LAT + 0.0005], ring)).toBe(true);
    expect(pointInRing([116.202, LAT + 0.0005], ring)).toBe(false);
    expect(pointInRing([116.2005, LAT - 0.001], ring)).toBe(false);
  });
  it("完全在环内的折线算相交", () => {
    expect(
      polylineIntersectsRing(
        [
          [116.2002, LAT + 0.0002],
          [116.2008, LAT + 0.0008]
        ],
        ring
      )
    ).toBe(true);
  });
  it("两端都在环外、中段穿框而过的长管段不能漏", () => {
    expect(
      polylineIntersectsRing(
        [
          [116.199, LAT + 0.0005],
          [116.202, LAT + 0.0005]
        ],
        ring
      )
    ).toBe(true);
  });
  it("完全在环外不相交；擦边（距离 0）算相交", () => {
    expect(
      polylineIntersectsRing(
        [
          [116.202, LAT],
          [116.203, LAT + 0.001]
        ],
        ring
      )
    ).toBe(false);
    expect(
      polylineIntersectsRing(
        [
          [116.201, LAT - 0.001],
          [116.201, LAT + 0.002]
        ],
        ring
      )
    ).toBe(true);
  });
  it("空折线 / 退化环不报错，返回 false", () => {
    expect(polylineIntersectsRing([], ring)).toBe(false);
    expect(
      polylineIntersectsRing([[116.2005, LAT + 0.0005]], ring.slice(0, 2))
    ).toBe(false);
  });
});
describe("折线裁到环内", () => {
  const box: [number, number][] = [
    [116.2, LAT],
    [116.204, LAT],
    [116.204, LAT + 0.004],
    [116.2, LAT + 0.004],
    [116.2, LAT]
  ];
  const triangle: [number, number][] = [
    [116.2, LAT],
    [116.204, LAT],
    [116.2, LAT + 0.004],
    [116.2, LAT]
  ];
  const snap = (list: readonly [number, number][]): [number, number][] =>
    list.map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]);
  const quantized = (piece: ClippedPiece): [number, number][] =>
    snap(piece.points);
  it("完全在环内 = 原线原样一段，坐标不带浮点尾差", () => {
    const line: [number, number][] = [
      [116.201, LAT + 0.001],
      [116.202, LAT + 0.002],
      [116.203, LAT + 0.001]
    ];
    const pieces = clipLineToRing(line, box);
    expect(pieces).toHaveLength(1);
    expect(pieces[0].points).toStrictEqual(line);
    expect(pieces[0].lengthM).toBe(polylineLengthMeters(line));
  });
  it("完全在环外返回空；退化环与单点折线也返回空，不抛", () => {
    expect(
      clipLineToRing(
        [
          [116.206, LAT],
          [116.207, LAT + 0.004]
        ],
        box
      )
    ).toEqual([]);
    expect(
      clipLineToRing(
        [
          [116.201, LAT + 0.001],
          [116.202, LAT + 0.002]
        ],
        box.slice(0, 2)
      )
    ).toEqual([]);
    expect(clipLineToRing([[116.202, LAT + 0.002]], box)).toEqual([]);
    expect(clipLineToRing([], box)).toEqual([]);
  });
  it("横穿一条：环内部分正好是两个交点之间，长度 ≈ 环宽 341.7 m", () => {
    const pieces = clipLineToRing(
      [
        [116.199, LAT + 0.002],
        [116.205, LAT + 0.002]
      ],
      box
    );
    expect(pieces).toHaveLength(1);
    expect(quantized(pieces[0])).toStrictEqual(
      snap([
        [116.2, LAT + 0.002],
        [116.204, LAT + 0.002]
      ])
    );
    expect(pieces[0].lengthM).toBeGreaterThan(335);
    expect(pieces[0].lengthM).toBeLessThan(348);
  });
  it("进出两次给两段，按沿线顺序，跨顶点的连续子段合并成一段", () => {
    const pieces = clipLineToRing(
      [
        [116.199, LAT + 0.002],
        [116.202, LAT + 0.002],
        [116.202, LAT + 0.006],
        [116.206, LAT + 0.006],
        [116.202, LAT + 0.001],
        [116.199, LAT + 0.001]
      ],
      box
    );
    expect(pieces).toHaveLength(2);
    expect(quantized(pieces[0])).toStrictEqual(
      snap([
        [116.2, LAT + 0.002],
        [116.202, LAT + 0.002],
        [116.202, LAT + 0.004]
      ])
    );
    expect(pieces[0].lengthM).toBeGreaterThan(385);
    expect(pieces[0].lengthM).toBeLessThan(402);
    expect(quantized(pieces[1])).toStrictEqual(
      snap([
        [116.204, LAT + 0.0035],
        [116.202, LAT + 0.001],
        [116.2, LAT + 0.001]
      ])
    );
    for (const piece of pieces) {
      expect(piece.lengthM).toBeCloseTo(polylineLengthMeters(piece.points), 6);
    }
  });
  it("末端正好落在环顶点上：算环内，且那个顶点坐标原样保留", () => {
    const pieces = clipLineToRing(
      [
        [116.199, LAT + 0.001],
        [116.204, LAT + 0.004]
      ],
      box
    );
    expect(pieces).toHaveLength(1);
    expect(quantized(pieces[0])[0]).toStrictEqual(
      snap([[116.2, LAT + 0.0016]])[0]
    );
    expect(pieces[0].points[1]).toStrictEqual([116.204, LAT + 0.004]);
  });
  it("与环边共线擦边：由子区间中点定内外，本实现算环内（行为钉住，不是严格语义）", () => {
    const pieces = clipLineToRing(
      [
        [116.199, LAT],
        [116.202, LAT]
      ],
      box
    );
    expect(pieces).toHaveLength(1);
    expect(quantized(pieces[0])).toStrictEqual(
      snap([
        [116.2, LAT],
        [116.202, LAT]
      ])
    );
  });
  it("修掉外接矩形：斜边外、矩形内的管子裁三角形得 0 米，裁矩形才有长度", () => {
    const line: [number, number][] = [
      [116.203, LAT + 0.002],
      [116.203, LAT + 0.004]
    ];
    expect(polylineIntersectsRing(line, triangle)).toBe(false);
    expect(clipLineToRing(line, triangle)).toEqual([]);
    const asBox = clipLineToRing(line, box);
    expect(asBox).toHaveLength(1);
    expect(asBox[0].lengthM).toBeGreaterThan(220);
  });
  it("一端在斜边内、一端压到斜边外：只留斜边以内那一截，裁矩形才是全长", () => {
    const line: [number, number][] = [
      [116.201, LAT + 0.001],
      [116.203, LAT + 0.003]
    ];
    const tri = clipLineToRing(line, triangle);
    expect(tri).toHaveLength(1);
    expect(tri[0].lengthM).toBeGreaterThan(100);
    expect(tri[0].lengthM).toBeLessThan(polylineLengthMeters(line));
    expect(clipLineToRing(line, box)[0].lengthM).toBeCloseTo(
      polylineLengthMeters(line),
      6
    );
    const inside: [number, number][] = [
      [116.2005, LAT + 0.001],
      [116.201, LAT + 0.0015]
    ];
    const full = clipLineToRing(inside, triangle);
    expect(full).toHaveLength(1);
    expect(full[0].lengthM).toBeCloseTo(polylineLengthMeters(inside), 6);
  });
  it("闭合与不闭合的同一个环结果一致", () => {
    const line: [number, number][] = [
      [116.199, LAT + 0.002],
      [116.205, LAT + 0.002]
    ];
    expect(clipLineToRing(line, box)).toStrictEqual(
      clipLineToRing(line, box.slice(0, 4))
    );
  });
});
describe("环可用性判定", () => {
  it("折叠共点与闭合重复点后仍满三个不同顶点才算面", () => {
    expect(
      isUsableRing([
        [116.2, LAT],
        [116.201, LAT],
        [116.201, LAT + 0.001],
        [116.2, LAT]
      ])
    ).toBe(true);
    expect(
      isUsableRing([
        [116.2, LAT],
        [116.201, LAT],
        [116.201, LAT],
        [116.201, LAT + 0.001]
      ])
    ).toBe(true);
    expect(
      isUsableRing([
        [116.2, LAT],
        [116.201, LAT]
      ])
    ).toBe(false);
    expect(
      isUsableRing([
        [116.2, LAT],
        [116.201, LAT],
        [116.201, LAT]
      ])
    ).toBe(false);
    expect(isUsableRing([])).toBe(false);
  });
});
