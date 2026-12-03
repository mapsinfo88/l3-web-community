import { describe, expect, it } from "vitest";
import { SCODE_CLASSES } from "../classifyPaint";
import {
  POINT_ICON_PREFIX,
  pointIconName,
  pointIconScodes,
  pointIconSvg,
  valveStateIconName
} from "../pointIcons";
describe("pointIconName", () => {
  it("统一加 pt- 前缀", () => {
    expect(pointIconName("阀门")).toBe("pt-阀门");
    expect(POINT_ICON_PREFIX).toBe("pt-");
  });
});
describe("valveStateIconName", () => {
  it("三种已知状态各烤一张蝶阀图，未知（空/其它）兜底到未知灰", () => {
    expect(valveStateIconName("开启")).toBe("pt-阀门-开启");
    expect(valveStateIconName("关闭")).toBe("pt-阀门-关闭");
    expect(valveStateIconName("故障")).toBe("pt-阀门-故障");
    expect(valveStateIconName("")).toBe("pt-阀门-未知");
    expect(valveStateIconName("维修中")).toBe("pt-阀门-未知");
  });
  it("蝶阀字形按状态色生成，颜色烤进 SVG", () => {
    const green = pointIconSvg("阀门", "#2fbf8f");
    const red = pointIconSvg("阀门", "#e8555a");
    expect(green).not.toBeNull();
    expect(green).toContain("#2fbf8f");
    expect(red).toContain("#e8555a");
  });
});
describe("pointIconSvg", () => {
  it("每个 SCODE 类都能产出带 xmlns 的合法 SVG 且烤进颜色", () => {
    for (const cls of SCODE_CLASSES) {
      const svg = pointIconSvg(cls.key, cls.color);
      expect(svg, `类型 ${cls.key} 应有字形`).not.toBeNull();
      expect(svg).toContain("<svg");
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain(cls.color);
    }
  });
  it("未知 SCODE 返回 null，让符号层用兜底字形而不是整层崩", () => {
    expect(pointIconSvg("未来新增类型", "#fff")).toBeNull();
  });
});
describe("pointIconScodes 与 SCODE_CLASSES 对齐", () => {
  it("画了字形的类型集合与设色口径完全一致", () => {
    expect(pointIconScodes().sort()).toEqual(
      SCODE_CLASSES.map(c => c.key).sort()
    );
  });
});
