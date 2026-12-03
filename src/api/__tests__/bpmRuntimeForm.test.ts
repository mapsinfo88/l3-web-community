import { describe, expect, it } from "vitest";
import { asTaskForm } from "@/api/bpmRuntime";
describe("F1 业务表单绑定解析", () => {
  it("有 legacyUrl 时原样返回，办理表单优先", () => {
    const form = asTaskForm({
      nodeId: "UserTask30",
      nodeName: "巡检计划审批",
      formType: "1",
      startFormUrl: "/routing/go2RoutingPlan.mvc",
      handleFormUrl: "/routing/go2RoutingApprove.mvc",
      legacyUrl: "/routing/go2RoutingApprove.mvc"
    });
    expect(form).not.toBeNull();
    expect(form?.legacyUrl).toBe("/routing/go2RoutingApprove.mvc");
    expect(form?.nodeName).toBe("巡检计划审批");
  });
  it("null / undefined / 非对象都按无表单处理", () => {
    expect(asTaskForm(null)).toBeNull();
    expect(asTaskForm(undefined)).toBeNull();
    expect(asTaskForm("")).toBeNull();
    expect(asTaskForm(123)).toBeNull();
  });
  it("缺 legacyUrl 的半成品按无表单处理（不能显示打不开的按钮）", () => {
    expect(
      asTaskForm({
        nodeId: "UserTask38",
        startFormUrl: "",
        handleFormUrl: null,
        legacyUrl: "   "
      })
    ).toBeNull();
  });
  it("legacyUrl 两端空白会被裁掉", () => {
    const form = asTaskForm({
      nodeId: "UserTask38",
      legacyUrl: "  /leak/go2LeakTask.mvc  "
    });
    expect(form?.legacyUrl).toBe("/leak/go2LeakTask.mvc");
  });
  it("缺省字段补成 null 而不是 undefined", () => {
    const form = asTaskForm({ legacyUrl: "/x.mvc" });
    expect(form?.nodeId).toBeNull();
    expect(form?.nodeName).toBeNull();
    expect(form?.formType).toBeNull();
    expect(form?.startFormUrl).toBeNull();
    expect(form?.handleFormUrl).toBeNull();
  });
});
