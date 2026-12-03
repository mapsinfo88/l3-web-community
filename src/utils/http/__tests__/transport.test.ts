import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TransportError,
  sendWire,
  sessionAxios,
  type WireRequest
} from "../index";
import { clearToken, setToken } from "@/utils/token";
const memoryStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    }
  };
};
(globalThis as any).localStorage ??= memoryStorage();
(globalThis as any).sessionStorage ??= memoryStorage();
type Adapter = (config: any) => any;
let calls: any[] = [];
let handler: Adapter;
function stubAdapter(next: Adapter) {
  handler = next;
  sessionAxios.defaults.adapter = async (config: any) => {
    calls.push(config);
    return handler(config);
  };
}
function response(
  config: any,
  patch: Partial<{
    status: number;
    contentType: string;
    body: string;
  }>
) {
  const status = patch.status ?? 200;
  return {
    data: patch.body ?? "",
    status,
    statusText: "",
    headers: {
      "content-type": patch.contentType ?? "application/json;charset=UTF-8"
    },
    config
  };
}
function headerOf(config: any, name: string): string | undefined {
  const headers = config?.headers;
  if (typeof headers?.get === "function") return headers.get(name) ?? undefined;
  return headers?.[name];
}
const READ: WireRequest = {
  opId: "monnitor.selectMonitorAll",
  method: "get",
  path: "/monnitor/selectMonitorAll.do"
};
const WRITE: WireRequest = {
  opId: "authBridge.doLogin",
  method: "post",
  path: "/auth/login/doLogin",
  form: { username: "admin", userpwd: "占位口令" }
};
beforeEach(() => {
  calls = [];
  clearToken();
  stubAdapter(config =>
    response(config, { body: '{"code":0,"msg":"","data":[]}' })
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  clearToken();
});
describe("传输层", () => {
  it("按 /vdms 前缀发请求，响应原样交回不做业务解释", async () => {
    const wire = await sendWire({
      ...READ,
      query: { code: ["SC001", "SC002"] }
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].baseURL).toBe("/vdms");
    expect(calls[0].withCredentials).toBeFalsy();
    expect(calls[0].url).toBe("/monnitor/selectMonitorAll.do");
    expect(calls[0].params).toEqual({ code: ["SC001", "SC002"] });
    expect(wire.status).toBe(200);
    expect(wire.contentType).toBe("application/json;charset=UTF-8");
    expect(wire.body).toBe('{"code":0,"msg":"","data":[]}');
  });
  it("本地有凭证就注入 Bearer，没有就不带该头", async () => {
    setToken("jwt-from-auth-portal");
    await sendWire(READ);
    expect(headerOf(calls[0], "Authorization")).toBe(
      "Bearer jwt-from-auth-portal"
    );
    clearToken();
    calls = [];
    await sendWire({ ...READ, opId: "monnitor.selectAll" });
    expect(headerOf(calls[0], "Authorization")).toBeUndefined();
  });
  it("写请求用表单编码，且带 X-Requested-With", async () => {
    await sendWire(WRITE);
    expect(headerOf(calls[0], "Content-Type")).toBe(
      "application/x-www-form-urlencoded"
    );
    expect(headerOf(calls[0], "X-Requested-With")).toBe("XMLHttpRequest");
    expect(String(calls[0].data)).toContain("userpwd=");
  });
  it("契约为 application/json 的写接口用 JSON body", async () => {
    await sendWire({
      opId: "system.user.save",
      method: "post",
      path: "/system/user/save",
      json: { username: "demo", realName: "张三" }
    });
    expect(headerOf(calls[0], "Content-Type")).toBe("application/json");
    expect(calls[0].data).toBe(
      JSON.stringify({ username: "demo", realName: "张三" })
    );
  });
  it("mock 模式下才加 Prefer 头挑样例，真实模式忽略", async () => {
    vi.stubEnv("VITE_API_MODE", "mock");
    await sendWire({
      ...READ,
      mock: { example: "business-failed", status: 403, accept: "text/html" }
    });
    expect(headerOf(calls[0], "Prefer")).toBe(
      "example=business-failed, code=403"
    );
    expect(headerOf(calls[0], "Accept")).toBe("text/html");
    calls = [];
    vi.stubEnv("VITE_API_MODE", "legacy");
    await sendWire({ ...READ, mock: { example: "business-failed" } });
    expect(headerOf(calls[0], "Prefer")).toBeUndefined();
  });
  it("只读接口网络错误重试一次，写接口一次都不重试", async () => {
    vi.useFakeTimers();
    stubAdapter(() => Promise.reject(new Error("Network Error")));
    const readAttempt = expect(sendWire(READ)).rejects.toBeInstanceOf(
      TransportError
    );
    await vi.advanceTimersByTimeAsync(5000);
    await readAttempt;
    expect(calls).toHaveLength(2);
    calls = [];
    const writeAttempt = expect(sendWire(WRITE)).rejects.toBeInstanceOf(
      TransportError
    );
    await vi.advanceTimersByTimeAsync(5000);
    await writeAttempt;
    expect(calls).toHaveLength(1);
  });
  it("超时归为网络错误并带上超时时长", async () => {
    stubAdapter(() =>
      Promise.reject(
        Object.assign(new Error("timeout of 15000ms exceeded"), {
          code: "ECONNABORTED"
        })
      )
    );
    await expect(sendWire(WRITE)).rejects.toThrow(/15000ms/);
  });
  it("同接口同参数的并发请求合并成一次", async () => {
    stubAdapter(
      config =>
        new Promise(resolve =>
          setTimeout(
            () =>
              resolve(
                response(config, { body: '{"code":0,"msg":"","data":[]}' })
              ),
            10
          )
        )
    );
    const [a, b] = await Promise.all([sendWire(READ), sendWire(READ)]);
    expect(calls).toHaveLength(1);
    expect(a).toEqual(b);
    calls = [];
    await Promise.all([
      sendWire(READ),
      sendWire({ ...READ, query: { page: 2 } })
    ]);
    expect(calls).toHaveLength(2);
  });
  it("已取消的请求不发出去", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      sendWire({ ...READ, signal: controller.signal })
    ).rejects.toThrow(/取消/);
    expect(calls).toHaveLength(0);
  });
  it("HTTP 状态码不在这里判成败，一律交回给 adapter", async () => {
    stubAdapter(config =>
      response(config, {
        status: 500,
        contentType: "text/html",
        body: "<html/>"
      })
    );
    const wire = await sendWire(READ);
    expect(wire.status).toBe(500);
  });
});
