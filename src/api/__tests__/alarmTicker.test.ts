import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import { selectLatestAlarmBatch } from "../alarm";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { isFailure } from "@/api/adapters/envelope";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item ?? {})) {
        if (method !== "parameters" && op?.operationId === opId)
          return { ...op, __method: method, __path: path };
      }
    }
  }
  return undefined;
}
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("alarm.selectLatestAlarmBatch 封装", () => {
  it("operationId / 方法钉回 alarm 契约，且已是 verified 只读", () => {
    const op = operation("alarm.selectAlarmInfoByMaxTime");
    expect(op).toBeTruthy();
    expect(op.__method).toBe("get");
    expect(op.__path).toBe("/vdms/alarm/selectAlarmInfoByMaxTime");
    expect(op["x-l3-origin"]).toBe("verified");
    expect(op["x-l3-read-write"]).toBe("read");
  });
  it("登记只读策略，且超时压到 8s（顶栏每 120s 轮询，不给首屏加等待）", () => {
    expect(registeredOperations()).toContain("alarm.selectAlarmInfoByMaxTime");
    const policy = policyFor("alarm.selectAlarmInfoByMaxTime");
    expect(policy.readonlyOp).toBe(true);
    expect(policy.retries).toBeGreaterThan(0);
    expect(policy.dedupe).toBe(true);
    expect(policy.timeoutMs).toBe(8000);
  });
  it("按裸数组取包络里的 data", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: [
        {
          id: 1802127,
          alarmCode: "c221",
          alarmName: "水站",
          alarmItem: "压力",
          alarmTime: "2026-10-27T22:52:33.046+00:00",
          alarmValue: -4.62
        }
      ],
      noData: false
    });
    const outcome = await selectLatestAlarmBatch();
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "alarm.selectAlarmInfoByMaxTime",
      method: "get",
      path: "/alarm/selectAlarmInfoByMaxTime.do"
    });
    expect(mocks.callApi.mock.calls[0][1]).toBe("array");
    expect(outcome).toMatchObject({ ok: true, noData: false });
  });
  it("data 为 null 与空数组都归一成空批次（不是故障）", async () => {
    mocks.callApi.mockResolvedValueOnce({ ok: true, data: null, noData: true });
    expect(await selectLatestAlarmBatch()).toMatchObject({
      ok: true,
      data: [],
      noData: true
    });
    mocks.callApi.mockResolvedValueOnce({ ok: true, data: [], noData: false });
    expect(await selectLatestAlarmBatch()).toMatchObject({
      ok: true,
      data: [],
      noData: true
    });
  });
  it("失败原样透传：401 不能被吞成「没有报警」", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "code_envelope",
      status: 401
    });
    const denied = await selectLatestAlarmBatch();
    expect(isFailure(denied)).toBe(true);
    expect(denied).toMatchObject({ ok: false, kind: "auth" });
    expect(denied).not.toMatchObject({ data: [] });
  });
  it("未登录时后端兜底成的 {result:fail} 也是失败，不能渲染成空告警", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "business",
      message: "未登录",
      shape: "legacy_result",
      status: 200
    });
    expect(await selectLatestAlarmBatch()).toMatchObject({
      ok: false,
      kind: "business"
    });
  });
});
