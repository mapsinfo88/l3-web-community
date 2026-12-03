import { asStatus, type LeakPlanListItem } from "./types";
import type { LeakActionKey } from "./status";
export const LEAK_MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);
export const LEAK_BADGE_KEYS = [
  "draft",
  "pending",
  "approved",
  "assigned",
  "completed"
] as const;
export const LEAK_BATCH_ACTIONS: LeakActionKey[] = [
  "submit",
  "delete",
  "approve"
];
export type LeakColumnKind =
  | "text"
  | "status"
  | "flow"
  | "detail"
  | "month"
  | "audit"
  | "area"
  | "genTask";
export interface LeakColumn {
  key: string;
  label: string;
  kind: LeakColumnKind;
  prop?: string;
  width?: number;
  minWidth?: number;
  showOverflowTooltip?: boolean;
  align?: "right" | "center";
}
export const LEAK_COLUMNS: LeakColumn[] = [
  { key: "planMan", label: "计划安排人员", kind: "text", minWidth: 100 },
  { key: "planMonth", label: "月份", kind: "month", width: 76 },
  {
    key: "planBeginTimeString",
    label: "计划开始时间",
    kind: "text",
    prop: "planBeginTimeString",
    minWidth: 104
  },
  {
    key: "planEndTimeString",
    label: "计划结束时间",
    kind: "text",
    prop: "planEndTimeString",
    minWidth: 104
  },
  {
    key: "leakTarget",
    label: "测漏对象",
    kind: "text",
    prop: "leakTarget",
    minWidth: 90,
    showOverflowTooltip: true
  },
  {
    key: "leakContent",
    label: "测漏内容",
    kind: "text",
    prop: "leakContent",
    minWidth: 110,
    showOverflowTooltip: true
  },
  {
    key: "isSubmit",
    label: "是否审批",
    kind: "audit",
    width: 84,
    align: "center"
  },
  {
    key: "approveReason",
    label: "审批意见",
    kind: "text",
    prop: "approveReason",
    minWidth: 90,
    showOverflowTooltip: true
  },
  { key: "leakArea", label: "测漏区域/线路", kind: "area", minWidth: 150 },
  {
    key: "dealCondition",
    label: "执行情况",
    kind: "text",
    prop: "dealCondition",
    minWidth: 90,
    showOverflowTooltip: true
  },
  {
    key: "generateTask",
    label: "生成任务单",
    kind: "genTask",
    minWidth: 108,
    align: "center"
  }
];
export function leakMonthText(month: number | null): string {
  return month === null ? "" : `${month}月份`;
}
export type LeakAuditMark = "none" | "approved" | "rejected";
export function leakAuditMark(isSubmit: number | null): LeakAuditMark | null {
  if (isSubmit === 1 || isSubmit === 2) return "none";
  if (isSubmit === 3) return "approved";
  if (isSubmit === 4) return "rejected";
  return null;
}
export const AUDIT_LABEL: Record<LeakAuditMark, string> = {
  none: "没有审批",
  approved: "审核通过",
  rejected: "审核未通过"
};
export type LeakGenTaskMark = "ready" | "done" | "blocked";
export const LEAK_CONDITION_APPROVED = "已审批";
export function leakGenTaskMark(
  isSubmit: number | null,
  generateTaskStatus: number | null,
  dealCondition: string | null
): LeakGenTaskMark {
  if (generateTaskStatus === 2) return "done";
  if (isSubmit === 3 && dealCondition === LEAK_CONDITION_APPROVED)
    return "ready";
  return "blocked";
}
export const GEN_TASK_LABEL: Record<LeakGenTaskMark, string> = {
  ready: "可生成任务单",
  done: "已生成任务单",
  blocked: "不可生成任务单"
};
export function leakFlowText(
  row: Pick<LeakPlanListItem, "flowTaskName" | "flowTaskId" | "processId">
): string {
  if (row.flowTaskName) return row.flowTaskName;
  if (row.flowTaskId) return "待办（节点名缺失）";
  if (row.processId) return "流程已结束";
  return "未推流程";
}
export function leakTasksEmptyText(status: unknown): string {
  switch (asStatus(status)) {
    case "draft":
      return "计划还是草稿：提交并通过审批后，才能生成任务单";
    case "pending":
      return "该计划还在审批中：审批通过后点「生成任务单」才会产生任务单";
    case "rejected":
      return "计划已被驳回：重新提交并通过审批后才会生成任务单";
    case "approved":
      return "还没有任务单：从下方动作条点「生成任务单」创建";
    case "generated":
    case "assigned":
    case "completed":
    case "unfinished":
      return "状态显示已生成任务，但没查到任务单明细：请重试，仍为空请核对数据";
    default:
      return "该计划没有任务单";
  }
}
export type LeakTaskColumnKind =
  | "selection"
  | "text"
  | "month"
  | "man"
  | "area"
  | "send"
  | "status"
  | "delay";
export interface LeakTaskColumn {
  key: string;
  label: string;
  kind: LeakTaskColumnKind;
  prop?: string;
  width?: number;
  minWidth?: number;
  showOverflowTooltip?: boolean;
  fixed?: "left" | "right";
}
export const LEAK_TASK_COLUMNS: LeakTaskColumn[] = [
  { key: "select", label: "", kind: "selection", width: 40, fixed: "left" },
  {
    key: "planMan",
    label: "计划安排人员",
    kind: "text",
    prop: "planMan",
    minWidth: 100,
    showOverflowTooltip: true
  },
  {
    key: "leakMan",
    label: "测漏人员",
    kind: "man",
    prop: "leakMan",
    minWidth: 88,
    showOverflowTooltip: true
  },
  { key: "planMonth", label: "月份", kind: "month", width: 70 },
  {
    key: "planBeginTimeString",
    label: "计划开始时间",
    kind: "text",
    prop: "planBeginTimeString",
    width: 100
  },
  {
    key: "planEndTimeString",
    label: "计划结束时间",
    kind: "text",
    prop: "planEndTimeString",
    width: 100
  },
  {
    key: "leakTarget",
    label: "测漏对象",
    kind: "text",
    prop: "leakTarget",
    minWidth: 100,
    showOverflowTooltip: true
  },
  {
    key: "leakContent",
    label: "测漏内容",
    kind: "text",
    prop: "leakContent",
    minWidth: 110,
    showOverflowTooltip: true
  },
  {
    key: "leakArea",
    label: "测漏区域/线路",
    kind: "area",
    minWidth: 140
  },
  { key: "isSend", label: "是否分配", kind: "send", width: 80 },
  { key: "taskStatus", label: "任务状态", kind: "status", width: 84 },
  {
    key: "finishRatie",
    label: "完成情况",
    kind: "text",
    prop: "finishRatie",
    width: 90
  },
  {
    key: "undoneReason",
    label: "未完成原因",
    kind: "text",
    prop: "undoneReason",
    minWidth: 120,
    showOverflowTooltip: true
  },
  {
    key: "deadlineString",
    label: "截止时间",
    kind: "text",
    prop: "deadlineString",
    width: 132
  },
  { key: "isDelay", label: "超时", kind: "delay", width: 76 }
];
export function leakSendText(isSend: unknown): "是" | "否" {
  return Number(isSend) === 1 ? "是" : "否";
}
export function leakTaskEmptyText(filters: { leakMan: string }): string {
  if (filters.leakMan.trim()) {
    return "该测漏人员名下没有任务单：清空测漏人员后重试";
  }
  return "库里还没有任务单：计划走完「审批通过 → 生成任务单」后才会出现";
}
