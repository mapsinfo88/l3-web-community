import { describe, expect, it } from "vitest";
import {
  BPM_FLOW_SCOPES,
  BPM_TASK_TABS,
  isFlowScope
} from "@/modules/flow/tasks/config";
import type { BpmTaskScope } from "@/api/bpmRuntime";
describe("任务中心页签（0.2.0-flow7 / F2）", () => {
  it("五个页签，含新增的「可办」", () => {
    expect(BPM_TASK_TABS.map(tab => tab.name)).toEqual([
      "todo",
      "candidate",
      "done",
      "started",
      "involved"
    ]);
  });
  it("「可办」对应后端 candidate scope（老「可办业务」）", () => {
    const candidate = BPM_TASK_TABS.find(tab => tab.name === "candidate");
    expect(candidate).toBeDefined();
    expect(candidate?.label).toBe("可办");
    expect(candidate?.hint).toContain("可办业务");
  });
  it("页签 name 都能被 BpmTaskScope 类型接受", () => {
    const scopes: BpmTaskScope[] = [
      "todo",
      "candidate",
      "done",
      "started",
      "involved"
    ];
    expect(BPM_TASK_TABS.map(tab => tab.name)).toEqual(scopes);
  });
  it("页签 label 不重复", () => {
    const labels = BPM_TASK_TABS.map(tab => tab.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
  it("started/involved 是流程视角（无 taskId，不显示办理）", () => {
    expect(isFlowScope("started")).toBe(true);
    expect(isFlowScope("involved")).toBe(true);
    expect(isFlowScope("todo")).toBe(false);
    expect(isFlowScope("candidate")).toBe(false);
    expect(isFlowScope("done")).toBe(false);
    expect(BPM_FLOW_SCOPES).toEqual(["started", "involved"]);
  });
});
