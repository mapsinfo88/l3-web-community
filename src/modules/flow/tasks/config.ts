import type { BpmTaskScope } from "@/api/bpmRuntime";
export interface BpmTaskTab {
  name: BpmTaskScope;
  label: string;
  hint: string;
}
export const BPM_TASK_TABS: BpmTaskTab[] = [
  {
    name: "todo",
    label: "待办",
    hint: "指派给我、我的候选组，以及未配办理人的历史任务"
  },
  {
    name: "candidate",
    label: "可办",
    hint: "任务无办理人、且候选范围里有我 —— 该我办但还没人认领（老「可办业务」）"
  },
  { name: "done", label: "已办", hint: "我办理过的任务（近 200 条）" },
  { name: "started", label: "我发起", hint: "我发起的流程实例（近 200 条）" },
  { name: "involved", label: "我参与", hint: "我参与过的流程实例（近 200 条）" }
];
export const BPM_FLOW_SCOPES: BpmTaskScope[] = ["started", "involved"];
export function isFlowScope(scope: BpmTaskScope): boolean {
  return BPM_FLOW_SCOPES.includes(scope);
}
