import { wireTimeToText } from "@/utils/wireTime";
import type { AuthTodoRow } from "@/api/portal";
export const TODO_LIMIT = 8;
export function assigneeText(row: AuthTodoRow): string {
  const value = row?.assignee;
  return value === null || value === undefined || value === ""
    ? "未指派"
    : String(value);
}
export function todoTimeText(row: AuthTodoRow): string {
  const text = wireTimeToText(row?.createTime, "MM-DD HH:mm");
  return text === "" ? "—" : text;
}
export interface TodoSummary {
  total: number;
  unassigned: number;
  assigned: number;
}
export function summarizeTodos(rows: readonly AuthTodoRow[]): TodoSummary {
  const unassigned = rows.filter(row => assigneeText(row) === "未指派").length;
  return {
    total: rows.length,
    unassigned,
    assigned: rows.length - unassigned
  };
}
