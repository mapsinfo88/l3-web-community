import { describe, expect, it } from "vitest";
import {
  buildCondition,
  buildPalette,
  formatBytes,
  isParsableCondition,
  isValidVariable,
  nodeTypeLabel,
  parseCondition,
  splitIssues,
  validateDiagram,
  xmlByteLength,
  type DiagramFlowInfo,
  type DiagramIssue,
  type DiagramNodeInfo
} from "../config";
const SUPPORTED = [
  "startEvent",
  "userTask",
  "exclusiveGateway",
  "inclusiveGateway",
  "parallelGateway",
  "endEvent"
];
function node(
  id: string,
  type: string,
  extra: Partial<DiagramNodeInfo> = {}
): DiagramNodeInfo {
  return {
    id,
    type,
    outgoing: [],
    incoming: [],
    isStart: type === "startEvent",
    isEnd: type === "endEvent",
    isGateway: type.endsWith("Gateway"),
    isTask: type === "userTask",
    ...extra
  };
}
function flow(
  id: string,
  sourceId: string,
  targetId: string,
  condition?: string
): DiagramFlowInfo {
  return { id, sourceId, targetId, condition };
}
function levels(issues: DiagramIssue[]): string[] {
  return issues.map(issue => issue.level);
}
describe("buildPalette：capabilities 驱动的调色板", () => {
  it("六个内置节点按后端顺序映射为标签、图标与分组", () => {
    const result = buildPalette(SUPPORTED);
    expect(result.unknown).toEqual([]);
    expect(result.entries.map(entry => entry.type)).toEqual(SUPPORTED);
    expect(result.entries[0]).toEqual({
      type: "startEvent",
      label: "开始事件",
      className: "bpmn-icon-start-event-none",
      group: "event"
    });
    expect(result.entries.find(entry => entry.type === "userTask")?.group).toBe(
      "task"
    );
    expect(
      result.entries.find(entry => entry.type === "parallelGateway")?.className
    ).toBe("bpmn-icon-gateway-parallel");
    expect(result.entries.at(-1)?.group).toBe("event");
  });
  it("后端新增但前端没有元数据的节点进 unknown，不生成条目", () => {
    const result = buildPalette([...SUPPORTED, "subProcess", "scriptTask"]);
    expect(result.entries.map(entry => entry.type)).toEqual(SUPPORTED);
    expect(result.unknown).toEqual(["subProcess", "scriptTask"]);
  });
  it("后端清单为空时不报错", () => {
    expect(buildPalette([])).toEqual({ entries: [], unknown: [] });
  });
});
describe("nodeTypeLabel", () => {
  it("已知类型给中文，未知类型原样返回", () => {
    expect(nodeTypeLabel("userTask")).toBe("用户任务");
    expect(nodeTypeLabel("serviceTask")).toBe("serviceTask");
  });
});
describe("条件表达式", () => {
  it("变量名规则与引擎一致：字母/数字/下划线/点，且不能数字开头", () => {
    expect(isValidVariable("days")).toBe(true);
    expect(isValidVariable("order.amount2")).toBe(true);
    expect(isValidVariable("_tmp")).toBe(true);
    expect(isValidVariable("2days")).toBe(false);
    expect(isValidVariable("a-b")).toBe(false);
    expect(isValidVariable("")).toBe(false);
  });
  it("字符串条件生成双引号形态并去掉两侧空白", () => {
    expect(
      buildCondition({
        variable: " result ",
        operator: "==",
        value: " pass ",
        kind: "string"
      })
    ).toBe('${result=="pass"}');
    expect(
      buildCondition({
        variable: "result",
        operator: "!=",
        value: "pass",
        kind: "string"
      })
    ).toBe('${result!="pass"}');
  });
  it("数字条件不带引号，负数与小数都允许", () => {
    expect(
      buildCondition({
        variable: "days",
        operator: "==",
        value: "3",
        kind: "number"
      })
    ).toBe("${days==3}");
    expect(
      buildCondition({
        variable: "amount",
        operator: "!=",
        value: "-1.5",
        kind: "number"
      })
    ).toBe("${amount!=-1.5}");
  });
  it("非法变量、非数字与含双引号的字符串值被拒绝", () => {
    expect(() =>
      buildCondition({
        variable: "2days",
        operator: "==",
        value: "1",
        kind: "number"
      })
    ).toThrow(/变量名/);
    expect(() =>
      buildCondition({
        variable: "days",
        operator: "==",
        value: "三",
        kind: "number"
      })
    ).toThrow(/数字/);
    expect(() =>
      buildCondition({
        variable: "result",
        operator: "==",
        value: 'a"b',
        kind: "string"
      })
    ).toThrow(/双引号/);
  });
  it("解析双引号、单引号与数字三种形态（#{} 定界符等价）", () => {
    expect(parseCondition('${result=="pass"}')).toEqual({
      variable: "result",
      operator: "==",
      value: "pass",
      kind: "string"
    });
    expect(parseCondition("${ result != 'pass' }")).toEqual({
      variable: "result",
      operator: "!=",
      value: "pass",
      kind: "string"
    });
    expect(parseCondition("${days==3}")).toEqual({
      variable: "days",
      operator: "==",
      value: "3",
      kind: "number"
    });
    expect(parseCondition("${amount!=-1.5}")).toEqual({
      variable: "amount",
      operator: "!=",
      value: "-1.5",
      kind: "number"
    });
    expect(parseCondition("#{a==1}")).toEqual({
      variable: "a",
      operator: "==",
      value: "1",
      kind: "number"
    });
  });
  it("引擎不支持的写法解析为 null，空串视为无条件", () => {
    expect(parseCondition("${a && b}")).toBeNull();
    expect(parseCondition("${a + 1 == 2}")).toBeNull();
    expect(parseCondition("${a>1}")).toBeNull();
    expect(isParsableCondition("   ")).toBe(true);
    expect(isParsableCondition("${a==1}")).toBe(true);
    expect(isParsableCondition("#{a==1}")).toBe(true);
    expect(isParsableCondition("${a>1}")).toBe(false);
  });
  it("常量布尔表达式视为合法条件，不报超出引擎范围", () => {
    expect(isParsableCondition("${true}")).toBe(true);
    expect(isParsableCondition("#{true}")).toBe(true);
    expect(isParsableCondition("${false}")).toBe(true);
    expect(isParsableCondition("#{false}")).toBe(true);
    expect(parseCondition("${true}")).toBeNull();
  });
});
describe("字节与展示", () => {
  it("按 UTF-8 计字节，与后端 5MB 上限同一把尺", () => {
    expect(xmlByteLength("abc")).toBe(3);
    expect(xmlByteLength("中文")).toBe(6);
  });
  it("字节格式化", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
describe("validateDiagram：保存前校验", () => {
  it("能力清单外的节点报 error", () => {
    const issues = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f1"] }),
        node("x", "scriptTask", { outgoing: ["f2"] }),
        node("e", "endEvent", { incoming: ["f2", "f1"] })
      ],
      flows: [flow("f1", "s", "e"), flow("f2", "x", "e")],
      supportedNodes: SUPPORTED
    });
    expect(issues.some(issue => issue.message.includes("scriptTask"))).toBe(
      true
    );
    expect(levels(issues)).toContain("error");
  });
  it("缺少开始事件是 error，多个开始事件是 warning；缺结束事件是 warning", () => {
    const missingStart = validateDiagram({
      nodes: [
        node("t", "userTask", { outgoing: ["f"] }),
        node("e", "endEvent")
      ],
      flows: [flow("f", "t", "e")],
      supportedNodes: SUPPORTED
    });
    expect(
      missingStart.find(issue => issue.message.includes("缺少开始事件"))?.level
    ).toBe("error");
    const twoStarts = validateDiagram({
      nodes: [
        node("s1", "startEvent", { outgoing: ["f1"] }),
        node("s2", "startEvent", { outgoing: ["f2"] }),
        node("e", "endEvent")
      ],
      flows: [flow("f1", "s1", "e"), flow("f2", "s2", "e")],
      supportedNodes: SUPPORTED
    });
    expect(
      twoStarts.find(issue => issue.message.includes("个开始事件"))?.level
    ).toBe("warning");
    const noEnd = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f"] }),
        node("t", "userTask")
      ],
      flows: [flow("f", "s", "t")],
      supportedNodes: SUPPORTED
    });
    expect(
      noEnd.find(issue => issue.message.includes("缺少结束事件"))?.level
    ).toBe("warning");
  });
  it("开始/任务/网关没有出口是 error，结束事件没有出口不报", () => {
    const issues = validateDiagram({
      nodes: [
        node("s", "startEvent"),
        node("t", "userTask"),
        node("g", "exclusiveGateway"),
        node("e", "endEvent")
      ],
      flows: [],
      supportedNodes: SUPPORTED
    });
    const noOut = issues.filter(issue =>
      issue.message.includes("没有出口连线")
    );
    expect(noOut.map(issue => issue.level)).toEqual([
      "error",
      "error",
      "error"
    ]);
  });
  it("用户任务多条出口只走第一条 → warning", () => {
    const issues = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f1"] }),
        node("t", "userTask", { outgoing: ["f2", "f3"] }),
        node("e", "endEvent")
      ],
      flows: [flow("f1", "s", "t"), flow("f2", "t", "e"), flow("f3", "t", "e")],
      supportedNodes: SUPPORTED
    });
    expect(
      issues.find(issue => issue.message.includes("只走第一条"))?.level
    ).toBe("warning");
  });
  it("排他网关每条出口必须带条件或是默认流", () => {
    const nodes = [
      node("s", "startEvent", { outgoing: ["f1"] }),
      node("g", "exclusiveGateway", {
        outgoing: ["f2", "f3"],
        defaultFlowId: "f3"
      }),
      node("a", "userTask"),
      node("b", "userTask"),
      node("e", "endEvent")
    ];
    const flows = [
      flow("f1", "s", "g"),
      flow("f2", "g", "a"),
      flow("f3", "g", "b")
    ];
    const noCondition = validateDiagram({
      nodes,
      flows,
      supportedNodes: SUPPORTED
    });
    expect(
      noCondition.find(issue =>
        issue.message.includes("既没有条件也不是默认流")
      )?.level
    ).toBe("error");
    const withDefault = validateDiagram({
      nodes,
      flows: [
        flow("f1", "s", "g"),
        flow("f2", "g", "a", '${ok=="1"}'),
        flow("f3", "g", "b")
      ],
      supportedNodes: SUPPORTED
    });
    expect(
      withDefault.some(issue =>
        issue.message.includes("既没有条件也不是默认流")
      )
    ).toBe(false);
  });
  it("条件超出引擎语法报 error", () => {
    const issues = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f1"] }),
        node("g", "exclusiveGateway", { outgoing: ["f2", "f3"] }),
        node("a", "userTask"),
        node("b", "userTask")
      ],
      flows: [
        flow("f1", "s", "g"),
        flow("f2", "g", "a", "${a && b}"),
        flow("f3", "g", "b", '${ok=="1"}')
      ],
      supportedNodes: SUPPORTED
    });
    expect(
      issues.find(issue => issue.message.includes("超出引擎支持范围"))?.level
    ).toBe("error");
  });
  it("并行网关不检查分支条件；两个以上 fork 报单层并行 warning", () => {
    const single = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f1"] }),
        node("g", "parallelGateway", { outgoing: ["f2", "f3"] }),
        node("a", "userTask"),
        node("b", "userTask")
      ],
      flows: [flow("f1", "s", "g"), flow("f2", "g", "a"), flow("f3", "g", "b")],
      supportedNodes: SUPPORTED
    });
    expect(single.some(issue => issue.message.includes("默认流"))).toBe(false);
    expect(single.some(issue => issue.message.includes("单层并行"))).toBe(
      false
    );
    const nested = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f1"] }),
        node("g1", "parallelGateway", { outgoing: ["f2", "f3"] }),
        node("g2", "inclusiveGateway", {
          outgoing: ["f4", "f5"],
          defaultFlowId: "f5"
        }),
        node("a", "userTask"),
        node("b", "userTask")
      ],
      flows: [
        flow("f1", "s", "g1"),
        flow("f2", "g1", "g2"),
        flow("f3", "g1", "b"),
        flow("f4", "g2", "a", '${ok=="1"}'),
        flow("f5", "g2", "b")
      ],
      supportedNodes: SUPPORTED
    });
    expect(
      nested.find(issue => issue.message.includes("只支持单层并行"))?.level
    ).toBe("warning");
  });
  it("包容网关的分支也要有条件或默认流", () => {
    const issues = validateDiagram({
      nodes: [
        node("s", "startEvent", { outgoing: ["f1"] }),
        node("g", "inclusiveGateway", { outgoing: ["f2", "f3"] }),
        node("a", "userTask"),
        node("b", "userTask")
      ],
      flows: [flow("f1", "s", "g"), flow("f2", "g", "a"), flow("f3", "g", "b")],
      supportedNodes: SUPPORTED
    });
    expect(
      issues.filter(issue => issue.message.includes("既没有条件也不是默认流"))
    ).toHaveLength(2);
  });
});
describe("splitIssues", () => {
  it("按级别拆分", () => {
    const issues: DiagramIssue[] = [
      { level: "error", message: "e1" },
      { level: "warning", message: "w1" },
      { level: "error", message: "e2" }
    ];
    expect(splitIssues(issues)).toEqual({
      errors: [
        { level: "error", message: "e1" },
        { level: "error", message: "e2" }
      ],
      warnings: [{ level: "warning", message: "w1" }]
    });
  });
});
