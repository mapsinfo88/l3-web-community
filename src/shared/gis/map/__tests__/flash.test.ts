import { describe, expect, it } from "vitest";
import { flashFrame, flashPayload, FLASH_CYCLE_MS } from "../flash";
describe("定位闪烁的帧参数", () => {
  it("起点：刚出发时最粗最亮", () => {
    const frame = flashFrame(0);
    expect(frame.width).toBe(9);
    expect(frame.radius).toBe(10);
    expect(frame.opacity).toBe(1);
  });
  it("半周期：宽度与半径各走到一半，透明度按 1.2 次幂衰减", () => {
    const frame = flashFrame(FLASH_CYCLE_MS / 2);
    expect(frame.width).toBe(17.5);
    expect(frame.radius).toBe(29);
    expect(frame.opacity).toBeCloseTo(Math.pow(0.5, 1.2), 6);
    expect(frame.opacity).toBeLessThan(0.5);
    expect(frame.opacity).toBeGreaterThan(0.4);
  });
  it("周期回绕：第 2 圈同一相位与第 1 圈完全一致", () => {
    const first = flashFrame(120);
    const second = flashFrame(FLASH_CYCLE_MS + 120);
    expect(second).toEqual(first);
  });
  it("脏输入按 0 处理，不让 NaN 传进 setPaintProperty", () => {
    for (const dirty of [Number.NaN, -100, Number.NEGATIVE_INFINITY]) {
      const frame = flashFrame(dirty);
      expect(Number.isFinite(frame.width)).toBe(true);
      expect(frame.width).toBe(9);
      expect(frame.opacity).toBe(1);
    }
  });
  it("周期下限 120 ms：传 0 或负数不会除零", () => {
    const frame = flashFrame(60, { cycleMs: 0 });
    expect(Number.isFinite(frame.width)).toBe(true);
    expect(Number.isFinite(frame.opacity)).toBe(true);
  });
  it("整个周期内：线只变粗不变细、透明度只降不升", () => {
    let prevWidth = -Infinity;
    let prevOpacity = Infinity;
    for (let t = 0; t < FLASH_CYCLE_MS; t += 50) {
      const frame = flashFrame(t);
      expect(frame.width).toBeGreaterThanOrEqual(prevWidth);
      expect(frame.opacity).toBeLessThanOrEqual(prevOpacity);
      prevWidth = frame.width;
      prevOpacity = frame.opacity;
    }
  });
});
describe("闪烁要素的组成", () => {
  const line = (coords: number[][]) => ({
    type: "Feature" as const,
    geometry: { type: "LineString", coordinates: coords },
    properties: {}
  });
  it("点要素只闪自己：它本来就有各向同性的圈", () => {
    const point = {
      type: "Feature" as const,
      geometry: { type: "Point", coordinates: [116.18, 39.9] },
      properties: {}
    };
    expect(flashPayload(point)).toEqual([point]);
  });
  it("线要素补一个包围盒中心点：2 m 的碎片段也要有圈可看", () => {
    const short = line([
      [116.17, 39.9],
      [116.17002, 39.90001]
    ]);
    const payload = flashPayload(short);
    expect(payload).toHaveLength(2);
    const center = payload[1] as {
      geometry: {
        type: string;
        coordinates: number[];
      };
    };
    expect(center.geometry.type).toBe("Point");
    expect(center.geometry.coordinates[0]).toBeCloseTo(116.17001, 8);
    expect(center.geometry.coordinates[1]).toBeCloseTo(39.900005, 8);
  });
  it("几何解析不出坐标时只闪原要素，不抛错", () => {
    const broken = {
      type: "Feature" as const,
      geometry: { type: "LineString" },
      properties: {}
    };
    expect(() => flashPayload(broken)).not.toThrow();
    expect(flashPayload(broken)).toHaveLength(1);
    expect(flashPayload(null as never)).toEqual([null]);
  });
});
