import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetAuthExpiredGate,
  notifyAuthExpired,
  onAuthExpired,
  rearmAuthExpired,
  type AuthExpiredPayload
} from "../authEvents";
describe("凭证失效事件（FE-API-05）", () => {
  beforeEach(() => {
    __resetAuthExpiredGate();
  });
  it("并发请求只提示一次", () => {
    const handler = vi.fn();
    onAuthExpired(handler);
    const results = [
      notifyAuthExpired({ reason: "http_401", url: "/monnitor/a.do" }),
      notifyAuthExpired({ reason: "http_401", url: "/monnitor/b.do" }),
      notifyAuthExpired({ reason: "http_401", url: "/device/c.do" })
    ];
    expect(results).toEqual([true, false, false]);
    expect(handler).toHaveBeenCalledTimes(1);
  });
  it("重新登录后允许下一次失效再次提示", () => {
    const handler = vi.fn();
    onAuthExpired(handler);
    notifyAuthExpired({ reason: "http_401", url: "/a.do" });
    rearmAuthExpired();
    expect(notifyAuthExpired({ reason: "http_401", url: "/a.do" })).toBe(true);
    expect(handler).toHaveBeenCalledTimes(2);
  });
  it("退订之后不再收到事件", () => {
    const handler = vi.fn();
    const off = onAuthExpired(handler);
    off();
    notifyAuthExpired({ reason: "http_401", url: "/a.do" });
    expect(handler).not.toHaveBeenCalled();
  });
  it("事件载荷只带识别所需字段，不带响应内容", () => {
    const received: AuthExpiredPayload[] = [];
    onAuthExpired(payload => received.push(payload));
    notifyAuthExpired({ reason: "http_401", url: "/a.do" });
    expect(Object.keys(received[0]).sort()).toEqual(["reason", "url"]);
  });
});
