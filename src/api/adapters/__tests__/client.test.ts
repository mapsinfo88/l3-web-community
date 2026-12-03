import { beforeEach, describe, expect, it, vi } from "vitest";
import { isFailure, type WireResponse } from "../envelope";
const mocks = vi.hoisted(() => {
  class TransportError extends Error {
    constructor(
      readonly kind: string,
      message: string,
      readonly status = 0
    ) {
      super(message);
      this.name = "TransportError";
    }
  }
  return { sendWire: vi.fn(), TransportError };
});
vi.mock("@/utils/http", () => ({
  sendWire: mocks.sendWire,
  TransportError: mocks.TransportError,
  apiPrefix: "/vdms",
  isMockMode: () => false,
  sessionAxios: {}
}));
import { callApi } from "../client";
import { TransportError } from "@/utils/http";
import {
  __resetAuthExpiredGate,
  onAuthExpired,
  type AuthExpiredPayload
} from "../authEvents";
const wire = (patch: Partial<WireResponse>): WireResponse => ({
  url: "/vdms/monnitor/selectMonitorAll.do",
  status: 200,
  contentType: "application/json;charset=UTF-8",
  body: '{"code":0,"msg":"","data":[]}',
  ...patch
});
const READ_REQ = {
  opId: "monnitor.selectMonitorAll",
  method: "get" as const,
  path: "/monnitor/selectMonitorAll.do"
};
const WRITE_REQ = {
  opId: "authBridge.doLogin",
  method: "post" as const,
  path: "/auth/login/doLogin",
  form: { username: "admin", userpwd: "占位" }
};
beforeEach(() => {
  __resetAuthExpiredGate();
  mocks.sendWire.mockReset();
});
describe("callApi：把 wire 收敛成可解释的结果", () => {
  it("HTTP 401 + JSON 包络 → 凭证失效，并广播一次事件", async () => {
    const events: AuthExpiredPayload[] = [];
    onAuthExpired(payload => events.push(payload));
    mocks.sendWire.mockResolvedValue(
      wire({
        status: 401,
        body: '{"code":1,"msg":"未登录或会话已过期","data":null}'
      })
    );
    const outcome = await callApi(READ_REQ);
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("auth");
      expect(outcome.shape).toBe("code_envelope");
      expect(outcome.message).toBe("登录状态已失效");
    }
    expect(events).toHaveLength(1);
    expect(events[0].reason).toBe("http_401");
    expect(events[0].url).toBe(READ_REQ.path);
  });
  it("并发撞上失效凭证也只提示一次", async () => {
    const handler = vi.fn();
    onAuthExpired(handler);
    mocks.sendWire.mockResolvedValue(wire({ status: 401, body: "" }));
    await Promise.all([
      callApi({ ...READ_REQ, path: "/monnitor/a.do" }),
      callApi({ ...READ_REQ, path: "/monnitor/b.do" }),
      callApi({ ...READ_REQ, path: "/monnitor/c.do" })
    ]);
    expect(handler).toHaveBeenCalledTimes(1);
  });
  it("403 是权限问题，不触发重登提示", async () => {
    const events: AuthExpiredPayload[] = [];
    onAuthExpired(payload => events.push(payload));
    mocks.sendWire.mockResolvedValue(
      wire({ status: 403, body: '{"code":1,"msg":"没有权限","data":null}' })
    );
    const outcome = await callApi(READ_REQ);
    expect(isFailure(outcome) && outcome.kind).toBe("permission");
    expect(events).toHaveLength(0);
  });
  it("业务失败原样保留上游 msg", async () => {
    mocks.sendWire.mockResolvedValue(
      wire({ body: '{"code":1,"msg":"查询监测数据失败","data":null}' })
    );
    const outcome = await callApi(READ_REQ);
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) expect(outcome.message).toBe("查询监测数据失败");
  });
  it("code=0 且 data 为 null 是成功空态，不是失败", async () => {
    mocks.sendWire.mockResolvedValue(
      wire({ body: '{"code":0,"msg":"","data":null}' })
    );
    const outcome = await callApi(READ_REQ);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.noData).toBe(true);
  });
  it("网络错误时把【结果未知】写进消息，写接口不自动重试", async () => {
    mocks.sendWire.mockRejectedValue(
      new TransportError("network", "请求超时（15000ms）")
    );
    const outcome = await callApi(WRITE_REQ);
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("network");
      expect(outcome.message).toContain("请求超时");
      expect(outcome.message).toContain("不要直接重复提交");
    }
    expect(mocks.sendWire).toHaveBeenCalledTimes(1);
  });
  it("用户取消不冒充网络故障", async () => {
    mocks.sendWire.mockRejectedValue(
      new TransportError("canceled", "请求已取消")
    );
    const outcome = await callApi(READ_REQ);
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("canceled");
      expect(outcome.message).toBe("请求已取消");
    }
  });
});
