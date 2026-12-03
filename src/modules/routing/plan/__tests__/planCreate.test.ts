import { describe, expect, it } from "vitest";
import {
  emptyPlanCreateDraft,
  toCreateForm,
  validatePlanCreate
} from "../types";
describe("routing plan create form", () => {
  const valid = (): ReturnType<typeof emptyPlanCreateDraft> => ({
    ...emptyPlanCreateDraft(),
    routingMan: "吴立新",
    routingType: "R_3",
    planBeginTimeString: "2026-11-05",
    planEndTimeString: "2026-11-08"
  });
  it("合法草稿零错误", () => {
    expect(validatePlanCreate(valid())).toEqual([]);
  });
  it("人/类型/起止缺失逐一报错", () => {
    const errs = validatePlanCreate(emptyPlanCreateDraft());
    expect(errs).toContain("计划巡检人员必选");
    expect(errs).toContain("巡检类型必选");
    expect(errs).toContain("计划开始时间必填");
    expect(errs).toContain("计划结束时间必填");
  });
  it("结束早于开始报错；同日不报", () => {
    const d = valid();
    d.planEndTimeString = "2026-11-04";
    expect(validatePlanCreate(d)).toContain("计划结束时间不能早于开始时间");
    const same = valid();
    same.planEndTimeString = same.planBeginTimeString;
    expect(validatePlanCreate(same)).toEqual([]);
  });
  it("计划安排时间可空（缺省落库 now()）", () => {
    expect(validatePlanCreate(valid())).toEqual([]);
  });
  it("toCreateForm 输出契约键并过滤空值，routingPlanId 必留", () => {
    const form = toCreateForm(valid(), "PLAN-UUID-1");
    expect(form.routingPlanId).toBe("PLAN-UUID-1");
    expect(form.routingMan).toBe("吴立新");
    expect(form.planBeginTimeString).toBe("2026-11-05");
    expect(form).not.toHaveProperty("planCreateTimeString");
    expect(form).not.toHaveProperty("routingArea");
  });
  it("toCreateForm 计划安排时间给了就下发；巡检人去除首尾空白", () => {
    const d = valid();
    d.planCreateTimeString = "2026-11-04";
    d.routingMan = "  吴立新  ";
    d.routingArea = "  厂区东区 ";
    const form = toCreateForm(d, "PLAN-UUID-2");
    expect(form.planCreateTimeString).toBe("2026-11-04");
    expect(form.routingMan).toBe("吴立新");
    expect(form.routingArea).toBe("厂区东区");
  });
});
