import { describe, expect, it } from "vitest";
import {
  TASK_COLUMNS,
  arrangerText,
  arrangerTip,
  cellText,
  routeCellText,
  sendText,
  taskDateText,
  taskManText,
  taskTableEmptyText,
  taskTypeText
} from "../config";
describe("巡检任务列配置", () => {
  const LEGACY_LABELS = [
    "",
    "计划安排人员",
    "巡检人员",
    "巡检类型",
    "执行时间",
    "计划开始时间",
    "计划结束时间",
    "计划安排时间",
    "巡检区域/线路",
    "是否分配",
    "任务状态",
    "完成情况",
    "未完成原因"
  ];
  it("前 13 列表头逐字对齐 routingTask.jsp（含多选列）", () => {
    expect(
      TASK_COLUMNS.slice(0, LEGACY_LABELS.length).map(c => c.label)
    ).toEqual(LEGACY_LABELS);
  });
  it("末尾追加超时两列（截止时间 / 超时），不挤占老列", () => {
    expect(TASK_COLUMNS.slice(LEGACY_LABELS.length).map(c => c.label)).toEqual([
      "截止时间",
      "超时"
    ]);
  });
  it("多选列固定在左侧，其余列不固定", () => {
    expect(TASK_COLUMNS[0].kind).toBe("selection");
    expect(TASK_COLUMNS[0].fixed).toBe("left");
    for (const col of TASK_COLUMNS.slice(1)) {
      expect(col.fixed).toBeUndefined();
    }
  });
  it("巡检人员列绑定 routingManName（姓名），不是存 ID 的 routingMan", () => {
    const col = TASK_COLUMNS.find(c => c.label === "巡检人员");
    expect(col?.kind).toBe("man");
    expect(col?.prop).toBe("routingManName");
  });
  it("计划安排人员列用 arranger（流程发起人），不与巡检人员共用数据源", () => {
    const col = TASK_COLUMNS.find(c => c.label === "计划安排人员");
    expect(col?.kind).toBe("arranger");
    expect(col?.prop).toBeUndefined();
  });
});
describe("巡检任务列文案", () => {
  it("巡检类型用老任务页文案「3天计划 / 5天计划」", () => {
    expect(taskTypeText("R_3")).toBe("3天计划");
    expect(taskTypeText("R_5")).toBe("5天计划");
    expect(taskTypeText(null)).toBe("—");
  });
  it("是否分配只认 Is_Send=1 为「是」，其余（含 null）都是「否」", () => {
    expect(sendText(1)).toBe("是");
    expect(sendText("1")).toBe("是");
    expect(sendText(0)).toBe("否");
    expect(sendText(null)).toBe("否");
    expect(sendText(undefined)).toBe("否");
  });
  it("日期只取 yyyy-MM-dd，带时间是后端格式化的串也照样截断", () => {
    expect(taskDateText("2026-11-06")).toBe("2026-11-06");
    expect(taskDateText("2026-11-06 00:00:00")).toBe("2026-11-06");
    expect(taskDateText(null)).toBe("—");
    expect(taskDateText("")).toBe("—");
  });
  it("空单元格统一「—」，别留白（留白和漏渲染分不清）", () => {
    expect(cellText(null)).toBe("—");
    expect(cellText(undefined)).toBe("—");
    expect(cellText("   ")).toBe("—");
    expect(cellText(" 已审批 ")).toBe("已审批");
  });
  it("巡检区域/线路：区域优先、无区域回落线路、都有则并列", () => {
    expect(
      routeCellText({ routingArea: "鲁谷东", routingLine: "公园附近巡检" })
    ).toBe("鲁谷东 / 公园附近巡检");
    expect(
      routeCellText({ routingArea: null, routingLine: "公园附近巡检" })
    ).toBe("公园附近巡检");
    expect(
      routeCellText({ routingArea: "   ", routingLine: "测试下巡检流程" })
    ).toBe("测试下巡检流程");
    expect(routeCellText({ routingArea: "鲁谷东", routingLine: null })).toBe(
      "鲁谷东"
    );
    expect(routeCellText({ routingArea: null, routingLine: null })).toBe("—");
    expect(routeCellText({})).toBe("—");
  });
  it("巡检人未派工显示「—」而不是「未分配」死字", () => {
    expect(taskManText("高嵩")).toBe("高嵩");
    expect(taskManText(null)).toBe("—");
    expect(taskManText("  ")).toBe("—");
  });
  it("空态区分「筛没了」与「真没有」", () => {
    expect(taskTableEmptyText({ routingMan: "" })).toContain("计划走完");
    expect(taskTableEmptyText({ routingMan: "u-1" })).toContain("巡检人员");
  });
  it("计划安排人员：姓名优先、账号兜底、都没有给「—」", () => {
    expect(arrangerText({ planManName: "吕宁", planMan: "lvning" })).toBe(
      "吕宁"
    );
    expect(arrangerText({ planManName: null, planMan: "wangbo" })).toBe(
      "wangbo"
    );
    expect(arrangerText({ planManName: null, planMan: null })).toBe("—");
    expect(arrangerText({ planManName: "  ", planMan: "" })).toBe("—");
  });
  it("计划安排人员悬浮显示「姓名（账号）」，缺失时说明原因", () => {
    expect(arrangerTip({ planManName: "吕宁", planMan: "lvning" })).toBe(
      "吕宁（lvning）"
    );
    expect(arrangerTip({ planManName: "吕宁", planMan: null })).toBe("吕宁");
    expect(arrangerTip({ planManName: null, planMan: null })).toContain(
      "无流程记录"
    );
  });
});
