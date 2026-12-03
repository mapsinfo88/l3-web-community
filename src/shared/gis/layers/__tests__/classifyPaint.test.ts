import { describe, expect, it } from "vitest";
import {
  HIDDEN_POINT_TYPES,
  LEGEND,
  SCODE_CLASSES,
  VALVE_STATE_CLASSES,
  VALVE_STATE_COLOR,
  VALVE_STATE_UNKNOWN,
  pointVisibleFilter
} from "../classifyPaint";
describe("阀门状态着色口径", () => {
  it("VALVE_STATE_COLOR 默认分支是状态未知灰，不是关闭红", () => {
    expect(Array.isArray(VALVE_STATE_COLOR)).toBe(true);
    const expr = VALVE_STATE_COLOR as unknown[];
    expect(expr[0]).toBe("match");
    expect(expr[expr.length - 1]).toBe(VALVE_STATE_UNKNOWN.color);
    expect(expr[expr.length - 1]).not.toBe(VALVE_STATE_CLASSES[1].color);
  });
  it("图例四色与状态类严格对齐，避免图例与地图脱钩", () => {
    const legendColors = LEGEND.valveState.map(item => item.color);
    const expected = [
      ...VALVE_STATE_CLASSES.map(cls => cls.color),
      VALVE_STATE_UNKNOWN.color
    ];
    expect(legendColors).toEqual(expected);
  });
  it("图例状态顺序为 开启/关闭/故障/状态未知", () => {
    expect(LEGEND.valveState.map(item => item.label)).toEqual([
      "开启",
      "关闭",
      "故障",
      "状态未知"
    ]);
  });
});
describe("管点可见性与图例口径", () => {
  it("节点与其它管点都不渲染", () => {
    expect([...HIDDEN_POINT_TYPES]).toEqual(["节点", "其它管点"]);
  });
  it("过滤表达式对每个隐藏类型都给出一条 != 条件", () => {
    const expr = pointVisibleFilter() as unknown[];
    expect(expr[0]).toBe("all");
    const excluded = expr.slice(1).map(cond => (cond as unknown[])[2]);
    expect(excluded).toEqual([...HIDDEN_POINT_TYPES]);
  });
  it("图例管点项不出现被隐藏的类型，且保留有功能语义的其余类型", () => {
    const labels = LEGEND.pointType.map(item => item.label);
    for (const hidden of HIDDEN_POINT_TYPES) {
      expect(labels).not.toContain(hidden);
    }
    expect(labels).toEqual(
      SCODE_CLASSES.map(c => c.key).filter(
        key => !(HIDDEN_POINT_TYPES as readonly string[]).includes(key)
      )
    );
  });
});
