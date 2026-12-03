import { describe, expect, it } from "vitest";
import {
  ACTION_META,
  APPROVE_DECISIONS,
  APPROVE_META,
  availableActions,
  canApprove,
  flowText,
  statusLabel,
  statusTagType,
  taskProgress
} from "../status";
import {
  emptySummary,
  normalizePage,
  normalizeTimeline,
  routingTypeLabel,
  toUpdateForm
} from "../types";
import {
  PLAN_COLUMNS,
  PLAN_COLUMNS_TOTAL_WIDTH,
  planColumnsForWidth,
  planTableEmptyText,
  planDateText,
  planTypeText,
  approveIconOf,
  execStatusText,
  execStatusView,
  routeGapText,
  routeLabel,
  routeToneOf
} from "../config";
import { statusMetaOf } from "@/shared/workbench/status-registry";
describe("routing plan status machine", () => {
  it("草稿可保存/提交/删除，不能生成任务单", () => {
    expect(availableActions("draft").sort()).toEqual(
      ["delete", "save", "submit"].sort()
    );
  });
  it("待审批不给任何动作：待办在审批人手上，发起人删不掉也批不了", () => {
    expect(availableActions("pending")).toEqual([]);
    expect(availableActions("pending")).not.toContain("delete");
    expect(availableActions("pending")).not.toContain("approve");
  });
  it("已通过只能生成任务单", () => {
    expect(availableActions("approved")).toEqual(["generateTask"]);
  });
  it("已生成任务单是只读态，没有任何动作", () => {
    expect(availableActions("generated")).toEqual([]);
  });
  it("已驳回可以改后重新提交", () => {
    expect(availableActions("rejected").sort()).toEqual(
      ["delete", "save", "submit"].sort()
    );
  });
  it("未知状态不给任何动作（宁可不给，也不要给一个注定失败的动作）", () => {
    expect(availableActions("unknown")).toEqual([]);
    expect(availableActions(undefined)).toEqual([]);
  });
  it("动作矩阵里没有派工与审批：那两条属 R2/R3", () => {
    const keys = Object.keys(ACTION_META);
    expect(keys).not.toContain("assign");
    expect(keys).not.toContain("approve");
  });
  it("审批 meta 单列，不污染计划页的动作矩阵（R2 后仍成立）", () => {
    expect(APPROVE_META.label).toBe("审批");
    expect(APPROVE_DECISIONS.map(d => d.value)).toEqual(["3", "4"]);
    expect(availableActions("pending")).toEqual([]);
  });
  it("审批只对 pending 开放", () => {
    expect(canApprove("pending")).toBe(true);
    for (const s of ["draft", "approved", "generated", "rejected", "unknown"])
      expect(canApprove(s), s).toBe(false);
    expect(canApprove(null)).toBe(false);
  });
  it("状态文案与标签色", () => {
    expect(statusLabel("generated")).toBe("已生成任务");
    expect(statusTagType("rejected")).toBe("danger");
    expect(statusLabel("nope")).toBe("状态未知");
  });
});
describe("routing plan 展示口径", () => {
  it("任务单进展：0 条显示破折号，不显示 0/0", () => {
    expect(taskProgress({ taskCount: 0, taskDoneCount: 0 })).toBe("—");
    expect(taskProgress({ taskCount: 5, taskDoneCount: 3 })).toBe("3/5");
  });
  it("流程列：优先节点名，其次提示，最后区分已结束/未推流程", () => {
    expect(flowText({ flowTaskName: "审批巡检计划", flowTaskId: "t1" })).toBe(
      "审批巡检计划"
    );
    expect(flowText({ flowTaskId: "t1" })).toBe("待办（节点名缺失）");
    expect(flowText({ processId: "PI-1" })).toBe("流程已结束");
    expect(flowText({})).toBe("未推流程");
  });
  it("巡检类型只认 R_3 / R_5", () => {
    expect(routingTypeLabel("R_3")).toBe("3 天巡检");
    expect(routingTypeLabel("R_5")).toBe("5 天巡检");
    expect(routingTypeLabel(null)).toBe("—");
  });
});
describe("routing plan 列表配置（0.7.9 拆分）", () => {
  const noFilter = {
    planMonth: "" as const,
    routingMan: "",
    routingType: "",
    status: "",
    keyword: "  "
  };
  it("空态区分「筛没了」与「真没有」", () => {
    expect(planTableEmptyText(noFilter)).toBe(
      "库里还没有巡检计划：新建计划后走「提交 → 审批 → 生成任务单」"
    );
    for (const filtered of [
      { ...noFilter, planMonth: 11 as const },
      { ...noFilter, routingMan: "高嵩" },
      { ...noFilter, routingType: "R_5" },
      { ...noFilter, status: "pending" },
      { ...noFilter, keyword: "p1" }
    ]) {
      expect(planTableEmptyText(filtered)).toBe(
        "当前筛选条件下没有计划：调整巡检人员后重试"
      );
    }
  });
  it("列定义：多选/巡检人员/类型/起止/管理时间/是否审批/路线/意见/执行状态/生成任务单/操作", () => {
    expect(PLAN_COLUMNS.map(c => c.key)).toEqual([
      "select",
      "routingMan",
      "routingType",
      "planBeginTime",
      "planEndTime",
      "createTime",
      "approve",
      "routingLine",
      "approveReason",
      "execStatus",
      "genTask",
      "ops"
    ]);
    expect(PLAN_COLUMNS.at(-1)?.fixed).toBe("right");
    expect(PLAN_COLUMNS[0]?.fixed).toBe("left");
    expect(PLAN_COLUMNS.find(c => c.key === "createTime")?.label).toBe(
      "计划安排时间"
    );
    expect(PLAN_COLUMNS.find(c => c.key === "ops")?.kind).toBe("ops");
  });
  it("列宽合计不超过容器基准 1390，否则右侧固定列会压住执行状态", () => {
    const total = PLAN_COLUMNS.reduce(
      (sum, c) => sum + (c.width ?? c.minWidth ?? 0),
      0
    );
    expect(total).toBeLessThanOrEqual(1390);
  });
  it("窄屏按容器宽度等比压缩列宽：不会出现横向滚动条", () => {
    for (const available of [1040, 1200, 1390, 1680]) {
      const columns = planColumnsForWidth(available);
      const total = columns.reduce((sum, c) => sum + (c.width ?? 0), 0);
      expect(total).toBeLessThanOrEqual(
        Math.min(available, PLAN_COLUMNS_TOTAL_WIDTH)
      );
      expect(columns.every(c => !c.minWidth)).toBe(true);
    }
    const narrow = planColumnsForWidth(1200);
    expect(narrow.find(c => c.key === "planBeginTime")?.width).toBeLessThan(
      PLAN_COLUMNS.find(c => c.key === "planBeginTime")?.width ?? 0
    );
    for (const [key, width] of [
      ["planBeginTime", 128],
      ["planEndTime", 128],
      ["approveReason", 120]
    ] as const) {
      expect(PLAN_COLUMNS.find(c => c.key === key)?.width).toBe(width);
    }
  });
  it("展示文案：类型 3天/5天计划，日期只取年月日", () => {
    expect(planTypeText("R_3")).toBe("3天计划");
    expect(planTypeText("R_5")).toBe("5天计划");
    expect(planTypeText(null)).toBe("—");
    expect(planDateText("2026-11-06 00:00:00")).toBe("2026-11-06");
    expect(planDateText("2026-11-06")).toBe("2026-11-06");
    expect(planDateText(null)).toBe("—");
  });
  it("是否审批绿勾 / 执行状态文案与状态机同源", () => {
    expect(approveIconOf("approved")).toBe("pass");
    expect(approveIconOf("generated")).toBe("pass");
    expect(approveIconOf("draft")).toBe("info");
    expect(approveIconOf("rejected")).toBe("info");
    expect(execStatusText("approved")).toBe("已审批");
    expect(execStatusText("generated")).toBe("已生成任务");
    expect(execStatusText("draft")).toBe("未提交");
    expect(execStatusText("rejected")).toBe("已驳回");
    expect(execStatusText("pending")).toBe("待审批");
    expect(execStatusText("unknown")).toBe("未提交");
  });
  it("执行状态色调/图标语义：五态各异，文案与 view 同源", () => {
    expect(execStatusView("draft")).toEqual({
      label: "未提交",
      tone: "info",
      icon: "draft"
    });
    expect(execStatusView("pending")).toEqual({
      label: "待审批",
      tone: "warning",
      icon: "pending"
    });
    expect(execStatusView("approved")).toEqual({
      label: "已审批",
      tone: "success",
      icon: "approved"
    });
    expect(execStatusView("generated")).toEqual({
      label: "已生成任务",
      tone: "primary",
      icon: "generated"
    });
    expect(execStatusView("rejected")).toEqual({
      label: "已驳回",
      tone: "danger",
      icon: "rejected"
    });
    for (const s of ["draft", "pending", "approved", "generated", "rejected"]) {
      expect(execStatusText(s)).toBe(execStatusView(s).label);
    }
  });
  it("路线资料缺失提示：齐全为空串，缺哪项点哪项", () => {
    expect(routeGapText({ hasScope: 1, routingLine: "沿江东路一线" })).toBe("");
    expect(routeGapText({ hasScope: 0, routingLine: "沿江东路一线" })).toBe(
      "缺少路线折线，点击补齐"
    );
    expect(routeGapText({ hasScope: 1, routingLine: "   " })).toBe(
      "缺少路线说明，点击补齐"
    );
    expect(routeGapText({ hasScope: 0, routingLine: null })).toBe(
      "缺少路线折线、路线说明，点击补齐"
    );
    expect(routeGapText({ routingLine: "沿江东路一线" })).toBe("");
    expect(routeGapText({ routingLine: "" })).toBe("缺少路线说明，点击补齐");
  });
  it("路线列文字：有说明显示说明，没有就提示动作", () => {
    expect(routeLabel({ routingLine: "沿江东路一线" })).toBe("沿江东路一线");
    expect(routeLabel({ routingLine: "  " })).toBe("绘制路线");
    expect(routeLabel({ routingLine: null })).toBe("绘制路线");
  });
  it("路线列配色三档：齐=蓝、缺说明=橙、缺折线=红", () => {
    expect(routeToneOf({ hasScope: 1, routingLine: "沿江东路一线" })).toBe(
      "primary"
    );
    expect(routeToneOf({ hasScope: 1, routingLine: "" })).toBe("warning");
    expect(routeToneOf({ hasScope: 1, routingLine: null })).toBe("warning");
    expect(routeToneOf({ hasScope: 0, routingLine: "" })).toBe("danger");
    expect(routeToneOf({ hasScope: 0, routingLine: "沿江东路一线" })).toBe(
      "danger"
    );
    expect(routeToneOf({ routingLine: "沿江东路一线" })).toBe("primary");
    expect(routeToneOf({ routingLine: "" })).toBe("warning");
  });
  it("状态词表已注册到共享基座，兜底口径不变", () => {
    expect(statusMetaOf("routing-plan", "generated")).toEqual({
      label: "已生成任务",
      tone: "primary"
    });
    expect(statusMetaOf("routing-plan", "nope").label).toBe("状态未知");
    expect(statusMetaOf("routing-plan", null).label).toBe("状态未知");
  });
});
describe("routing plan 归一化", () => {
  it("summary 缺字段一律落 0，不出现 undefined", () => {
    const page = normalizePage({ dataList: [] }, { pageNo: 2, pageSize: 50 });
    expect(page.summary).toEqual(emptySummary());
    expect(page.pageNo).toBe(2);
    expect(page.pageSize).toBe(50);
    expect(page.dataList).toEqual([]);
  });
  it("summary 全表计数照原值透传", () => {
    const page = normalizePage(
      {
        dataList: [],
        total: 68,
        summary: {
          total: 68,
          draft: 27,
          pending: 6,
          approved: 2,
          generated: 32,
          rejected: 1
        }
      },
      { pageNo: 1, pageSize: 20 }
    );
    expect(page.summary.generated).toBe(32);
    expect(page.summary.pending).toBe(6);
  });
  it("列表行的数字列不因 null 变成 NaN", () => {
    const page = normalizePage(
      {
        dataList: [
          {
            routingPlanId: "p1",
            status: "approved",
            taskCount: null,
            taskDoneCount: null
          }
        ]
      },
      { pageNo: 1, pageSize: 20 }
    );
    expect(page.dataList[0].taskCount).toBe(0);
    expect(page.dataList[0].taskDoneCount).toBe(0);
    expect(page.dataList[0].status).toBe("approved");
  });
  it("timeline 必须保留 endTime=null —— 它是当前待办的唯一判据", () => {
    const tl = normalizeTimeline(
      {
        processId: "PI-1",
        nodes: [
          { nodeId: "t1", name: "提交", endTime: "2026-11-01 09:00:00" },
          { nodeId: "t2", name: "审批", endTime: null }
        ]
      },
      "p1"
    );
    expect(tl.processId).toBe("PI-1");
    expect(tl.nodes[0].endTime).toBe("2026-11-01 09:00:00");
    expect(tl.nodes[1].endTime).toBeNull();
    expect(tl.nodes.filter(n => !n.endTime).map(n => n.nodeId)).toEqual(["t2"]);
  });
  it("行内编辑的更新表单保留空串：清空区域/线路必须能下发", () => {
    const form = toUpdateForm({
      routingPlanId: "p1",
      routingMan: "高嵩",
      routingType: "3",
      planBeginTimeString: "2016-09-05 00:00:00",
      planEndTimeString: "2016-09-06 00:00:00",
      routingArea: "",
      routingLine: "  ",
      dealCondition: "审批处理意见（只读，不该被编辑冲掉）",
      approveReason: "",
      mapScope: ""
    });
    expect(form).toHaveProperty("routingArea", "");
    expect(form).toHaveProperty("routingLine", "");
    expect(form).not.toHaveProperty("dealCondition");
    expect(form).not.toHaveProperty("approveReason");
  });
  it("更新表单仍丢掉空的必填项，避免把 NOT NULL 列写空", () => {
    const form = toUpdateForm({
      routingPlanId: "p1",
      routingMan: "",
      routingType: " ",
      planBeginTimeString: "",
      planEndTimeString: "",
      routingArea: "丁家桥片区",
      routingLine: "",
      dealCondition: "",
      approveReason: "",
      mapScope: ""
    });
    expect(form).toEqual({
      routingPlanId: "p1",
      routingArea: "丁家桥片区",
      routingLine: ""
    });
  });
});
