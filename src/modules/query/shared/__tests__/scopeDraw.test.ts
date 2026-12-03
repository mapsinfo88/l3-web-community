import { describe, expect, it } from "vitest";
import {
  addPoint,
  dropRepeatedTail,
  finishDraw,
  moveCursor,
  ringsOf,
  scopeFeatures,
  scopeHint,
  scopeInfoOf,
  startDraw,
  type ScopeDraw,
  type ScopeLngLat
} from "../scopeDraw";
const A: ScopeLngLat = { lng: 116.178, lat: 39.931 };
const B: ScopeLngLat = { lng: 116.188, lat: 39.941 };
function drawWith(shape: ScopeDraw["shape"], points: ScopeLngLat[]): ScopeDraw {
  return points.reduce(
    (draw, point) => addPoint(draw, point),
    startDraw(shape)
  );
}
describe("矩形范围", () => {
  it("两个对角点生成首尾闭合的五点环", () => {
    const rings = ringsOf(drawWith("rect", [B, A]));
    expect(rings).toHaveLength(1);
    expect(rings![0]).toHaveLength(5);
    expect(rings![0][0]).toEqual(rings![0][4]);
    expect(rings![0][0]).toEqual([116.178, 39.931]);
    expect(rings![0][2]).toEqual([116.188, 39.941]);
  });
  it("只给一个点不成范围（拖动还没结束）", () => {
    const draw = drawWith("rect", [A]);
    expect(draw.done).toBe(false);
    expect(ringsOf(draw)).toBeNull();
  });
  it("原地松手不算范围：零面积会把「点歪了」变成「范围内 0 个设备」", () => {
    const draw = drawWith("rect", [A, { ...A }]);
    expect(draw.done).toBe(false);
    expect(ringsOf(draw)).toBeNull();
  });
  it("第二个点落地即完成（拖动与点两下都能用）", () => {
    expect(drawWith("rect", [A, B]).done).toBe(true);
  });
});
describe("圆范围", () => {
  const center: ScopeLngLat = { lng: 116.18, lat: 39.93 };
  const edge: ScopeLngLat = { lng: 116.1809, lat: 39.93 };
  it("展成 64 边形，首尾闭合", () => {
    const rings = ringsOf(drawWith("circle", [center, edge]));
    expect(rings![0]).toHaveLength(65);
    expect(rings![0][0]).toEqual(rings![0][64]);
  });
  it("面积接近 πr²（r≈76 m → 约 1.8 万 m²，误差 2% 以内）", () => {
    const rings = ringsOf(drawWith("circle", [center, edge]));
    const info = scopeInfoOf(rings);
    expect(info!.areaM2).toBeGreaterThan(15000);
    expect(info!.areaM2).toBeLessThan(21000);
  });
  it("半径 0 不生成环", () => {
    const draw = drawWith("circle", [center, { ...center }]);
    expect(draw.done).toBe(false);
    expect(ringsOf(draw)).toBeNull();
  });
});
describe("多边形范围", () => {
  it("三个顶点闭合；两点还不成立", () => {
    const two = drawWith("polygon", [A, B]);
    expect(two.done).toBe(false);
    expect(ringsOf(two)).toBeNull();
    const three = drawWith("polygon", [A, B, { lng: 116.183, lat: 39.936 }]);
    expect(ringsOf(three)).toBeNull();
    expect(finishDraw(three).done).toBe(true);
    expect(ringsOf(finishDraw(three))![0]).toHaveLength(4);
  });
  it("双击前清掉同位重复点：MapLibre 会先派发两次 click，不清就虚报顶点数", () => {
    const draw = drawWith("polygon", [A, B, { ...B }, { ...B }]);
    expect(draw.points).toHaveLength(4);
    const cleaned = dropRepeatedTail(draw);
    expect(cleaned.points).toHaveLength(2);
    expect(dropRepeatedTail(cleaned).points).toHaveLength(2);
  });
  it("双击时点不够就是没画完，不会给出半张面", () => {
    const two = finishDraw(drawWith("polygon", [A, B]));
    expect(two.done).toBe(false);
    expect(ringsOf(two)).toBeNull();
  });
  it("顶点数按环长减 1 计（首尾重合不该被数成多一个角）", () => {
    const draw = finishDraw(
      drawWith("polygon", [A, B, { lng: 116.183, lat: 39.936 }])
    );
    expect(scopeInfoOf(ringsOf(draw))!.vertices).toBe(3);
  });
});
describe("绘制要素与提示", () => {
  it("拖动中的矩形给出预览面，松手后是同一个环", () => {
    const anchorOnly = drawWith("rect", [A]);
    const moving = moveCursor(anchorOnly, B);
    const preview = scopeFeatures(moving).find(
      f => f.properties.role === "area"
    );
    expect(preview).toBeTruthy();
    const done = addPoint(moving, B);
    const finalArea = scopeFeatures(done).find(
      f => f.properties.role === "area"
    );
    expect(finalArea!.geometry.coordinates).toEqual(
      preview!.geometry.coordinates
    );
  });
  it("未闭合的多边形给边不给面，鼠标移动后才预览闭合面", () => {
    const two = drawWith("polygon", [A, B]);
    expect(scopeFeatures(two).map(f => f.properties.role)).not.toContain(
      "area"
    );
    const moving = moveCursor(two, { lng: 116.183, lat: 39.936 });
    const roles = scopeFeatures(moving).map(f => f.properties.role);
    expect(roles).toContain("outline");
    expect(roles).toContain("area");
  });
  it("顶点要素数量与已落点数一致", () => {
    const draw = drawWith("polygon", [A, B, { lng: 116.183, lat: 39.936 }]);
    expect(
      scopeFeatures(draw).filter(f => f.properties.role === "vertex")
    ).toHaveLength(3);
  });
  it("空态 / 未落点 / 已完成三种提示各不相同", () => {
    expect(scopeHint(null)).toContain("在地图上绘制");
    expect(scopeHint(startDraw("rect"))).toContain("拖出矩形");
    expect(scopeHint(drawWith("rect", [A, B]))).toContain("统计");
  });
});
describe("非法输入", () => {
  it("NaN / Infinity 落点被忽略，不会污染范围", () => {
    const draw = addPoint(startDraw("rect"), { lng: NaN, lat: 39.9 });
    expect(draw.points).toHaveLength(0);
    const moved = moveCursor(startDraw("polygon"), {
      lng: 116,
      lat: Infinity
    });
    expect(moved.cursor).toBeNull();
  });
  it("已完成的范围不再接受新点", () => {
    const done = drawWith("rect", [A, B]);
    expect(addPoint(done, { lng: 117, lat: 40 }).points).toHaveLength(2);
  });
});
