import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUERY_MODE,
  DRAWER_QUERY_MODES,
  QUERY_MENU,
  findQueryMenuItem,
  groupedQueryMenu,
  isDrawerMode,
  statItems
} from "../queryMenu";
describe("GIS 查询下拉菜单真源", () => {
  it("方案 4.1.3 的 8 项查询统计一项不少、编号连续", () => {
    const stats = statItems();
    expect(stats).toHaveLength(8);
    expect(stats.map(item => item.code)).toEqual([
      "4.1.3.1",
      "4.1.3.2",
      "4.1.3.3",
      "4.1.3.4",
      "4.1.3.5",
      "4.1.3.6",
      "4.1.3.7",
      "4.1.3.8"
    ]);
  });
  it("id 唯一，默认项存在且可用", () => {
    expect(new Set(QUERY_MENU.map(item => item.id)).size).toBe(
      QUERY_MENU.length
    );
    expect(findQueryMenuItem(DEFAULT_QUERY_MODE)?.status).toBe("ready");
    expect(findQueryMenuItem("road" as never)?.title).toBe("按道路名查询");
  });
  it("分组渲染不漏项、不重项，只有有选项的分组才展示", () => {
    const groups = groupedQueryMenu();
    expect(groups.map(group => group.group)).toEqual(["查询统计"]);
    expect(groups.flatMap(group => group.items)).toHaveLength(
      QUERY_MENU.length
    );
  });
  it("方案 4.1.3 的 8 项全部有可运行面板，不再有「待接入」的占位", () => {
    const stats = statItems();
    expect(stats.filter(item => item.status === "ready")).toHaveLength(8);
  });
  it("菜单不用编号占位：八项各有自己的图标键，一项都不能缺、两枚不能重", () => {
    const stats = statItems();
    for (const item of stats) {
      expect(item.icon, `${item.title} 缺图标键`).toBeTruthy();
    }
    expect(new Set(stats.map(item => item.icon))).toHaveLength(stats.length);
  });
  it("八项统计全部走左侧抽屉，且抽屉清单与菜单不漂移", () => {
    const stats = statItems();
    expect([...DRAWER_QUERY_MODES].sort()).toEqual(
      stats.map(item => item.id).sort()
    );
    for (const item of stats) {
      expect(isDrawerMode(item.id), `${item.title} 不在抽屉清单里`).toBe(true);
    }
    expect(isDrawerMode("objectid")).toBe(false);
    expect(isDrawerMode("valves")).toBe(false);
  });
  it("每项统计都写清口径缺口（notice 不藏在文档里）", () => {
    for (const item of statItems()) {
      expect(item.notice, `${item.title} 缺 notice`).toBeTruthy();
      expect(item.impl, `${item.title} 缺实现位置`).toBeTruthy();
      expect(item.input, `${item.title} 缺输入`).toBeTruthy();
      expect(item.output, `${item.title} 缺输出`).toBeTruthy();
    }
  });
  it("道路查询项说清没有道路信息时退回地址匹配", () => {
    const notice = findQueryMenuItem("road")?.notice ?? "";
    expect(notice).toContain("退回地址匹配");
    expect(notice).not.toMatch(/ROAD|NULL|真库/);
  });
});
