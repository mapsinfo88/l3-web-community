import { describe, expect, it } from "vitest";
import { interpret, type WireResponse } from "../envelope";
import { toStateView, loadingView } from "../uiState";
const wire = (
  body: string,
  overrides: Partial<WireResponse> = {}
): WireResponse => ({
  url: "/vdms/monnitor/selectMonitorAll.do",
  status: 200,
  contentType: "application/json;charset=UTF-8",
  body,
  ...overrides
});
describe("Outcome → 界面态（FE-BASE-08）", () => {
  it("code:0 且 data:null 是空态，不是错误", () => {
    const view = toStateView(
      interpret(wire('{"code":0,"msg":"","data":null}')),
      true
    );
    expect(view.state).toBe("empty");
    expect(view.message).toBe("暂无数据");
  });
  it("code:0 且 data:[] 也是空态", () => {
    const view = toStateView(
      interpret(wire('{"code":0,"msg":"","data":[]}')),
      true
    );
    expect(view.state).toBe("empty");
  });
  it("有数据就是 ready", () => {
    const view = toStateView(
      interpret(wire('{"code":0,"msg":"","data":[{"code":"SC001"}]}')),
      false
    );
    expect(view.state).toBe("ready");
  });
  it("业务失败是错误并且可重试", () => {
    const view = toStateView(
      interpret(wire('{"code":1,"msg":"查询失败","data":null}'))
    );
    expect(view.state).toBe("error");
    expect(view.message).toBe("查询失败");
    expect(view.retryable).toBe(true);
  });
  it("凭证失效走 auth，不在页面里再给重试", () => {
    const view = toStateView(
      interpret(
        wire('{"code":1,"msg":"未登录或会话已过期","data":null}', {
          status: 401
        })
      )
    );
    expect(view.state).toBe("auth");
    expect(view.retryable).toBe(false);
  });
  it("403 走 denied 而不是错误", () => {
    const view = toStateView(
      interpret(wire('{"code":0,"msg":"","data":[]}', { status: 403 }))
    );
    expect(view.state).toBe("denied");
    expect(view.retryable).toBe(false);
  });
  it("主动取消不算失败", () => {
    const view = toStateView({
      ok: false,
      kind: "canceled",
      message: "请求已取消",
      shape: "transport",
      status: 0
    });
    expect(view.state).toBe("canceled");
  });
  it("JSON 解析失败算错误", () => {
    const view = toStateView(interpret(wire("{not-json")));
    expect(view.state).toBe("error");
    expect(view.retryable).toBe(true);
  });
  it("loading 态不带文案分支", () => {
    expect(loadingView().state).toBe("loading");
  });
});
