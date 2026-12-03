import { describe, expect, it } from "vitest";
import { statusMetaOf } from "@/shared/workbench/status-registry";
import {
  EQUIP_APPROVE_COLUMNS,
  EQUIP_AUDIT_LABEL,
  EQUIP_AUDIT_LEGEND,
  EQUIP_GEN_TASK_LABEL,
  EQUIP_GEN_TASK_LEGEND,
  EQUIP_GENERATE_DOMAIN,
  EQUIP_IS_SEND_DOMAIN,
  EQUIP_PLAN_COLUMNS,
  EQUIP_PLAN_DOMAIN,
  EQUIP_TASK_COLUMNS,
  EQUIP_TASK_DOMAIN,
  GENERATE_STATUS,
  IS_SEND,
  IS_SEND_OPTIONS,
  MONTH_OPTIONS,
  PLAN_STATUS,
  PLAN_STATUS_OPTIONS,
  TASK_STATUS,
  TASK_STATUS_OPTIONS,
  equipAuditMark,
  equipApproveEmptyText,
  equipGenTaskMark,
  equipMonthText,
  equipPlanEmptyText,
  equipScopeLabels,
  equipSendText,
  equipSelectionDisabled,
  equipTaskEmptyText,
  statusOf
} from "../config";
describe("equip/config 状态字典", () => {
  it("PLAN_STATUS 覆盖 Is_Submit 1..4 老图例口径", () => {
    expect(Object.keys(PLAN_STATUS).sort()).toEqual(["1", "2", "3", "4"]);
    expect(PLAN_STATUS["3"].label).toBe("已通过");
    expect(PLAN_STATUS["4"].label).toBe("未通过");
  });
  it("GENERATE_STATUS 覆盖 0/1/2（不可生成/可生成/已生成）", () => {
    expect(Object.keys(GENERATE_STATUS).sort()).toEqual(["0", "1", "2"]);
    expect(GENERATE_STATUS["2"].label).toBe("已生成");
  });
  it("TASK_STATUS 覆盖字典 8 个值（-1/0/-4/1/2/3/4/5）", () => {
    expect(Object.keys(TASK_STATUS).sort()).toEqual([
      "-1",
      "-4",
      "0",
      "1",
      "2",
      "3",
      "4",
      "5"
    ]);
  });
  it("IS_SEND 覆盖 0/1", () => {
    expect(Object.keys(IS_SEND).sort()).toEqual(["0", "1"]);
  });
  it("下拉选项与字典一致（PLAN_STATUS_OPTIONS 4 项）", () => {
    expect(PLAN_STATUS_OPTIONS).toHaveLength(4);
    for (const opt of PLAN_STATUS_OPTIONS) {
      expect(PLAN_STATUS[String(opt.value)]).toBeDefined();
    }
  });
  it("MONTH_OPTIONS 是 1..12 共 12 项", () => {
    expect(MONTH_OPTIONS.map(m => m.value)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
    ]);
  });
});
describe("equip/config statusOf 回落口径", () => {
  it("空值显示占位符 — 而不是 undefined", () => {
    expect(statusOf(PLAN_STATUS, null).label).toBe("—");
    expect(statusOf(PLAN_STATUS, undefined).label).toBe("—");
    expect(statusOf(PLAN_STATUS, "").label).toBe("—");
  });
  it("未知值原样显示且不掉空白（数据库脏值兜底）", () => {
    const meta = statusOf(PLAN_STATUS, "9");
    expect(meta.label).toBe("9");
    expect(meta.type).toBe("info");
  });
  it("数字与字符串键等价（后端返回数字列）", () => {
    expect(statusOf(PLAN_STATUS, 2).label).toBe("待审批");
    expect(statusOf(GENERATE_STATUS, 2).label).toBe("已生成");
  });
});
describe("equip/config 状态词表注册（0.7.9-unify）", () => {
  it("四套码表挂到基座域，tone 沿用 el-tag 口径", () => {
    expect(statusMetaOf(EQUIP_PLAN_DOMAIN, 2)).toEqual({
      label: "待审批",
      tone: "warning"
    });
    expect(statusMetaOf(EQUIP_GENERATE_DOMAIN, 2)).toEqual({
      label: "已生成",
      tone: "primary"
    });
    expect(statusMetaOf(EQUIP_TASK_DOMAIN, 4)).toEqual({
      label: "已完成",
      tone: "success"
    });
    expect(statusMetaOf(EQUIP_IS_SEND_DOMAIN, 1)).toEqual({
      label: "已分配",
      tone: "success"
    });
  });
  it("注册回落口径：空值 —，未知码原样显示", () => {
    expect(statusMetaOf(EQUIP_PLAN_DOMAIN, null).label).toBe("—");
    expect(statusMetaOf(EQUIP_PLAN_DOMAIN, "")).toEqual({
      label: "—",
      tone: "info"
    });
    expect(statusMetaOf(EQUIP_PLAN_DOMAIN, "9")).toEqual({
      label: "9",
      tone: "info"
    });
  });
});
describe("equip/config 三张列表的列定义（老 JSP 表头逐列）", () => {
  it("计划管理 11 列，顺序即 equipPlan.jsp:72-82", () => {
    expect(EQUIP_PLAN_COLUMNS.map(c => c.key)).toEqual([
      "planMan",
      "planMonth",
      "planBeginTimeString",
      "planEndTimeString",
      "equipContent",
      "equipCount",
      "isSubmit",
      "approveReason",
      "equipArea",
      "dealCondition",
      "generateTask"
    ]);
  });
  it("计划审批 = 计划管理去掉「生成任务单」（equipApprove.jsp 没这列）", () => {
    expect(EQUIP_APPROVE_COLUMNS).toHaveLength(10);
    expect(EQUIP_APPROVE_COLUMNS.some(c => c.kind === "genTask")).toBe(false);
    expect(EQUIP_APPROVE_COLUMNS.map(c => c.key)).toEqual(
      EQUIP_PLAN_COLUMNS.filter(c => c.key !== "generateTask").map(c => c.key)
    );
  });
  it("任务管理前 12 列对齐老 equipTask.jsp（含两个人员列）", () => {
    const legacyKeys = [
      "planMan",
      "equipMan",
      "planMonth",
      "planBeginTimeString",
      "planEndTimeString",
      "equipContent",
      "equipCount",
      "equipArea",
      "isSend",
      "taskStatus",
      "planDealCondition",
      "undoneReason"
    ];
    expect(
      EQUIP_TASK_COLUMNS.slice(0, legacyKeys.length).map(c => c.key)
    ).toEqual(legacyKeys);
    expect(EQUIP_TASK_COLUMNS.slice(legacyKeys.length).map(c => c.key)).toEqual(
      ["deadlineString", "isDelay"]
    );
  });
  it("「完成情况」绑计划表 Deal_Condition（业务裁定），不是任务表 int 同名列", () => {
    const col = EQUIP_TASK_COLUMNS.find(c => c.label === "完成情况");
    expect(col?.prop).toBe("planDealCondition");
    expect(col?.kind).toBe("text");
  });
  it("「任务状态」原样输出中文值，不做码表翻译", () => {
    const col = EQUIP_TASK_COLUMNS.find(c => c.key === "taskStatus");
    expect(col?.kind).toBe("text");
    expect(col?.prop).toBe("taskStatus");
  });
  it("月份后缀按页面分列：计划管理「月份」，审批与任务「月」", () => {
    const suffix = (cols: typeof EQUIP_PLAN_COLUMNS) =>
      cols.find(c => c.kind === "month")?.monthSuffix;
    expect(suffix(EQUIP_PLAN_COLUMNS)).toBe("月份");
    expect(suffix(EQUIP_APPROVE_COLUMNS)).toBe("月");
    expect(suffix(EQUIP_TASK_COLUMNS)).toBe("月");
  });
  it("区域列一律走 area 渲染（图钉 + 文字 + 可点开地图）", () => {
    for (const cols of [
      EQUIP_PLAN_COLUMNS,
      EQUIP_APPROVE_COLUMNS,
      EQUIP_TASK_COLUMNS
    ]) {
      expect(cols.filter(c => c.kind === "area")).toHaveLength(1);
    }
  });
});
describe("equip/config 月份与三态标记", () => {
  it("equipMonthText：直拼后缀，空值不造假", () => {
    expect(equipMonthText(3, "月份")).toBe("3月份");
    expect(equipMonthText(3)).toBe("3月");
    expect(equipMonthText(null, "月份")).toBe("");
    expect(equipMonthText(undefined)).toBe("");
  });
  it("是否审批：1/2 没有审批、3 通过、4 未通过、其它码留空", () => {
    expect(equipAuditMark(1)).toBe("none");
    expect(equipAuditMark(2)).toBe("none");
    expect(equipAuditMark(3)).toBe("approved");
    expect(equipAuditMark(4)).toBe("rejected");
    expect(equipAuditMark(9)).toBeNull();
    expect(equipAuditMark(null)).toBeNull();
    expect(EQUIP_AUDIT_LABEL.none).toBe("没有审批");
    expect(EQUIP_AUDIT_LABEL.approved).toBe("审核通过");
    expect(EQUIP_AUDIT_LABEL.rejected).toBe("审核未通过");
  });
  it("生成任务单只看 Is_Submit=3 + Generate_Task_Status（equip 不校验执行情况）", () => {
    expect(equipGenTaskMark(3, 1)).toBe("ready");
    expect(equipGenTaskMark(3, 2)).toBe("done");
    expect(equipGenTaskMark(3, 0)).toBe("blocked");
    expect(equipGenTaskMark(2, 1)).toBe("blocked");
    expect(equipGenTaskMark(4, 1)).toBe("blocked");
    expect(equipGenTaskMark(null, null)).toBe("blocked");
  });
  it("图例顺序：审批 3 条 + 任务单 3 条", () => {
    expect(EQUIP_AUDIT_LEGEND).toEqual(["approved", "rejected", "none"]);
    expect(EQUIP_GEN_TASK_LEGEND).toEqual(["ready", "blocked", "done"]);
    for (const m of [...EQUIP_AUDIT_LEGEND, ...EQUIP_GEN_TASK_LEGEND]) {
      const label =
        (EQUIP_AUDIT_LABEL as Record<string, string>)[m] ??
        (EQUIP_GEN_TASK_LABEL as Record<string, string>)[m];
      expect(label).toBeTruthy();
    }
    expect(EQUIP_GEN_TASK_LABEL.done).toBe("已生成任务单");
  });
  it("是否分配三态：0 否 / 1 是 / 其它「数据有误」（老 equipTask.jsp:113-117）", () => {
    expect(equipSendText(0)).toBe("否");
    expect(equipSendText(1)).toBe("是");
    expect(equipSendText("1")).toBe("是");
    expect(equipSendText(2)).toBe("数据有误");
    expect(equipSendText(null)).toBe("数据有误");
    expect(equipSendText(undefined)).toBe("数据有误");
    expect(equipSendText("")).toBe("否");
  });
});
describe("equip/config 勾选禁用（逐行 selectable）", () => {
  it("计划管理：Is_Submit 2/3 不可勾（待审批归审批页，已通过走生成任务单）", () => {
    expect(equipSelectionDisabled("plan", { isSubmit: 1 })).toBe(false);
    expect(equipSelectionDisabled("plan", { isSubmit: 2 })).toBe(true);
    expect(equipSelectionDisabled("plan", { isSubmit: 3 })).toBe(true);
    expect(equipSelectionDisabled("plan", { isSubmit: 4 })).toBe(false);
  });
  it("计划审批：Is_Submit 3/4 不可勾（审完的不能重审）", () => {
    expect(equipSelectionDisabled("approve", { isSubmit: 2 })).toBe(false);
    expect(equipSelectionDisabled("approve", { isSubmit: 3 })).toBe(true);
    expect(equipSelectionDisabled("approve", { isSubmit: 4 })).toBe(true);
  });
  it("任务管理：Is_Send=1 不可勾，其它（含脏值）保持可勾", () => {
    expect(equipSelectionDisabled("task", { isSend: 1 })).toBe(true);
    expect(equipSelectionDisabled("task", { isSend: 0 })).toBe(false);
    expect(equipSelectionDisabled("task", { isSend: 2 })).toBe(false);
    expect(equipSelectionDisabled("task", { isSubmit: 3 })).toBe(false);
  });
});
describe("equip/config 下拉可选项", () => {
  it("任务状态发的是库里的中文值，不是 TASKSTATUS 的码", () => {
    expect(TASK_STATUS_OPTIONS.map(o => o.value)).toEqual([
      "未分配",
      "未执行",
      "已接单",
      "已执行",
      "已完成",
      "已确认",
      "未完成",
      "已拒单"
    ]);
    expect(TASK_STATUS_OPTIONS.every(o => typeof o.value === "string")).toBe(
      true
    );
    expect(TASK_STATUS_OPTIONS.some(o => /^-?\d+$/.test(String(o.value)))).toBe(
      false
    );
  });
  it("是否分配下拉是数字 0/1（后端按 int 列比较）", () => {
    expect(IS_SEND_OPTIONS.map(o => o.value)).toEqual([0, 1]);
    expect(IS_SEND_OPTIONS.map(o => o.label)).toEqual(["未分配", "已分配"]);
  });
  it("月份下拉 1..12，标签带「月」", () => {
    expect(MONTH_OPTIONS).toHaveLength(12);
    expect(MONTH_OPTIONS[0]).toEqual({ label: "1月", value: 1 });
  });
});
describe("equip/config 地图措辞与空态文案", () => {
  it("区域列名与线路列名是本域真实列（equip_Line）", () => {
    expect(equipScopeLabels.column).toBe("养护区域 / 线路");
    expect(equipScopeLabels.lineColumn).toBe("equip_Line");
    expect(equipScopeLabels.readTitle).toContain("查看养护区域");
  });
  it("空态文案分清「库里没有」与「筛没了」", () => {
    expect(equipPlanEmptyText("")).toContain("还没有计划");
    expect(equipPlanEmptyText("张三")).toContain("张三");
    expect(equipPlanEmptyText("张三")).toContain("清空");
    expect(equipTaskEmptyText("")).toContain("生成任务单");
    expect(equipTaskEmptyText("李四")).toContain("李四");
  });
  it("审批页空态指向计划管理页的提交动作", () => {
    expect(equipApproveEmptyText("")).toContain("提交");
  });
});
