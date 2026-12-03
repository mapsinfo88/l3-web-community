import { planDateText, planTypeText } from "../plan/config";
export type TaskColumnKind =
  | "selection"
  | "text"
  | "planType"
  | "planDate"
  | "route"
  | "man"
  | "arranger"
  | "send"
  | "status"
  | "delay";
export interface TaskColumn {
  key: string;
  label: string;
  kind: TaskColumnKind;
  prop?: string;
  width?: number;
  minWidth?: number;
  fixed?: "left" | "right";
  showOverflowTooltip?: boolean;
}
export const TASK_COLUMNS: TaskColumn[] = [
  { key: "select", label: "", kind: "selection", width: 40, fixed: "left" },
  {
    key: "planMan",
    label: "计划安排人员",
    kind: "arranger",
    minWidth: 96
  },
  {
    key: "routingMan",
    label: "巡检人员",
    kind: "man",
    prop: "routingManName",
    minWidth: 84,
    showOverflowTooltip: true
  },
  { key: "routingType", label: "巡检类型", kind: "planType", width: 84 },
  {
    key: "executeTime",
    label: "执行时间",
    kind: "text",
    prop: "executeTime",
    width: 76
  },
  {
    key: "planBeginTime",
    label: "计划开始时间",
    kind: "planDate",
    prop: "planBeginTime",
    width: 96
  },
  {
    key: "planEndTime",
    label: "计划结束时间",
    kind: "planDate",
    prop: "planEndTime",
    width: 96
  },
  {
    key: "planCreateTime",
    label: "计划安排时间",
    kind: "planDate",
    prop: "planCreateTime",
    width: 96
  },
  {
    key: "routingArea",
    label: "巡检区域/线路",
    kind: "route",
    prop: "routingArea",
    minWidth: 110,
    showOverflowTooltip: true
  },
  { key: "isSend", label: "是否分配", kind: "send", width: 80 },
  { key: "taskStatus", label: "任务状态", kind: "status", width: 78 },
  {
    key: "dealCondition",
    label: "完成情况",
    kind: "text",
    prop: "dealCondition",
    width: 80
  },
  {
    key: "undoneReason",
    label: "未完成原因",
    kind: "text",
    prop: "undoneReason",
    minWidth: 110,
    showOverflowTooltip: true
  },
  {
    key: "deadline",
    label: "截止时间",
    kind: "text",
    prop: "deadline",
    width: 132
  },
  { key: "isDelay", label: "超时", kind: "delay", width: 76 }
];
export const taskDateText = planDateText;
export const taskTypeText = planTypeText;
export function sendText(isSend: unknown): "是" | "否" {
  return Number(isSend) === 1 ? "是" : "否";
}
export function taskManText(name: string | null | undefined): string {
  const s = String(name ?? "").trim();
  return s || "—";
}
export function arrangerText(row: {
  planManName?: string | null;
  planMan?: string | null;
}): string {
  const name = String(row.planManName ?? "").trim();
  if (name) return name;
  const account = String(row.planMan ?? "").trim();
  return account || "—";
}
export function arrangerTip(row: {
  planManName?: string | null;
  planMan?: string | null;
}): string {
  const name = String(row.planManName ?? "").trim();
  const account = String(row.planMan ?? "").trim();
  if (name && account) return `${name}（${account}）`;
  return name || account || "无流程记录，取不到计划发起人";
}
export function cellText(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value).trim();
  return s || "—";
}
export function routeCellText(row: {
  routingArea?: string | null;
  routingLine?: string | null;
}): string {
  const area = String(row.routingArea ?? "").trim();
  const line = String(row.routingLine ?? "").trim();
  if (area && line) return `${area} / ${line}`;
  return area || line || "—";
}
export interface TaskFilterSnapshot {
  routingMan: string;
}
export function taskTableEmptyText(filters: TaskFilterSnapshot): string {
  if (filters.routingMan.trim()) {
    return "该巡检人员名下没有任务单：清空巡检人员后重试";
  }
  return "库里还没有任务单：计划走完「审批 → 生成任务单」后才会出现";
}
