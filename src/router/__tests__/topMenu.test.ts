import { createPinia } from "pinia";
import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/router", () => ({
  router: {
    options: { routes: [{ path: "/", children: [] }] },
    getRoutes: () => [],
    addRoute: () => {},
    hasRoute: () => false
  },
  resetRouter: () => {},
  constantMenus: [],
  constantRoutes: []
}));
const { usePermissionStoreHook } = await import("@/store/modules/permission");
const { getTopMenu } = await import("@/router/utils");
describe("getTopMenu 对清单形状的假设", () => {
  beforeAll(() => {
    createPinia();
  });
  it("首项是页面（无子菜单）时取它自己", () => {
    usePermissionStoreHook().wholeMenus = [
      { path: "/portal", name: "Portal", meta: { title: "总览" } },
      {
        path: "/monitor",
        name: "Monitor",
        meta: { title: "监测" },
        children: [{ path: "/monitor/index", meta: { title: "监测总览" } }]
      }
    ];
    expect(getTopMenu()?.path).toBe("/portal");
  });
  it("首项是目录时下钻一级（pure-admin 原有形状）", () => {
    usePermissionStoreHook().wholeMenus = [
      {
        path: "/",
        name: "Home",
        meta: { title: "首页" },
        children: [
          { path: "/welcome", name: "Welcome", meta: { title: "欢迎" } }
        ]
      }
    ];
    expect(getTopMenu()?.path).toBe("/welcome");
  });
  it("菜单还没就绪时返回空而不是抛错", () => {
    usePermissionStoreHook().wholeMenus = [];
    expect(getTopMenu()).toBeUndefined();
  });
});
