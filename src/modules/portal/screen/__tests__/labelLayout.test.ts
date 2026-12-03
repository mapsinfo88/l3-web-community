import { describe, expect, it } from "vitest";
import {
  inSafeRects,
  layoutLabels,
  overlaps,
  type LabelCandidate,
  type Rect
} from "../map/labelLayout";
const VIEWPORT = { w: 1000, h: 700 };
function candidate(x: number, y: number, w = 120, h = 34): LabelCandidate {
  return { x, y, w, h, anchorX: x, anchorY: y };
}
function rectAt(
  placement: {
    x: number;
    y: number;
  } | null,
  w = 120,
  h = 34
): Rect | null {
  return placement ? { ...placement, w, h } : null;
}
describe("矩形相交", () => {
  it("边相接不算重叠，真正相交才算", () => {
    expect(
      overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })
    ).toBe(true);
    expect(
      overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })
    ).toBe(false);
    expect(
      inSafeRects({ x: 5, y: 5, w: 10, h: 10 }, [{ x: 0, y: 0, w: 20, h: 20 }])
    ).toBe(true);
    expect(inSafeRects({ x: 50, y: 50, w: 10, h: 10 }, [])).toBe(false);
  });
});
describe("标签排布", () => {
  it("躲开 SAFE 浮层：结果要么为空，要么与安全区不相交", () => {
    const safe: Rect[] = [{ x: 0, y: 0, w: 300, h: 160 }];
    const placements = layoutLabels([candidate(100, 100)], safe, VIEWPORT);
    expect(placements).toHaveLength(1);
    const r = rectAt(placements[0]);
    if (r) expect(inSafeRects(r, safe)).toBe(false);
  });
  it("两个同锚点标签不会互相压字", () => {
    const placements = layoutLabels(
      [candidate(400, 300), candidate(400, 300)],
      [],
      VIEWPORT
    );
    const a = rectAt(placements[0]);
    const b = rectAt(placements[1]);
    expect(a).not.toBeNull();
    if (a && b) expect(overlaps(a, b)).toBe(false);
  });
  it("贴边锚点不会把标签画到视口外", () => {
    const placements = layoutLabels(
      [candidate(2, 2), candidate(998, 698)],
      [],
      VIEWPORT
    );
    for (const p of placements) {
      const r = rectAt(p);
      if (!r) continue;
      expect(r.x).toBeGreaterThanOrEqual(2);
      expect(r.y).toBeGreaterThanOrEqual(2);
      expect(r.x + r.w).toBeLessThanOrEqual(VIEWPORT.w - 2);
      expect(r.y + r.h).toBeLessThanOrEqual(VIEWPORT.h - 2);
    }
  });
  it("返回数组与输入等长，且优先级靠前的先占位", () => {
    const placements = layoutLabels(
      [candidate(200, 200), candidate(600, 400), candidate(300, 500)],
      [],
      VIEWPORT
    );
    expect(placements).toHaveLength(3);
    expect(placements[0]).not.toBeNull();
  });
  it("C-2 回归：18 台常显按各自真实尺寸避让，两两不重叠", () => {
    const sizes = [
      { w: 134, h: 52 },
      { w: 120, h: 34 },
      { w: 92, h: 34 }
    ];
    const candidates = Array.from({ length: 18 }, (_, i) => {
      const size = sizes[i % sizes.length];
      return candidate(
        120 + (i % 6) * 170,
        100 + Math.floor(i / 6) * 120,
        size.w,
        size.h
      );
    });
    const placements = layoutLabels(candidates, [], { w: 1920, h: 1080 });
    const rects = placements
      .map((placement, index) =>
        placement
          ? {
              ...placement,
              w: candidates[index].w,
              h: candidates[index].h
            }
          : null
      )
      .filter((item): item is Rect => item !== null);
    for (let i = 0; i < rects.length; i += 1)
      for (let j = i + 1; j < rects.length; j += 1)
        expect(overlaps(rects[i], rects[j])).toBe(false);
  });
});
