import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import { authMenuList } from "../portal";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { isFailure } from "@/api/adapters/envelope";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item ?? {})) {
        if (method !== "parameters" && op?.operationId === opId)
          return { ...op, __method: method };
      }
    }
  }
  return undefined;
}
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("authBridge.menuList 封装", () => {
  it("operationId / 方法 / 路径钉回 portal 契约，且已是 verified", () => {
    const op = operation("authBridge.menuList");
    expect(op).toBeTruthy();
    expect(op.__method).toBe("get");
    const paths = new Set<string>();
    for (const doc of contractDocs) {
      for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
        if (item?.get?.operationId === "authBridge.menuList") paths.add(path);
      }
    }
    expect([...paths]).toEqual(["/vdms/auth/menu/list"]);
    expect(op["x-l3-origin"]).toBe("verified");
    expect(op["x-l3-read-write"]).toBe("read");
  });
  it("登记只读策略：可重试、可去重", () => {
    expect(registeredOperations()).toContain("authBridge.menuList");
    const policy = policyFor("authBridge.menuList");
    expect(policy.readonlyOp).toBe(true);
    expect(policy.retries).toBeGreaterThan(0);
    expect(policy.dedupe).toBe(true);
  });
  it("按裸数组取包络里的 data", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: [{ code: "GIS", name: "GIS分析", children: [] }],
      noData: false
    });
    const outcome = await authMenuList();
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "authBridge.menuList",
      method: "get",
      path: "/auth/menu/list"
    });
    expect(mocks.callApi.mock.calls[0][1]).toBe("array");
    expect(outcome).toMatchObject({
      ok: true,
      data: [{ code: "GIS" }],
      noData: false
    });
  });
  it("data 为 null 或空数组都归一成空菜单（无授权域，不是故障）", async () => {
    mocks.callApi.mockResolvedValueOnce({ ok: true, data: null, noData: true });
    expect(await authMenuList()).toMatchObject({
      ok: true,
      data: [],
      noData: true
    });
    mocks.callApi.mockResolvedValueOnce({ ok: true, data: [], noData: false });
    expect(await authMenuList()).toMatchObject({
      ok: true,
      data: [],
      noData: true
    });
  });
  it("失败原样透传：401 不能被吞成「空菜单」", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "code_envelope",
      status: 401
    });
    const denied = await authMenuList();
    expect(isFailure(denied)).toBe(true);
    expect(denied).toMatchObject({ ok: false, kind: "auth" });
    expect(denied).not.toMatchObject({ data: [] });
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "http",
      message: "网关 404：该接口域尚未交付",
      shape: "code_envelope",
      status: 404
    });
    expect(await authMenuList()).toMatchObject({ ok: false, kind: "http" });
  });
});
