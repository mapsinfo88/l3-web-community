import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authMenuList: vi.fn() }));
vi.mock("@/api/portal", () => ({ authMenuList: mocks.authMenuList }));
import { loadMenuTopology, menuNotice } from "@/router/menu/source";
import { getMenuManifest } from "@/router/menu/manifest";
import { ALWAYS_VISIBLE_PATHS, MODULE_TABLE } from "@/router/menu/access";
import type { AuthMenuNode } from "@/api/portal";
const gatedPaths = MODULE_TABLE.map(rule => rule.path);
const ungatedPaths = getMenuManifest()
  .map(node => node.path)
  .filter(
    path => !gatedPaths.includes(path) && !ALWAYS_VISIBLE_PATHS.includes(path)
  );
const tops: AuthMenuNode[] = [
  { code: "MONITOR", name: "在线监测", menuId: "m-mon" },
  { code: "SYSTEM", name: "系统管理", menuId: "m-sys" }
];
beforeEach(() => {
  mocks.authMenuList.mockReset();
  menuNotice.visible = false;
  menuNotice.text = "";
  menuNotice.fellBack = false;
});
describe("菜单真源装载（initRouter 的背后）", () => {
  it("成功：只放行授权到的顶层，其余隐藏，警示条清空", async () => {
    mocks.authMenuList.mockResolvedValue({
      ok: true,
      data: tops,
      noData: false
    });
    const result = await loadMenuTopology();
    expect(result.source).toBe("backend");
    expect(result.manifest.map(node => node.path).sort()).toEqual(
      ["/portal", "/monitor", "/system", ...ungatedPaths].sort()
    );
    expect(result.report?.hidden.map(item => item.path)).toContain("/gis");
    expect(menuNotice.visible).toBe(false);
    expect(menuNotice.fellBack).toBe(false);
  });
  it("接口失败（401/网关 404 未部署）：回落全量清单并挂警示条", async () => {
    mocks.authMenuList.mockResolvedValue({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "code_envelope",
      status: 401
    });
    const result = await loadMenuTopology();
    expect(result.source).toBe("manifest");
    expect(result.manifest.map(node => node.path)).toEqual(
      getMenuManifest().map(node => node.path)
    );
    expect(menuNotice.visible).toBe(true);
    expect(menuNotice.fellBack).toBe(true);
    expect(menuNotice.level).toBe("warning");
    expect(menuNotice.text).toContain("登录状态已失效");
    expect(menuNotice.text).toContain("不代表授权结果");
  });
  it("成功但空树：不当成「无权限」，同样回落全量并说明原因", async () => {
    mocks.authMenuList.mockResolvedValue({ ok: true, data: [], noData: true });
    const result = await loadMenuTopology();
    expect(result.source).toBe("manifest");
    expect(result.manifest.length).toBe(getMenuManifest().length);
    expect(menuNotice.text).toContain("还没有分配菜单");
    expect(menuNotice.fellBack).toBe(true);
  });
  it("顶层对不上表：只留总览与表外新模块，并把后端顶层名交出来对账", async () => {
    mocks.authMenuList.mockResolvedValue({
      ok: true,
      data: [{ code: "m-alarm", name: "报警", menuId: "m-alarm" }],
      noData: false
    });
    const result = await loadMenuTopology();
    expect(result.source).toBe("backend");
    expect(result.manifest.map(node => node.path).sort()).toEqual(
      ["/portal", ...ungatedPaths].sort()
    );
    expect(menuNotice.visible).toBe(true);
    expect(menuNotice.text).toContain("报警");
    expect(menuNotice.fellBack).toBe(false);
  });
  it("传输层抛异常也不影响启动：按全量清单渲染", async () => {
    mocks.authMenuList.mockRejectedValue(new Error("网络中断"));
    const result = await loadMenuTopology();
    expect(result.source).toBe("manifest");
    expect(result.manifest.length).toBe(getMenuManifest().length);
    expect(menuNotice.text).toContain("网络中断");
    expect(menuNotice.fellBack).toBe(true);
  });
  it("对不上表后再接回落：fellBack 由每次装载重写，不沿用上一轮", async () => {
    mocks.authMenuList
      .mockResolvedValueOnce({
        ok: true,
        data: [{ code: "m-alarm", name: "报警", menuId: "m-alarm" }],
        noData: false
      })
      .mockResolvedValueOnce({ ok: true, data: [], noData: true });
    await loadMenuTopology();
    expect(menuNotice.fellBack).toBe(false);
    await loadMenuTopology();
    expect(menuNotice.fellBack).toBe(true);
  });
  it("每次装载都取新数据，不复用上一次的结果对象", async () => {
    mocks.authMenuList.mockResolvedValue({
      ok: true,
      data: tops,
      noData: false
    });
    const first = await loadMenuTopology();
    const second = await loadMenuTopology();
    expect(mocks.authMenuList).toHaveBeenCalledTimes(2);
    expect(first.manifest).not.toBe(second.manifest);
    expect(second.manifest.map(node => node.path)).toEqual(
      first.manifest.map(node => node.path)
    );
  });
});
