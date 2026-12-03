import { describe, expect, it } from "vitest";
import {
  AFFINE,
  inValidRange,
  lngLatToProjected,
  projectedToLngLat
} from "../localGrid";
function meters(
  a: {
    lng: number;
    lat: number;
  },
  b: {
    lng: number;
    lat: number;
  }
): number {
  const dLat = (a.lat - b.lat) * 111320;
  const dLng = (a.lng - b.lng) * 111320 * Math.cos((39.9 * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}
describe("巡检路线投影坐标 ↔ WGS84 转换", () => {
  const controls = [
    { x: 483093.35, y: 306925.33, lng: 116.15306257, lat: 39.92824509 },
    { x: 485297.789, y: 307306.576, lng: 116.17884143, lat: 39.93171961 },
    { x: 488474.778, y: 304999.802, lng: 116.21604821, lat: 39.91099354 }
  ];
  const TOLERANCE_M = 1.5;
  it("正变换：投影→经纬度误差都在 1.5 米内", () => {
    for (const c of controls) {
      const got = projectedToLngLat(c);
      expect(meters(got, c)).toBeLessThan(TOLERANCE_M);
    }
  });
  it("反变换：经纬度→投影误差都在 1.5 米内", () => {
    for (const c of controls) {
      const got = lngLatToProjected(c);
      expect(Math.hypot(got.x - c.x, got.y - c.y)).toBeLessThan(TOLERANCE_M);
    }
  });
  it("往返变换可逆（经纬度→投影→经纬度）", () => {
    const src = { lng: 116.19335, lat: 39.90855 };
    const back = projectedToLngLat(lngLatToProjected(src));
    expect(meters(back, src)).toBeLessThan(0.01);
  });
  it("拟合系数恒定（防手改漂移）", () => {
    expect(AFFINE.A).toBeCloseTo(0.0000116954825390607, 15);
    expect(AFFINE.F).toBeCloseTo(37.15648025448935, 10);
  });
  it("范围判定：区内 true、区外 false", () => {
    expect(inValidRange({ lng: 116.19, lat: 39.9 })).toBe(true);
    expect(inValidRange({ lng: 116.5, lat: 39.9 })).toBe(false);
    expect(inValidRange({ lng: 116.19, lat: 40.5 })).toBe(false);
  });
});
