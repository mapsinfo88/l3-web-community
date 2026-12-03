import { describe, expect, it } from "vitest";
import { joinNodeForms, rendererLabel } from "../formBinding";
import type { BpmFormBinding } from "@/api/bpmDesign";
const FORM_IDS = ["work_leak_fill", "work_equip_fill", "work_repair"];
function row(p: Partial<BpmFormBinding>): BpmFormBinding {
  return { nodeId: "n1", ...p } as BpmFormBinding;
}
describe("joinNodeForms", () => {
  it("formType 直接是表单 id → 可用新渲染器", () => {
    const m = joinNodeForms(
      [row({ nodeId: "UserTask30", formType: "work_leak_fill" })],
      FORM_IDS
    );
    const v = m.get("UserTask30")!;
    expect(v.renderer).toBe("schema");
    expect(v.formId).toBe("work_leak_fill");
  });
  it("真库形态：FORMTYPE=1 + 老 JSP → 回落到 legacy，不假装有新表单", () => {
    const m = joinNodeForms(
      [
        row({
          nodeId: "UserTask31",
          formType: "1",
          startFormUrl: "/leak/go2LeakTask.mvc",
          legacyUrl: "/leak/go2LeakTask.mvc"
        })
      ],
      FORM_IDS
    );
    const v = m.get("UserTask31")!;
    expect(v.renderer).toBe("legacy");
    expect(v.formId).toBeNull();
    expect(v.legacyUrl).toBe("/leak/go2LeakTask.mvc");
  });
  it("老 URL 末段与表单 id 同名时认定为新表单（确定情形，不做模糊匹配）", () => {
    const m = joinNodeForms(
      [
        row({
          nodeId: "n2",
          formType: "1",
          legacyUrl: "/x/work_equip_fill?t=1"
        })
      ],
      FORM_IDS
    );
    expect(m.get("n2")!.formId).toBe("work_equip_fill");
    expect(m.get("n2")!.renderer).toBe("schema");
  });
  it("FORMTYPE=-1 表示该节点无表单", () => {
    const m = joinNodeForms([row({ nodeId: "n3", formType: "-1" })], FORM_IDS);
    expect(m.get("n3")!.renderer).toBe("none");
  });
  it("空输入不炸，返回空表", () => {
    expect(joinNodeForms(null, null).size).toBe(0);
    expect(joinNodeForms([], FORM_IDS).size).toBe(0);
  });
  it("缺失 nodeId 的行被忽略（避免生成无法定位的条目）", () => {
    const m = joinNodeForms(
      [row({ nodeId: "" }), row({ nodeId: "ok" })],
      FORM_IDS
    );
    expect(m.size).toBe(1);
    expect(m.has("ok")).toBe(true);
  });
  it("文案：三种状态各一句话", () => {
    expect(rendererLabel(undefined)).toContain("未配置");
    expect(
      rendererLabel({
        nodeId: "a",
        nodeName: "",
        legacyUrl: "/a",
        formId: "work_repair",
        renderer: "schema"
      })
    ).toContain("work_repair");
    expect(
      rendererLabel({
        nodeId: "a",
        nodeName: "",
        legacyUrl: "/a",
        formId: null,
        renderer: "legacy"
      })
    ).toContain("业务表单");
    expect(
      rendererLabel({
        nodeId: "a",
        nodeName: "",
        legacyUrl: null,
        formId: null,
        renderer: "none"
      })
    ).toContain("无业务表单");
  });
});
