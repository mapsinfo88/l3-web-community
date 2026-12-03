import { registerStatusDomain } from "@/shared/workbench/status-registry";
import type { ScopeLabels } from "@/shared/gis/scope/scope";
export type TagType = "info" | "warning" | "success" | "danger" | "primary";
export interface StatusMeta {
  label: string;
  type: TagType;
}
export const PLAN_STATUS: Record<string, StatusMeta> = {
  "1": { label: "待提交", type: "info" },
  "2": { label: "待审批", type: "warning" },
  "3": { label: "已通过", type: "success" },
  "4": { label: "未通过", type: "danger" }
};
export const GENERATE_STATUS: Record<string, StatusMeta> = {
  "0": { label: "不可生成", type: "info" },
  "1": { label: "可生成", type: "success" },
  "2": { label: "已生成", type: "primary" }
};
export const TASK_STATUS: Record<string, StatusMeta> = {
  "-1": { label: "已拒单", type: "danger" },
  "0": { label: "未分配", type: "info" },
  "-4": { label: "未完成", type: "warning" },
  "1": { label: "未执行", type: "warning" },
  "2": { label: "已接单", type: "warning" },
  "3": { label: "已执行", type: "warning" },
  "4": { label: "已完成", type: "success" },
  "5": { label: "已确认", type: "success" }
};
export const IS_SEND: Record<string, StatusMeta> = {
  "0": { label: "未分配", type: "info" },
  "1": { label: "已分配", type: "success" }
};
export const EQUIP_PLAN_DOMAIN = "equip-plan";
export const EQUIP_GENERATE_DOMAIN = "equip-generate";
export const EQUIP_TASK_DOMAIN = "equip-task";
export const EQUIP_IS_SEND_DOMAIN = "equip-is-send";
function toRegistry(map: Record<string, StatusMeta>) {
  return Object.fromEntries(
    Object.entries(map).map(([code, meta]) => [
      code,
      { label: meta.label, tone: meta.type }
    ])
  );
}
for (const [domain, map] of [
  [EQUIP_PLAN_DOMAIN, PLAN_STATUS],
  [EQUIP_GENERATE_DOMAIN, GENERATE_STATUS],
  [EQUIP_TASK_DOMAIN, TASK_STATUS],
  [EQUIP_IS_SEND_DOMAIN, IS_SEND]
] as const) {
  registerStatusDomain(domain, toRegistry(map), {
    emptyLabel: "—",
    unknownLabel: "raw"
  });
}
export const EQUIP_DELAY_DOMAIN = "equip-delay";
registerStatusDomain(EQUIP_DELAY_DOMAIN, {
  "1": { label: "超时", tone: "danger" }
});
export const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  label: `${index + 1}月`,
  value: index + 1
}));
export const PLAN_STATUS_OPTIONS = [
  { label: "待提交", value: 1 },
  { label: "待审批", value: 2 },
  { label: "已通过", value: 3 },
  { label: "未通过", value: 4 }
];
export const TASK_STATUS_LABELS = [
  "未分配",
  "未执行",
  "已接单",
  "已执行",
  "已完成",
  "已确认",
  "未完成",
  "已拒单"
] as const;
export const TASK_STATUS_OPTIONS = TASK_STATUS_LABELS.map(value => ({
  label: value,
  value
}));
export const IS_SEND_OPTIONS = Object.entries(IS_SEND).map(([value, meta]) => ({
  label: meta.label,
  value: Number(value)
}));
export function statusOf(
  map: Record<string, StatusMeta>,
  value: unknown
): StatusMeta {
  if (value === null || value === undefined || value === "") {
    return { label: "—", type: "info" };
  }
  return map[String(value)] ?? { label: String(value), type: "info" };
}
export type EquipColumnKind =
  | "text"
  | "month"
  | "audit"
  | "area"
  | "genTask"
  | "send"
  | "delay";
export interface EquipColumn {
  key: string;
  label: string;
  kind: EquipColumnKind;
  prop?: string;
  width?: number;
  minWidth?: number;
  showOverflowTooltip?: boolean;
  align?: "right" | "center";
  monthSuffix?: string;
}
export const EQUIP_PLAN_COLUMNS: EquipColumn[] = [
  {
    key: "planMan",
    label: "计划安排人员",
    kind: "text",
    prop: "planMan",
    minWidth: 100
  },
  {
    key: "planMonth",
    label: "月份",
    kind: "month",
    width: 76,
    monthSuffix: "月份"
  },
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
    key: "equipContent",
    label: "养护设施",
    kind: "text",
    prop: "equipContent",
    minWidth: 110,
    showOverflowTooltip: true
  },
  {
    key: "equipCount",
    label: "设施数量",
    kind: "text",
    prop: "equipCount",
    width: 80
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
  { key: "equipArea", label: "养护区域/线路", kind: "area", minWidth: 150 },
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
export const EQUIP_APPROVE_COLUMNS: EquipColumn[] = [
  {
    key: "planMan",
    label: "计划安排人员",
    kind: "text",
    prop: "planMan",
    minWidth: 100
  },
  {
    key: "planMonth",
    label: "月份",
    kind: "month",
    width: 70,
    monthSuffix: "月"
  },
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
    key: "equipContent",
    label: "养护设施",
    kind: "text",
    prop: "equipContent",
    minWidth: 110,
    showOverflowTooltip: true
  },
  {
    key: "equipCount",
    label: "设施数量",
    kind: "text",
    prop: "equipCount",
    width: 80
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
    minWidth: 100,
    showOverflowTooltip: true
  },
  { key: "equipArea", label: "养护区域/线路", kind: "area", minWidth: 150 },
  {
    key: "dealCondition",
    label: "执行情况",
    kind: "text",
    prop: "dealCondition",
    minWidth: 90,
    showOverflowTooltip: true
  }
];
export const EQUIP_TASK_COLUMNS: EquipColumn[] = [
  {
    key: "planMan",
    label: "计划安排人员",
    kind: "text",
    prop: "planMan",
    minWidth: 100,
    showOverflowTooltip: true
  },
  {
    key: "equipMan",
    label: "设施维护人员",
    kind: "text",
    prop: "equipMan",
    minWidth: 96,
    showOverflowTooltip: true
  },
  {
    key: "planMonth",
    label: "月份",
    kind: "month",
    width: 70,
    monthSuffix: "月"
  },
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
    key: "equipContent",
    label: "养护设施",
    kind: "text",
    prop: "equipContent",
    minWidth: 110,
    showOverflowTooltip: true
  },
  {
    key: "equipCount",
    label: "设施数量",
    kind: "text",
    prop: "equipCount",
    width: 80
  },
  { key: "equipArea", label: "养护区域/线路", kind: "area", minWidth: 140 },
  { key: "isSend", label: "是否分配", kind: "send", width: 84 },
  {
    key: "taskStatus",
    label: "任务状态",
    kind: "text",
    prop: "taskStatus",
    width: 88
  },
  {
    key: "planDealCondition",
    label: "完成情况",
    kind: "text",
    prop: "planDealCondition",
    minWidth: 90,
    showOverflowTooltip: true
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
    key: "deadlineString",
    label: "截止时间",
    kind: "text",
    prop: "deadlineString",
    width: 132
  },
  { key: "isDelay", label: "超时", kind: "delay", width: 76 }
];
export function equipMonthText(
  month: number | null | undefined,
  suffix = "月"
): string {
  return month === null || month === undefined ? "" : `${month}${suffix}`;
}
export type EquipAuditMark = "none" | "approved" | "rejected";
export function equipAuditMark(
  isSubmit: number | null | undefined
): EquipAuditMark | null {
  if (isSubmit === 1 || isSubmit === 2) return "none";
  if (isSubmit === 3) return "approved";
  if (isSubmit === 4) return "rejected";
  return null;
}
export const EQUIP_AUDIT_LABEL: Record<EquipAuditMark, string> = {
  none: "没有审批",
  approved: "审核通过",
  rejected: "审核未通过"
};
export type EquipGenTaskMark = "ready" | "done" | "blocked";
export function equipGenTaskMark(
  isSubmit: number | null | undefined,
  generateTaskStatus: number | null | undefined
): EquipGenTaskMark {
  if (isSubmit === 3 && generateTaskStatus === 1) return "ready";
  if (isSubmit === 3 && generateTaskStatus === 2) return "done";
  return "blocked";
}
export const EQUIP_GEN_TASK_LABEL: Record<EquipGenTaskMark, string> = {
  ready: "可生成任务单",
  done: "已生成任务单",
  blocked: "不可生成任务单"
};
export const EQUIP_AUDIT_LEGEND: EquipAuditMark[] = [
  "approved",
  "rejected",
  "none"
];
export const EQUIP_GEN_TASK_LEGEND: EquipGenTaskMark[] = [
  "ready",
  "blocked",
  "done"
];
export function equipSendText(isSend: unknown): "是" | "否" | "数据有误" {
  if (isSend === null || isSend === undefined) return "数据有误";
  if (Number(isSend) === 1) return "是";
  if (Number(isSend) === 0) return "否";
  return "数据有误";
}
export type EquipPageKey = "plan" | "approve" | "task";
export interface EquipSelectable {
  isSubmit?: number | null;
  isSend?: number | null;
}
export function equipSelectionDisabled(
  page: EquipPageKey,
  row: EquipSelectable
): boolean {
  if (page === "task") return Number(row.isSend) === 1;
  const isSubmit = Number(row.isSubmit);
  return page === "plan"
    ? isSubmit === 2 || isSubmit === 3
    : isSubmit === 3 || isSubmit === 4;
}
export const equipScopeLabels: ScopeLabels = {
  column: "养护区域 / 线路",
  areaKey: "线路区域",
  lineKey: "线路点",
  thumbAria: "养护范围缩略图",
  editTitle: "选择养护区域 / 线路（地图）",
  readTitle: "查看养护区域 / 线路（地图）",
  areaField: "线路区域",
  lineField: "线路点",
  areaPlaceholder: "如：古城片区",
  linePlaceholder: "如：1 号线 · 闸门井",
  lineColumn: "equip_Line"
};
export function equipPlanEmptyText(planMan: string): string {
  if (planMan.trim()) {
    return `计划安排人员「${planMan.trim()}」名下没有计划：清空该输入框后重试`;
  }
  return "还没有计划：点工具条「添加」新建一条。";
}
export function equipApproveEmptyText(planMan: string): string {
  if (planMan.trim()) {
    return `计划安排人员「${planMan.trim()}」名下没有可审批的计划：清空后重试`;
  }
  return "没有待审批的设施维护计划：计划在计划管理页「提交」后才会进入审批";
}
export function equipTaskEmptyText(equipMan: string): string {
  if (equipMan.trim()) {
    return `设施维护人员「${equipMan.trim()}」名下没有任务单：清空该输入框后重试`;
  }
  return "库里还没有任务单：计划走完「审批通过 → 生成任务单」后才会出现";
}
