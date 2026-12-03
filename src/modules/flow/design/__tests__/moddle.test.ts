import { describe, expect, it } from "vitest";
import { BpmnModdle } from "bpmn-moddle";
import { L3_MODDLE } from "../modeler";
describe("l3 扩展命名空间", () => {
  const build = () => {
    const moddle = new BpmnModdle({ l3: L3_MODDLE });
    const task = moddle.create("bpmn:UserTask", {
      id: "task_1",
      name: "三人会签"
    });
    task.extensionElements = moddle.create("bpmn:ExtensionElements", {
      values: [
        moddle.create("l3:Countersign", {
          mode: "ratio",
          ratio: "0.5",
          type: "user",
          value: "u1,u2,u3"
        })
      ]
    });
    const process = moddle.create("bpmn:Process", {
      id: "p1",
      flowElements: [task]
    });
    const definitions = moddle.create("bpmn:Definitions", {
      id: "d1",
      rootElements: [process]
    });
    return { moddle, definitions };
  };
  it("会签属性写进 XML 且可回读", async () => {
    const { moddle, definitions } = build();
    const { xml } = await moddle.toXML(definitions, { format: false });
    expect(xml).toContain("<l3:countersign");
    expect(xml).toContain('mode="ratio"');
    expect(xml).toContain('ratio="0.5"');
    expect(xml).toContain('value="u1,u2,u3"');
    const { rootElement } = await moddle.fromXML(xml);
    const task = rootElement.rootElements[0].flowElements[0];
    const values = task.extensionElements.values;
    expect(values).toHaveLength(1);
    expect(values[0].$type).toBe("l3:Countersign");
    expect(values[0].mode).toBe("ratio");
    expect(values[0].ratio).toBe("0.5");
    expect(values[0].value).toBe("u1,u2,u3");
  });
  it("办理人与会签可以共存于扩展属性", async () => {
    const { moddle, definitions } = build();
    const task = definitions.rootElements[0].flowElements[0];
    task.extensionElements.values.push(
      moddle.create("l3:Assignee", { type: "user", value: "u9" })
    );
    const { xml } = await moddle.toXML(definitions, { format: false });
    expect(xml).toContain("<l3:assignee");
    expect(xml).toContain("<l3:countersign");
    const { rootElement } = await moddle.fromXML(xml);
    const values =
      rootElement.rootElements[0].flowElements[0].extensionElements.values;
    expect(values.map((item: { $type: string }) => item.$type)).toEqual([
      "l3:Countersign",
      "l3:Assignee"
    ]);
  });
  it("节点变量与催办规则写进 XML 且可回读", async () => {
    const { moddle, definitions } = build();
    const task = definitions.rootElements[0].flowElements[0];
    task.extensionElements.values.push(
      moddle.create("l3:Variables", {
        values: [moddle.create("l3:Variable", { name: "flag", value: "1" })]
      }),
      moddle.create("l3:Overdue", { days: "2", users: "u1,u2" })
    );
    const { xml } = await moddle.toXML(definitions, { format: false });
    expect(xml).toContain("<l3:variables");
    expect(xml).toContain('<l3:variable name="flag" value="1"');
    expect(xml).toContain('<l3:overdue days="2" users="u1,u2"');
    const { rootElement } = await moddle.fromXML(xml);
    const values =
      rootElement.rootElements[0].flowElements[0].extensionElements.values;
    const vars = values.find(
      (item: { $type: string }) => item.$type === "l3:Variables"
    );
    expect(vars.values[0].name).toBe("flag");
    expect(vars.values[0].value).toBe("1");
    const overdue = values.find(
      (item: { $type: string }) => item.$type === "l3:Overdue"
    );
    expect(overdue.days).toBe("2");
    expect(overdue.users).toBe("u1,u2");
  });
});
