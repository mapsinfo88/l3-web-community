import { describe, expect, it } from "vitest";
import {
  ACTION_META,
  LEAK_ACTION_KEYS,
  PRIMARY_BY_MODE,
  availableActions,
  isPrimaryAction,
  statusLabel,
  statusTagType
} from "../status";
import {
  LEAK_PLAN_STATUSES,
  asStatus,
  normalizePage,
  normalizePlanRow,
  normalizeTasks,
  normalizeTimeline,
  toSaveForm,
  type LeakPlanQuery
} from "../types";
import {
  LEAK_COLUMNS,
  leakAuditMark,
  leakFlowText,
  leakGenTaskMark,
  leakMonthText,
  leakTasksEmptyText
} from "../config";
import { statusMetaOf } from "@/shared/workbench/status-registry";
describe("测漏状态机（评审稿 §5.3 动作矩阵，待业务复核）", () => {
  it("草稿：提交 / 删除 / 保存可用，审批与派工不可用", () => {
    expect(availableActions("draft")).toEqual(["save", "submit", "delete"]);
    expect(availableActions("draft")).not.toContain("approve");
  });
  it("待审批：删除 / 审批可用", () => {
    expect(availableActions("pending")).toEqual(["delete", "approve"]);
  });
  it("已通过：仅生成任务单；已生成任务：仅派工", () => {
    expect(availableActions("approved")).toEqual(["generateTask"]);
    expect(availableActions("generated")).toEqual(["assign"]);
  });
  it("已驳回与草稿同构；已派工/已完成/未完成无可用动作", () => {
    expect(availableActions("rejected")).toEqual(availableActions("draft"));
    expect(availableActions("assigned")).toEqual([]);
    expect(availableActions("completed")).toEqual([]);
    expect(availableActions("unfinished")).toEqual([]);
  });
  it("L2 起 6 个动作全部可执行，可用性只由状态决定", () => {
    expect(LEAK_ACTION_KEYS).toEqual([
      "save",
      "submit",
      "delete",
      "approve",
      "generateTask",
      "assign"
    ]);
    expect(availableActions("draft")).toEqual(["save", "submit", "delete"]);
    expect(availableActions("pending")).toEqual(["delete", "approve"]);
    expect(availableActions("approved")).toEqual(["generateTask"]);
    expect(availableActions("generated")).toEqual(["assign"]);
  });
  it("模式只改主操作样式，不改可用性（三页同一状态能力一致）", () => {
    expect(isPrimaryAction("approve", "approve")).toBe(true);
    expect(isPrimaryAction("approve", "delete")).toBe(false);
    expect(isPrimaryAction("task", "assign")).toBe(true);
    expect(isPrimaryAction("plan", "submit")).toBe(true);
    for (const [mode, keys] of Object.entries(PRIMARY_BY_MODE)) {
      for (const key of keys) {
        expect(
          ACTION_META[key as keyof typeof ACTION_META].statuses.length,
          `${mode}/${key}`
        ).toBeGreaterThan(0);
      }
    }
  });
  it("徽标与未知状态回落", () => {
    expect(statusLabel("draft")).toBe("草稿");
    expect(statusTagType("pending")).toBe("warning");
    expect(statusLabel("NO_SUCH")).toBe("状态未知");
    expect(asStatus(null)).toBe("unknown");
    expect(asStatus("completed")).toBe("completed");
    expect(LEAK_PLAN_STATUSES).toHaveLength(9);
  });
});
describe("测漏工作台列表配置（0.7.9 拆分）", () => {
  it("流程列：节点名 → 节点名缺失 → 已结束 → 未推流程", () => {
    expect(
      leakFlowText({
        flowTaskName: "审批测漏计划",
        flowTaskId: "t1",
        processId: null
      })
    ).toBe("审批测漏计划");
    expect(
      leakFlowText({ flowTaskName: null, flowTaskId: "t1", processId: null })
    ).toBe("待办（节点名缺失）");
    expect(
      leakFlowText({
        flowTaskName: null,
        flowTaskId: null,
        processId: "PI-1"
      })
    ).toBe("流程已结束");
    expect(
      leakFlowText({ flowTaskName: null, flowTaskId: null, processId: null })
    ).toBe("未推流程");
  });
  it("任务单空态按计划状态说明原因，已生成态不粉饰", () => {
    expect(leakTasksEmptyText("draft")).toContain("草稿");
    expect(leakTasksEmptyText("pending")).toContain("审批中");
    expect(leakTasksEmptyText("rejected")).toContain("驳回");
    expect(leakTasksEmptyText("approved")).toContain("生成任务单");
    for (const status of ["generated", "assigned", "completed", "unfinished"])
      expect(leakTasksEmptyText(status), status).toContain("核对数据");
    expect(leakTasksEmptyText(null)).toBe("该计划没有任务单");
  });
  it("列定义对齐老 leakPlan.jsp 表头 11 列（勾选列由页面单独渲染）", () => {
    expect(LEAK_COLUMNS.map(c => c.key)).toEqual([
      "planMan",
      "planMonth",
      "planBeginTimeString",
      "planEndTimeString",
      "leakTarget",
      "leakContent",
      "isSubmit",
      "approveReason",
      "leakArea",
      "dealCondition",
      "generateTask"
    ]);
  });
  it("月份列按老 JSP 拼「N月份」，null 不造假", () => {
    expect(leakMonthText(9)).toBe("9月份");
    expect(leakMonthText(1)).toBe("1月份");
    expect(leakMonthText(null)).toBe("");
  });
  it("是否审批图例按老 JSP Is_Submit 映射：1/2 没有审批、3 通过、4 未通过、草稿空白", () => {
    expect(leakAuditMark(1)).toBe("none");
    expect(leakAuditMark(2)).toBe("none");
    expect(leakAuditMark(3)).toBe("approved");
    expect(leakAuditMark(4)).toBe("rejected");
    expect(leakAuditMark(null)).toBeNull();
    expect(leakAuditMark(0)).toBeNull();
  });
  it("生成任务单以「执行情况=已审批」为前置：审批状态与执行情况都要到位", () => {
    expect(leakGenTaskMark(3, 1, "已审批")).toBe("ready");
    expect(leakGenTaskMark(3, 0, "已审批")).toBe("ready");
    expect(leakGenTaskMark(3, null, "已审批")).toBe("ready");
    expect(leakGenTaskMark(3, 2, "已审批")).toBe("done");
    expect(leakGenTaskMark(3, 2, "已执行")).toBe("done");
    expect(leakGenTaskMark(3, 2, "完成")).toBe("done");
    expect(leakGenTaskMark(3, 0, "已提交")).toBe("blocked");
    expect(leakGenTaskMark(3, 0, null)).toBe("blocked");
    expect(leakGenTaskMark(2, 0, "已提交")).toBe("blocked");
    expect(leakGenTaskMark(4, 0, "已审批")).toBe("blocked");
    expect(leakGenTaskMark(1, null, null)).toBe("blocked");
    expect(leakGenTaskMark(null, null, null)).toBe("blocked");
  });
  it("状态词表已注册到共享基座，兜底口径不变", () => {
    expect(statusMetaOf("leak-plan", "assigned")).toEqual({
      label: "已派工",
      tone: "primary"
    });
    expect(statusMetaOf("leak-plan", "NO_SUCH").label).toBe("状态未知");
    expect(statusMetaOf("leak-plan", null).label).toBe("状态未知");
  });
});
describe("wire → 归一化", () => {
  const query: LeakPlanQuery = { pageNo: 1, pageSize: 20 };
  it("列表行：状态与月份按契约归一化，未知值不抛异常", () => {
    const row = normalizePlanRow({
      leakPlanId: "P1",
      planMonth: "9",
      status: "pending",
      processId: null,
      flowTaskId: "T-9",
      flowTaskName: "审批测漏计划",
      isSubmit: 2
    });
    expect(row.planMonth).toBe(9);
    expect(row.status).toBe("pending");
    expect(row.processId).toBeNull();
    expect(row.flowTaskId).toBe("T-9");
    expect(row.flowTaskName).toBe("审批测漏计划");
    expect(row.isSubmit).toBe(2);
    expect(normalizePlanRow({}).status).toBe("unknown");
    expect(normalizePlanRow({}).flowTaskId).toBeNull();
  });
  it("任务单：字典中文状态与带百分号的完成率原样保留", () => {
    const tasks = normalizeTasks(
      {
        leakPlanId: "P1",
        dataList: [
          {
            leakTaskId: "LT-1",
            taskStatus: "已执行",
            finishRatie: "76.14%",
            isSend: "1"
          }
        ]
      },
      "P1"
    );
    expect(tasks.leakPlanId).toBe("P1");
    expect(tasks.dataList[0].taskStatus).toBe("已执行");
    expect(tasks.dataList[0].finishRatie).toBe("76.14%");
    expect(tasks.dataList[0].isSend).toBe(1);
    expect(normalizeTasks(null, "P1").dataList).toEqual([]);
  });
  it("分页信封：非数组回空列表，缺失分页字段回落请求值", () => {
    expect(normalizePage(null, query)).toEqual({
      dataList: [],
      pageNo: 1,
      pageSize: 20,
      total: 0,
      pages: 0
    });
    const page = normalizePage(
      { dataList: [{ leakPlanId: "P1", status: "draft" }], total: 1, pages: 1 },
      query
    );
    expect(page.dataList[0].leakPlanId).toBe("P1");
    expect(page.total).toBe(1);
  });
  it("轨迹：查无计划 / 未推流程都是空 nodes，不抛异常", () => {
    expect(normalizeTimeline(null, "P1")).toEqual({
      leakPlanId: "P1",
      processId: null,
      nodes: []
    });
    const t = normalizeTimeline(
      {
        processId: "PI-1",
        nodes: [{ nodeId: "T-1", name: "提交", endTime: null }]
      },
      "P1"
    );
    expect(t.processId).toBe("PI-1");
    expect(t.nodes[0].endTime).toBeNull();
  });
  it("保存表单：空值不下发，且只含后端认得的键", () => {
    const form = toSaveForm({
      leakPlanId: "P1",
      planMan: "u1",
      planMonth: "9",
      planBeginTimeString: "",
      planEndTimeString: "2016-09-30",
      leakArea: "城东",
      leakLine: "",
      mapScope: "",
      leakTarget: "主干线",
      leakContent: "",
      dealCondition: ""
    });
    expect(form.leakPlanId).toBe("P1");
    expect(form.planMonth).toBe("9");
    expect(form.planEndTimeString).toBe("2016-09-30");
    expect(form).not.toHaveProperty("planMan");
    expect(form).not.toHaveProperty("mapScope");
    expect(form).not.toHaveProperty("planBeginTimeString");
  });
});
