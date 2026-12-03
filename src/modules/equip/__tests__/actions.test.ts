import { describe, expect, it } from "vitest";
import {
  EQUIP_ACTION_META,
  EQUIP_JUDGMENT_BIZ_DESC,
  EQUIP_MSG_NEED_CHECK,
  EQUIP_MSG_NEED_MAN,
  EQUIP_MSG_NEED_REASON,
  EQUIP_MSG_NOT_OWN_SINGLE,
  emptyEquipPlanDraft,
  equipActionForm,
  equipDraftFromDetail,
  equipDraftFromRow,
  equipMsgNotOwnBatch,
  planInputsOf,
  taskInputsOf,
  toEquipCreateForm,
  toEquipUpdateForm,
  validateEquipPlanDraft,
  type EquipActionKey
} from "../actions";
import type { EquipPlanRow, EquipTaskRow } from "@/api/equip";
const PLAN: EquipPlanRow = {
  equipPlanId: "P-1",
  flowTaskId: "TASK-1",
  taskId: "OLD-TODO-1"
};
const PLAN2: EquipPlanRow = { equipPlanId: "P-2", flowTaskId: "TASK-2" };
const TASK: EquipTaskRow = {
  equipTaskId: "ET-1",
  equipPlanId: "P-1",
  flowTaskId: "TASK-1"
};
describe("equip/actions 拼串（参数名逐字对老 JS）", () => {
  it("提交：equipPlanIdTaskIdJson 单条数组，taskId 用 flowTaskId 不是待办 taskId", () => {
    const { opId, path, form } = equipActionForm("submit", planInputsOf(PLAN));
    expect(opId).toBe("equip.go2SubmitEquipPlan");
    expect(path).toBe("/equip/go2SubmitEquipPlan.mvc");
    expect(Object.keys(form)).toEqual(["equipPlanIdTaskIdJson"]);
    expect(form.equipPlanIdTaskIdJson).toBe(
      '[{"equipPlanId":"P-1","taskId":"TASK-1"}]'
    );
  });
  it("批量：条目顺序与勾选顺序一致（老 JS 也是按 checkbox 出现顺序拼）", () => {
    const inputs = [PLAN, PLAN2].map(r => planInputsOf(r));
    const { form } = equipActionForm("delete", inputs[0], inputs);
    expect(form.equipPlanIdTaskIdJson).toBe(
      '[{"equipPlanId":"P-1","taskId":"TASK-1"},{"equipPlanId":"P-2","taskId":"TASK-2"}]'
    );
  });
  it("生成任务单：扁平 equipPlanId + taskId，不是数组串", () => {
    const { form } = equipActionForm("generateTask", planInputsOf(PLAN));
    expect(form).toEqual({ equipPlanId: "P-1", taskId: "TASK-1" });
  });
  it("审批：条目串 + isSubmit + approveReason 三个键", () => {
    const { form } = equipActionForm(
      "approve",
      planInputsOf(PLAN, { isSubmit: "4", approveReason: "设施未养护" })
    );
    expect(Object.keys(form)).toEqual([
      "equipPlanIdTaskIdJson",
      "isSubmit",
      "approveReason"
    ]);
    expect(form.isSubmit).toBe("4");
    expect(form.approveReason).toBe("设施未养护");
  });
  it("任务分配：条目键是大写 E 的 equipPlanIdEquipTaskIdGzlTaskIdJson，人是 equipManId", () => {
    const { opId, form } = equipActionForm(
      "assign",
      taskInputsOf(TASK, { man: "U-9" })
    );
    expect(opId).toBe("equip.go2EquipTaskAllot");
    expect(form.equipPlanIdEquipTaskIdGzlTaskIdJson).toBe(
      '[{"equipPlanId":"P-1","equipTaskId":"ET-1","taskId":"TASK-1"}]'
    );
    expect(form.equipManId).toBe("U-9");
    expect(form.leakManId).toBeUndefined();
  });
});
describe("equip/actions 判定形态与提示语", () => {
  it("判定档位按三张 JSP：提交/删除 none，生成任务单 single，审批/分配 batch", () => {
    const judgmentOf = (k: EquipActionKey) => EQUIP_ACTION_META[k].judgment;
    expect(judgmentOf("submit")).toBe("none");
    expect(judgmentOf("delete")).toBe("none");
    expect(judgmentOf("generateTask")).toBe("single");
    expect(judgmentOf("approve")).toBe("batch");
    expect(judgmentOf("assign")).toBe("batch");
  });
  it("审批收结论与意见，分配收人员，其余不收字段", () => {
    expect(EQUIP_ACTION_META.approve.collects).toEqual([
      "isSubmit",
      "approveReason"
    ]);
    expect(EQUIP_ACTION_META.assign.collects).toEqual(["equipManId"]);
    expect(EQUIP_ACTION_META.submit.collects).toEqual([]);
  });
  it("bizDesc 是老 JSP 传进判定函数的实参，拼错就不是同一句话", () => {
    expect(EQUIP_JUDGMENT_BIZ_DESC.approve).toBe("审批设施维护计划");
    expect(EQUIP_JUDGMENT_BIZ_DESC.assign).toBe("分配设施维护任务");
    expect(equipMsgNotOwnBatch("审批设施维护计划")).toBe(
      "您选择的审批设施维护计划里面含有不属于您办理的，请检查！"
    );
  });
  it("三条提示原话逐字（alert 文案是交互依据）", () => {
    expect(EQUIP_MSG_NEED_CHECK).toBe("请至少勾选一项！");
    expect(EQUIP_MSG_NOT_OWN_SINGLE).toBe("该任务已结束，或不属于您办理！");
    expect(EQUIP_MSG_NEED_MAN).toBe("请选择设施维护人员");
    expect(EQUIP_MSG_NEED_REASON).toBe("请填写审批原因！");
  });
});
describe("equip/actions 计划表单", () => {
  const draft = {
    ...emptyEquipPlanDraft(),
    planMan: "张三",
    planMonth: 6,
    planBeginTimeString: "2026-06-01",
    planEndTimeString: "2026-06-30",
    equipContent: "闸门润滑",
    equipCount: "6",
    equipArea: "古城片区",
    equipLine: "1 号线 · 闸门井",
    mapScope: '{"linepoint":"古城"}'
  };
  it("校验顺序：人员 / 月份 / 地图位置 / 时间先后", () => {
    expect(validateEquipPlanDraft(emptyEquipPlanDraft())).toEqual([
      "请填写计划安排人员",
      "请选择月份（1..12）",
      "请标选地图位置"
    ]);
    expect(
      validateEquipPlanDraft({
        ...draft,
        planBeginTimeString: "2026-06-30",
        planEndTimeString: "2026-06-01"
      })
    ).toEqual(["计划开始时间不能晚于计划结束时间"]);
    expect(validateEquipPlanDraft(draft)).toEqual([]);
  });
  it("月份只认 1..12，0 与 13 都拦下", () => {
    expect(validateEquipPlanDraft({ ...draft, planMonth: 0 })).toContain(
      "请选择月份（1..12）"
    );
    expect(validateEquipPlanDraft({ ...draft, planMonth: 13 })).toContain(
      "请选择月份（1..12）"
    );
  });
  it("提交键集合 = equipPlanFormId serialize 的字段（没有 dealCondition）", () => {
    const form = toEquipCreateForm(draft, "P-NEW");
    expect(Object.keys(form).sort()).toEqual([
      "equipArea",
      "equipContent",
      "equipCount",
      "equipLine",
      "equipPlanId",
      "mapScope",
      "planBeginTime",
      "planBeginTimeString",
      "planEndTime",
      "planEndTimeString",
      "planMan",
      "planMonth"
    ]);
    expect(form.dealCondition).toBeUndefined();
    expect(form.isSubmit).toBeUndefined();
    expect(form.planMonth).toBe("6");
  });
  it("修改与添加同字段集，只靠 equipPlanId 定位", () => {
    expect(toEquipUpdateForm(draft, "P-1")).toEqual(
      toEquipCreateForm(draft, "P-1")
    );
  });
  it("列表行回填草稿：月份 0/空 一律当未选，不造假", () => {
    expect(equipDraftFromRow({ planMonth: 0, planMan: "" }).planMonth).toBe("");
    expect(equipDraftFromRow({ planMonth: 6, mapScope: "{}" }).planMonth).toBe(
      6
    );
  });
  it("详情裸记录两种键名都认（Plan_Man 与 planMan），认不到保留行内值", () => {
    const fromUpper = equipDraftFromDetail(
      { Plan_Man: "李四", Equip_Count: "3" },
      draft
    );
    expect(fromUpper.planMan).toBe("李四");
    expect(fromUpper.equipCount).toBe("3");
    const fromLower = equipDraftFromDetail({ planMan: "王五" }, draft);
    expect(fromLower.planMan).toBe("王五");
    expect(fromLower.equipContent).toBe("闸门润滑");
    expect(equipDraftFromDetail(null, draft)).toEqual(draft);
  });
});
describe("equip/actions 行 → 拼串入参", () => {
  it("流程号只认 flowTaskId：待办口径的 taskId 不再参与拼串", () => {
    const inputs = planInputsOf(PLAN);
    expect(inputs.flowTaskId).toBe("TASK-1");
    expect(inputs.planId).toBe("P-1");
    expect(inputs.taskRowId).toBe("");
  });
  it("任务行给全三件套（计划号 / 任务行主键 / 流程号）", () => {
    expect(taskInputsOf(TASK)).toEqual({
      planId: "P-1",
      taskRowId: "ET-1",
      flowTaskId: "TASK-1",
      man: "",
      approveReason: "",
      isSubmit: ""
    });
  });
  it("payload 覆盖到对应入参键（派工的人落 man，审批落 isSubmit/approveReason）", () => {
    expect(taskInputsOf(TASK, { man: "U-9" }).man).toBe("U-9");
    const approve = planInputsOf(PLAN, {
      isSubmit: "3",
      approveReason: "同意"
    });
    expect([approve.isSubmit, approve.approveReason]).toEqual(["3", "同意"]);
  });
});
