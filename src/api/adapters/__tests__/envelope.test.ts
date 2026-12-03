import { describe, expect, it } from "vitest";
import {
  classify,
  interpret,
  isFailure,
  type WireResponse,
  type WireShape
} from "../envelope";
import {
  contractOperationIds,
  contractOperations,
  fixtureCases
} from "./fixtures";
const NON_DATA_SHAPES: WireShape[] = ["html", "empty", "text", "parse_failed"];
describe("golden fixture：逐条复现老 wire 形态", () => {
  it.each(fixtureCases.map(item => [item.id, item] as const))(
    "%s",
    (_id, item) => {
      expect(classify(item.response).shape).toBe(item.expect.shape);
      const outcome = interpret(item.response);
      if (item.expect.outcome === "ok") {
        expect(outcome.ok).toBe(true);
      } else {
        expect(outcome.ok).toBe(false);
        if (isFailure(outcome))
          expect(outcome.kind).toBe(item.expect.outcome.slice(5));
      }
      if (item.expect.message !== undefined) {
        expect(outcome.message).toBe(item.expect.message);
      }
      if (item.expect.noData !== undefined && outcome.ok) {
        expect(outcome.noData).toBe(item.expect.noData);
      }
    }
  );
  it("样本覆盖每一种分类分支", () => {
    const covered = new Set(fixtureCases.map(item => item.expect.shape));
    for (const shape of [
      "code_envelope",
      "json_text",
      "bare_json",
      "html",
      "empty",
      "text",
      "parse_failed"
    ] as WireShape[]) {
      expect(covered, `缺少 ${shape} 的样本`).contains(shape);
    }
  });
  it("绝不把非数据形态解释成成功", () => {
    for (const item of fixtureCases) {
      if (!NON_DATA_SHAPES.includes(item.expect.shape)) continue;
      expect(interpret(item.response).ok, `${item.id} 被判成成功了`).toBe(
        false
      );
    }
  });
  it("每条样本都有可核对的证据；source-verified 必须给到行号", () => {
    for (const item of fixtureCases) {
      expect(item.evidence, `${item.id} 缺证据`).toMatch(
        /^src\/(main|webapp)\//
      );
      if (item.origin === "source-verified") {
        expect(item.evidence, `${item.id} 声称源码核实但没写行号`).toMatch(
          /^src\/.+:\d+(-\d+)?($|\s)/
        );
      }
    }
  });
  it("样本引用的 opId 必须是契约里真实存在的操作", () => {
    for (const item of fixtureCases) {
      if (!item.opId) continue;
      expect(
        contractOperationIds.has(item.opId),
        `${item.id} 引用了契约外的 opId ${item.opId}`
      ).toBe(true);
    }
  });
  it("契约不再声明 200 + 跳转脚本的失效形态（P0-2），失效统一走 401", () => {
    const scripts: string[] = [];
    let declared401 = 0;
    for (const op of contractOperations()) {
      for (const [status, response] of Object.entries<any>(
        op.responses ?? {}
      )) {
        if (status === "401") declared401 += 1;
        for (const example of Object.values<any>(
          response?.content?.["text/html"]?.examples ?? {}
        )) {
          if (String(example?.value ?? "").includes("<script>")) {
            scripts.push(`${op.operationId} ${status}`);
          }
        }
      }
    }
    expect(scripts, "契约里仍有跳转脚本样例").toEqual([]);
    expect(declared401, "契约应声明 401 失效形态").toBeGreaterThan(0);
  });
});
describe("interpret 的额外分支", () => {
  const wire = (
    body: string,
    contentType = "application/json;charset=UTF-8",
    status = 200
  ): WireResponse => ({
    url: "/vdms/monnitor/x.do",
    status,
    contentType,
    body
  });
  it("同一个 code 包络，text/html 也按包络解释", () => {
    const outcome = interpret<{
      state: string;
    }>(
      wire(
        '{"code":0,"msg":"","data":{"state":"A"}}',
        "text/html;charset=UTF-8"
      )
    );
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.shape).toBe("json_text");
      expect(outcome.data).toEqual({ state: "A" });
    }
  });
  it("期望数组却给了对象时判解析失败，而不是硬塞空数组", () => {
    expect(interpret(wire('{"code":0,"msg":"","data":1}'), "array").ok).toBe(
      false
    );
    const listOutcome = interpret(
      wire('{"code":0,"msg":"","data":[]}'),
      "array"
    );
    expect(listOutcome.ok).toBe(true);
    if (listOutcome.ok) expect(listOutcome.data).toEqual([]);
  });
  it("result=fail 即使包在 200 里也是业务失败", () => {
    const outcome = interpret(wire('{"result":"fail","message":"没权限"}'));
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("business");
      expect(outcome.message).toBe("没权限");
    }
  });
  it("同一个接口里数组与 fail 包络并存：数组成功、包络按原话失败", () => {
    const list = interpret<
      {
        taskId: string;
      }[]
    >(
      wire('[{"taskId":"t-1","tableName":"RoutingTask","detail":"高嵩"}]'),
      "array"
    );
    expect(list.ok).toBe(true);
    if (list.ok) expect(list.data.map(t => t.taskId)).toEqual(["t-1"]);
    const empty = interpret<unknown[]>(wire("[]"), "array");
    expect(empty.ok).toBe(true);
    if (empty.ok) {
      expect(empty.data).toEqual([]);
      expect(empty.noData).toBe(false);
    }
    const broken = interpret<unknown>(
      wire(
        '{"result":"fail","message":"待办查询失败（流程引擎不可用）：连接 8186 超时"}'
      ),
      "array"
    );
    expect(broken.ok).toBe(false);
    if (isFailure(broken)) {
      expect(broken.kind).toBe("business");
      expect(broken.message).toContain("连接 8186 超时");
    }
  });
  it("401 与 403 分开：前者是会话失效，后者是无权访问", () => {
    const auth = interpret(wire("", "", 401));
    const denied = interpret(wire("", "", 403));
    expect(isFailure(auth) && auth.kind).toBe("auth");
    expect(isFailure(denied) && denied.kind).toBe("permission");
  });
  it("403 有包络 msg 时用后端的说法（写鉴权会点名是哪个模块）", () => {
    const denied = interpret(
      wire(
        '{"code":1,"msg":"当前账号未被授权该模块（DISPATCH），无法执行该操作。","data":null}',
        "application/json;charset=UTF-8",
        403
      )
    );
    expect(isFailure(denied) && denied.kind).toBe("permission");
    if (isFailure(denied)) expect(denied.message).toContain("未被授权该模块");
    const bare = interpret(wire("", "text/html", 403));
    if (isFailure(bare)) expect(bare.message).toBe("当前账号无权访问该数据");
  });
  it("空 body 不算成功", () => {
    const outcome = interpret(wire(""));
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("empty");
      expect(outcome.raw).toBeUndefined();
    }
  });
  it("声明 expect:text 时，纯文本就是结果本身", () => {
    const saved = interpret(
      wire("修改成功", "text/plain;charset=UTF-8"),
      "text"
    );
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.data).toBe("修改成功");
    const judgment = interpret(wire("-1", "text/plain;charset=UTF-8"), "text");
    expect(judgment.ok).toBe(true);
    if (judgment.ok) expect(judgment.data).toBe("-1");
  });
  it("没声明 text 期望时，纯文本仍然是解析失败（不让页面悄悄拿到字符串）", () => {
    const outcome = interpret(wire("修改成功", "text/plain;charset=UTF-8"));
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("parse");
      expect(outcome.raw).toBe("修改成功");
    }
  });
  it("网关 404 说清是域未交付，而不是笼统的请求失败", () => {
    const mapped = interpret(
      wire(
        '{"code":1,"msg":"NOT_FOUND: /vdms/kpi/x","data":null}',
        "application/json",
        404
      )
    );
    expect(isFailure(mapped) && mapped.kind).toBe("http");
    expect(mapped.message).toBe("网关 404：NOT_FOUND: /vdms/kpi/x");
    const bare = interpret(wire("", "", 404));
    expect(bare.message).toBe("网关 404：该接口域尚未交付");
  });
  it("5xx 不再甩技术码，而是说清是数据源没有表或没有数据", () => {
    const blank = interpret(wire("", "", 500));
    expect(isFailure(blank)).toBe(true);
    if (isFailure(blank)) {
      expect(blank.kind).toBe("datastore");
      expect(blank.status).toBe(500);
      expect(blank.message).toContain("数据源未就绪");
      expect(blank.message).not.toContain("HTTP 500");
    }
    const spring = interpret(
      wire(
        '{"timestamp":"2026-12-03T07:00:00.000+00:00","status":500,"error":"Internal Server Error","path":"/vdms/event/listPage"}',
        "application/json",
        500
      )
    );
    expect(spring.message).toBe(blank.message);
  });
  it("响应体里带缺表信息时，归到数据源未就绪", () => {
    const outcome = interpret(
      wire(
        `{"code":1,"msg":"### Error querying database. Cause: java.sql.SQLSyntaxErrorException: Table 'l3_demo.event' doesn't exist"}`,
        "application/json",
        500
      )
    );
    expect(isFailure(outcome) && outcome.kind).toBe("datastore");
    expect(outcome.message).toBe("这部分数据暂未导入");
  });
  it("200 信封里夹带 SQL 原文时，不把 SQL 当业务提示显示", () => {
    const outcome = interpret(
      wire(
        JSON.stringify({
          code: 1,
          msg: "PreparedStatementCallback; bad SQL grammar [select Event_ID eventId from event where 1=1]",
          data: { dataList: [], total: 0 }
        }),
        "application/json",
        200
      ),
      "object"
    );
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("datastore");
      expect(outcome.message).toContain("数据源未就绪");
      expect(outcome.message).not.toContain("select");
    }
  });
  it("普通业务失败原因照旧显示", () => {
    const outcome = interpret(
      wire(
        '{"code":1,"msg":"该计划已提交，不能重复提交","data":null}',
        "application/json",
        200
      ),
      "object"
    );
    expect(isFailure(outcome) && outcome.message).toBe(
      "该计划已提交，不能重复提交"
    );
  });
});
