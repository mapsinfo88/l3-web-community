import { describe, expect, it } from "vitest";
import {
  emptyLeakCreateDraft,
  toCreateForm,
  toEditDraft,
  toUpdateForm,
  validateLeakCreate,
  type LeakPlanCreateDraft
} from "../types";
const draft = (
  over: Partial<LeakPlanCreateDraft> = {}
): LeakPlanCreateDraft => ({
  ...emptyLeakCreateDraft(),
  planMan: "吴立新",
  planMonth: 11,
  planBeginTimeString: "2026-11-05",
  planEndTimeString: "2026-11-30",
  leakTarget: "DN300 主管线",
  ...over
});
describe("leak/types validateLeakCreate", () => {
  it("完整表单通过（0 错误）", () => {
    expect(validateLeakCreate(draft())).toEqual([]);
  });
  it("四个必填缺失分别报错（人员/月份/起止/对象）", () => {
    const errors = validateLeakCreate(emptyLeakCreateDraft());
    expect(errors).toContain("请填写计划安排人员");
    expect(errors).toContain("请选择月份");
    expect(errors).toContain("请选择计划开始时间");
    expect(errors).toContain("请选择计划结束时间");
    expect(errors).toContain("请填写测漏对象");
  });
  it("开始晚于结束被拦截", () => {
    const errors = validateLeakCreate(
      draft({ planBeginTimeString: "2026-12-01" })
    );
    expect(errors).toContain("计划开始时间不能晚于结束时间");
  });
  it("位置 leakArea 非必填（老表单由地图选点回填，现手填可空）", () => {
    expect(validateLeakCreate(draft({ leakArea: "" }))).toEqual([]);
  });
});
describe("leak/types toCreateForm", () => {
  it("键齐且月份转字符串", () => {
    const form = toCreateForm(draft(), "ID-1");
    expect(form.leakPlanId).toBe("ID-1");
    expect(form.planMonth).toBe("11");
    expect(form.planBeginTimeString).toBe("2026-11-05");
    expect(form.leakTarget).toBe("DN300 主管线");
  });
  it("空值字段不下发（对齐老 insertSelective 语义）", () => {
    const form = toCreateForm(
      draft({ leakLine: "", leakContent: "", leakArea: "" }),
      "ID-2"
    );
    expect(form).not.toHaveProperty("leakLine");
    expect(form).not.toHaveProperty("leakContent");
    expect(form).not.toHaveProperty("leakArea");
  });
  it("planMonth 为空串时不下发", () => {
    const form = toCreateForm(draft({ planMonth: "" }), "ID-3");
    expect(form).not.toHaveProperty("planMonth");
  });
  it("地图范围 mapScope 有值时下发（新建也能带图）", () => {
    const scope = '{"linearea":"A","polygon":[{"x":1,"y":2}]}';
    const form = toCreateForm(draft({ mapScope: scope }), "ID-4");
    expect(form.mapScope).toBe(scope);
  });
});
describe("leak/types toUpdateForm", () => {
  it("与新建同键，带 leakPlanId 与 mapScope（空值仍不下发）", () => {
    const form = toUpdateForm(
      draft({ mapScope: '{"linearea":"A"}', leakContent: "" }),
      "ID-9"
    );
    expect(form.leakPlanId).toBe("ID-9");
    expect(form.mapScope).toBe('{"linearea":"A"}');
    expect(form).not.toHaveProperty("leakContent");
  });
});
describe("leak/types toEditDraft", () => {
  it("详情/列表行回填为弹窗初值（月份字符串转数字）", () => {
    const draftFromRow = toEditDraft({
      planMan: "吴立新",
      planMonth: 9,
      planBeginTimeString: "2016-09-01",
      planEndTimeString: "2016-09-30",
      leakArea: "杨庄片区",
      leakLine: "1号线",
      leakTarget: "DN300",
      leakContent: "排查",
      mapScope: '{"linearea":"杨庄片区"}'
    });
    expect(draftFromRow).toEqual({
      planMan: "吴立新",
      planMonth: 9,
      planBeginTimeString: "2016-09-01",
      planEndTimeString: "2016-09-30",
      leakArea: "杨庄片区",
      leakLine: "1号线",
      leakTarget: "DN300",
      leakContent: "排查",
      mapScope: '{"linearea":"杨庄片区"}'
    });
  });
  it("月份非 1..12 / 空值一律留空，不把脏值塞进下拉", () => {
    const base = {
      planMan: null,
      planBeginTimeString: null,
      planEndTimeString: null,
      leakArea: null,
      leakLine: null,
      leakTarget: null,
      leakContent: null,
      mapScope: null
    };
    expect(toEditDraft({ ...base, planMonth: 13 }).planMonth).toBe("");
    expect(toEditDraft({ ...base, planMonth: null }).planMonth).toBe("");
    expect(toEditDraft({ ...base, planMonth: 12 }).planMonth).toBe(12);
  });
});
