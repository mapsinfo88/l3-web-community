import { describe, expect, it } from "vitest";
import { registeredOperations } from "@/api/adapters/policy";
import { contractOperationIds } from "@/api/adapters/__tests__/fixtures";
import { FLOW_DOMAINS, type FlowAction } from "../config";
import {
  APPROVE_DECISIONS,
  buildActionForm,
  judgmentResult,
  manParamOf,
  requiredInputs,
  textResult,
  type ActionInputs
} from "../actions";
const leak: ActionInputs = {
  planId: "LP001",
  taskRowId: "LT001",
  flowTaskId: "GT001",
  man: "zhangsan",
  approveReason: "同意施工",
  isSubmit: "3"
};
const routing: ActionInputs = {
  planId: "RP001",
  taskRowId: "RT001",
  flowTaskId: "GT002",
  man: "lijj",
  approveReason: "退回补充",
  isSubmit: "4"
};
function action(domain: keyof typeof FLOW_DOMAINS, label: string): FlowAction {
  const found = FLOW_DOMAINS[domain].actions.find(a => a.label === label);
  if (!found) throw new Error(`${domain} 没有动作「${label}」`);
  return found;
}
describe("流程动作拼串：逐字复现老 JS", () => {
  it("测漏提交只带一条 JSON 参数，条目键是 leakPlanId + taskId", () => {
    const form = buildActionForm(
      action("leak", "提交进入审批"),
      "leakPlanId",
      leak
    );
    expect(form).toEqual({
      leakPlanIdTaskIdJson: '[{"leakPlanId":"LP001","taskId":"GT001"}]'
    });
  });
  it("测漏派工用的是另一条参数名，按接口原样", () => {
    const form = buildActionForm(
      action("leak", "派工到人"),
      "leakPlanId",
      leak
    );
    expect(form).toEqual({
      leakPlanIdleakTaskIdGzlTaskIdJson:
        '[{"leakPlanId":"LP001","leakTaskId":"LT001","taskId":"GT001"}]',
      leakManId: "zhangsan"
    });
  });
  it("批量动作按勾选顺序拼多条，条目键仍是老结构（L2）", () => {
    const second: ActionInputs = {
      ...leak,
      planId: "LP002",
      flowTaskId: "GT002"
    };
    const form = buildActionForm(
      action("leak", "提交进入审批"),
      "leakPlanId",
      leak,
      [leak, second]
    );
    expect(form).toEqual({
      leakPlanIdTaskIdJson:
        '[{"leakPlanId":"LP001","taskId":"GT001"},{"leakPlanId":"LP002","taskId":"GT002"}]'
    });
    expect(
      buildActionForm(action("leak", "提交进入审批"), "leakPlanId", leak)
        .leakPlanIdTaskIdJson
    ).toBe('[{"leakPlanId":"LP001","taskId":"GT001"}]');
    expect(
      buildActionForm(action("leak", "提交进入审批"), "leakPlanId", leak, [])
        .leakPlanIdTaskIdJson
    ).toBe('[{"leakPlanId":"LP001","taskId":"GT001"}]');
  });
  it("设备派工参数名是大写 E 的那条，不是契约里的派生残留", () => {
    const form = buildActionForm(action("equip", "派工到人"), "equipPlanId", {
      ...leak,
      planId: "EP001",
      taskRowId: "ET001",
      man: "wangm"
    });
    expect(Object.keys(form)).toEqual([
      "equipPlanIdEquipTaskIdGzlTaskIdJson",
      "equipManId"
    ]);
  });
  it("审批比提交多两条：isSubmit 与 approveReason", () => {
    const form = buildActionForm(
      action("routing", "审批（同意/退回）"),
      "routingPlanId",
      routing
    );
    expect(form).toEqual({
      routingPlanIdTaskIdJson: '[{"routingPlanId":"RP001","taskId":"GT002"}]',
      approveReason: "退回补充",
      isSubmit: "4"
    });
  });
  it("生成任务单不发 JSON，直接两个平铺参数", () => {
    expect(
      buildActionForm(action("leak", "由计划生成任务单"), "leakPlanId", leak)
    ).toEqual({ leakPlanId: "LP001", taskId: "GT001" });
  });
  it("巡检派工的动词是 Assign，人参数是 routingMan", () => {
    const assign = action("routing", "派工到人");
    expect(assign.opId).toBe("routing.go2RoutingTaskAssign");
    expect(manParamOf(assign, "routingPlanId")).toBe("routingMan");
  });
  it("缺哪些输入由动作自己算出来，页面不用逐条硬编码", () => {
    expect(requiredInputs(action("leak", "派工到人"), "leakPlanId")).toEqual(
      expect.arrayContaining(["planId", "taskRowId", "flowTaskId", "man"])
    );
    expect(
      requiredInputs(action("leak", "提交进入审批"), "leakPlanId")
    ).toEqual(["planId", "flowTaskId"]);
  });
  it("审批结论只给 3/4，不给能填出非法状态的下拉", () => {
    expect(APPROVE_DECISIONS.map(d => d.value)).toEqual(["3", "4"]);
  });
});
describe("纯文本结果判定", () => {
  it("保存类接口认那两句原话，其余一律算未确认", () => {
    expect(textResult("修改成功")).toEqual({
      state: "success",
      text: "修改成功"
    });
    expect(textResult("修改失败")).toEqual({
      state: "failed",
      text: "修改失败"
    });
    expect(textResult('{"code":1,"msg":"NOT_FOUND: /leak"}').state).toBe(
      "unknown"
    );
    expect(textResult("").state).toBe("unknown");
  });
  it("流程节点判定只认 1/-1", () => {
    expect(judgmentResult("1").state).toBe("own");
    expect(judgmentResult("-1").state).toBe("none");
    expect(judgmentResult("<html>").state).toBe("unknown");
  });
});
describe("三域配置与契约/请求策略对齐", () => {
  const domains = Object.values(FLOW_DOMAINS);
  it("每条动作的 opId 都在契约里，且已登记请求策略", () => {
    const registered = new Set(registeredOperations());
    for (const domain of domains) {
      expect(domain.actions).toHaveLength(5);
      for (const a of domain.actions) {
        expect(contractOperationIds.has(a.opId), `${a.opId} 不在契约里`).toBe(
          true
        );
        expect(registered.has(a.opId), `${a.opId} 未登记策略`).toBe(true);
      }
    }
  });
  it("动作的 path 与 opId 前缀自洽（域名就是第一段）", () => {
    for (const domain of domains) {
      for (const a of domain.actions) {
        expect(a.path.startsWith(`/${domain.key}/`)).toBe(true);
      }
    }
  });
  it("表单字段里没有重复，且计划主键不在可编辑字段里", () => {
    for (const domain of domains) {
      const keys = domain.fields.map(f => f.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys).not.toContain(domain.planIdParam);
      expect(keys).toContain("mapScope");
    }
  });
  it("取人来源的无入参接口不声明 param，有入参的都声明", () => {
    for (const domain of domains) {
      for (const source of domain.people.sources) {
        if (source.param === undefined) continue;
        expect(source.param.length).toBeGreaterThan(0);
      }
      expect(domain.people.sources.length).toBeGreaterThan(0);
    }
  });
});
