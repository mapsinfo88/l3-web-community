import type { FlowAction } from "./config";
export interface ActionInputs {
  planId: string;
  taskRowId: string;
  flowTaskId: string;
  man: string;
  approveReason: string;
  isSubmit: string;
}
export type InputKey = keyof ActionInputs;
export const APPROVE_DECISIONS: {
  value: string;
  label: string;
}[] = [
  { value: "3", label: "同意（isSubmit=3 审批通过）" },
  { value: "4", label: "退回（isSubmit=4 审批不通过）" }
];
const inputFor = (key: string, planIdParam: string): InputKey => {
  if (key === planIdParam) return "planId";
  if (key === "taskId") return "flowTaskId";
  if (key.endsWith("TaskId")) return "taskRowId";
  if (key === "approveReason") return "approveReason";
  if (key === "isSubmit") return "isSubmit";
  return "man";
};
const jsonValueFor = (key: string, planIdParam: string, i: ActionInputs) =>
  i[inputFor(key, planIdParam)] ?? "";
export function requiredInputs(
  action: FlowAction,
  planIdParam: string
): InputKey[] {
  const keys = new Set<InputKey>();
  for (const param of action.params) {
    if (isJsonParam(param)) {
      for (const key of action.jsonKeys ?? [])
        keys.add(inputFor(key, planIdParam));
    } else {
      keys.add(inputFor(param, planIdParam));
    }
  }
  return [...keys];
}
function isJsonParam(param: string) {
  return param.endsWith("Json");
}
export function buildJsonParam(
  keys: string[],
  planIdParam: string,
  i: ActionInputs,
  batch?: ActionInputs[]
): string {
  const items = batch && batch.length > 0 ? batch : [i];
  return JSON.stringify(
    items.map(item => {
      const one: Record<string, string> = {};
      for (const key of keys) one[key] = jsonValueFor(key, planIdParam, item);
      return one;
    })
  );
}
export function buildActionForm(
  action: FlowAction,
  planIdParam: string,
  i: ActionInputs,
  batch?: ActionInputs[]
): Record<string, string> {
  const form: Record<string, string> = {};
  for (const param of action.params) {
    form[param] = isJsonParam(param)
      ? buildJsonParam(action.jsonKeys ?? [], planIdParam, i, batch)
      : jsonValueFor(param, planIdParam, i);
  }
  return form;
}
export function manParamOf(action: FlowAction, planIdParam: string): string {
  return (
    action.params.find(
      p =>
        !isJsonParam(p) &&
        p !== planIdParam &&
        p !== "taskId" &&
        p !== "isSubmit" &&
        p !== "approveReason"
    ) ?? ""
  );
}
export function textResult(text: string): {
  state: "success" | "failed" | "unknown";
  text: string;
} {
  const value = (text ?? "").trim();
  if (value === "修改成功" || value === "添加成功")
    return { state: "success", text: value };
  if (value === "修改失败" || value === "添加失败")
    return { state: "failed", text: value };
  return { state: "unknown", text: value };
}
export function fieldValue(
  record: Record<string, unknown> | null,
  key: string
): string {
  if (!record) return "";
  const exact = record[key];
  if (exact !== undefined && exact !== null) return stringifyCell(exact);
  const normalized = normalizeKey(key);
  for (const [name, value] of Object.entries(record)) {
    if (
      normalizeKey(name) === normalized &&
      value !== null &&
      value !== undefined
    )
      return stringifyCell(value);
  }
  return "";
}
const normalizeKey = (key: string) => key.replace(/_/g, "").toLowerCase();
export function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
export function judgmentResult(text: string): {
  state: "own" | "none" | "unknown";
  text: string;
} {
  const value = (text ?? "").trim();
  if (value === "1") return { state: "own", text: value };
  if (value === "-1") return { state: "none", text: value };
  return { state: "unknown", text: value };
}
