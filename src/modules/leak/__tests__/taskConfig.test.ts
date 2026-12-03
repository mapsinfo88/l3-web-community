import { describe, expect, it } from "vitest";
import { LEAK_TASK_COLUMNS, leakSendText, leakTaskEmptyText } from "../config";
describe("任务管理列定义", () => {
  const LEGACY_LABELS = [
    "",
    "计划安排人员",
    "测漏人员",
    "月份",
    "计划开始时间",
    "计划结束时间",
    "测漏对象",
    "测漏内容",
    "测漏区域/线路",
    "是否分配",
    "任务状态",
    "完成情况",
    "未完成原因"
  ];
  it("前 13 列标题与顺序逐列对齐老 leakTask.jsp", () => {
    expect(
      LEAK_TASK_COLUMNS.slice(0, LEGACY_LABELS.length).map(c => c.label)
    ).toEqual(LEGACY_LABELS);
  });
  it("末尾追加超时两列（截止时间 / 超时），不挤占老列", () => {
    expect(
      LEAK_TASK_COLUMNS.slice(LEGACY_LABELS.length).map(c => c.label)
    ).toEqual(["截止时间", "超时"]);
  });
  it("列 kind 认得全：多选/月份/人员/区域/是否分配/任务状态/超时", () => {
    const kinds = new Set(LEAK_TASK_COLUMNS.map(c => c.kind));
    for (const k of [
      "selection",
      "month",
      "man",
      "area",
      "send",
      "status",
      "delay"
    ] as const) {
      expect(kinds.has(k), `缺少 kind=${k}`).toBe(true);
    }
  });
  it("「完成情况」绑 finishRatie（老库存带百分号串，不做数值化）", () => {
    const col = LEAK_TASK_COLUMNS.find(c => c.label === "完成情况");
    expect(col?.prop).toBe("finishRatie");
  });
  it("「未完成原因」绑 undoneReason，且开溢出提示（内容长短不一）", () => {
    const col = LEAK_TASK_COLUMNS.find(c => c.label === "未完成原因");
    expect(col?.prop).toBe("undoneReason");
    expect(col?.showOverflowTooltip).toBe(true);
  });
});
describe("是否分配", () => {
  it("只认 Is_Send=1 为「是」，0 / null / 其它都是「否」", () => {
    expect(leakSendText(1)).toBe("是");
    expect(leakSendText("1")).toBe("是");
    expect(leakSendText(0)).toBe("否");
    expect(leakSendText(null)).toBe("否");
    expect(leakSendText(undefined)).toBe("否");
    expect(leakSendText(2)).toBe("否");
  });
});
describe("任务管理空态", () => {
  it("带筛选时提示「筛没了」，不带筛选时提示还没生成任务单", () => {
    expect(leakTaskEmptyText({ leakMan: "张三" })).toContain("该测漏人员");
    expect(leakTaskEmptyText({ leakMan: "" })).toContain("生成任务单");
    expect(leakTaskEmptyText({ leakMan: "  " })).toContain("生成任务单");
  });
});
