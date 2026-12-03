import type { WorkDomainKey } from "@/api/workQuery";
import { showValue } from "@/shared/workbench/display";
import { registerStatusDomain } from "@/shared/workbench/status-registry";
export const DISPATCH_ISREG_DOMAIN = "dispatch-isreg";
registerStatusDomain(DISPATCH_ISREG_DOMAIN, {
  "0": { label: "待立案", tone: "info" },
  "1": { label: "可派工", tone: "warning" },
  "2": { label: "已派单", tone: "success" },
  "-1": { label: "已不予立案", tone: "info" }
});
export type WorkColumnKind = "code" | "text" | "status";
export interface WorkColumn {
  key: string;
  label: string;
  kind: WorkColumnKind;
  width?: number;
  unit?: string;
  hidden?: boolean;
}
export interface WorkDomainView {
  key: WorkDomainKey;
  tab: string;
  table: string;
  columns: WorkColumn[];
  keywordColumns: string;
  limitNote: string;
}
export const workDomainViews: WorkDomainView[] = [
  {
    key: "leak",
    tab: "测漏任务单",
    table: "work_leak",
    columns: [
      { key: "Leak_ID", label: "主键（测漏单）", kind: "code", hidden: true },
      { key: "Code", label: "单号", kind: "text" },
      { key: "Task_State", label: "任务状态", kind: "status", width: 110 },
      { key: "Send_Time", label: "派单时间", kind: "text" },
      { key: "Leak_addr", label: "测漏位置", kind: "text" },
      { key: "OperatorName", label: "接单人", kind: "text" },
      {
        key: "Leak_Limit_Time",
        label: "要求完成时间",
        kind: "text",
        width: 130,
        unit: "天"
      }
    ],
    keywordColumns: "测漏单号、地址、编码",
    limitNote: ""
  },
  {
    key: "equip",
    tab: "设施维护单",
    table: "work_equip",
    columns: [
      {
        key: "RepairForm_ID",
        label: "主键（维护单）",
        kind: "code",
        hidden: true
      },
      { key: "Code", label: "单号", kind: "text" },
      { key: "Task_State", label: "任务状态", kind: "status", width: 110 },
      { key: "Send_Time", label: "派单时间", kind: "text" },
      { key: "Addr", label: "作业地址", kind: "text" },
      { key: "OperatorName", label: "接单人", kind: "text" },
      {
        key: "Repaired_Limit",
        label: "维修时限",
        kind: "text",
        width: 110,
        unit: "小时"
      }
    ],
    keywordColumns: "抢修单号、地址、编码",
    limitNote: "本列是时限（整数，单位小时），与「计划完成时间」不是同一列"
  },
  {
    key: "repair",
    tab: "抢修任务单",
    table: "work_repair",
    columns: [
      { key: "Repair_ID", label: "主键（抢修单）", kind: "code", hidden: true },
      { key: "Code", label: "单号", kind: "text" },
      { key: "Task_State", label: "任务状态", kind: "status", width: 110 },
      { key: "Send_Time", label: "派单时间", kind: "text" },
      { key: "Addr", label: "作业地址", kind: "text" },
      { key: "OperatorName", label: "接单人", kind: "text" },
      {
        key: "Repair_LimitTime",
        label: "时限",
        kind: "text",
        width: 110,
        unit: "天"
      }
    ],
    keywordColumns: "维修单号、地址、编码",
    limitNote: ""
  },
  {
    key: "illRunWater",
    tab: "违章跑水务单",
    table: "work_illrunwater",
    columns: [
      {
        key: "RiunWateForm_ID",
        label: "主键（跑水单）",
        kind: "code",
        hidden: true
      },
      { key: "Code", label: "单号", kind: "text" },
      { key: "Task_State", label: "任务状态", kind: "status", width: 110 },
      { key: "Send_Time", label: "派单时间", kind: "text" },
      { key: "Addr", label: "跑水位置", kind: "text" },
      { key: "OperatorName", label: "接单人", kind: "text" },
      {
        key: "LimitTime",
        label: "要求完成时间",
        kind: "text",
        width: 130,
        unit: "小时"
      }
    ],
    keywordColumns: "巡水单号、地址、编码",
    limitNote: ""
  },
  {
    key: "location",
    tab: "定位任务单",
    table: "work_location",
    columns: [
      {
        key: "Location_ID",
        label: "主键（定位单）",
        kind: "code",
        hidden: true
      },
      { key: "Code", label: "单号", kind: "text" },
      { key: "Task_State", label: "任务状态", kind: "status", width: 110 },
      { key: "Send_Time", label: "派单时间", kind: "text" },
      { key: "Location_Addr", label: "漏点定位", kind: "text" },
      { key: "OperatorName", label: "接单人", kind: "text" },
      {
        key: "Limit_Hour",
        label: "定位时限",
        kind: "text",
        width: 110,
        unit: "小时"
      }
    ],
    keywordColumns: "定位单号、地址、编码",
    limitNote: "本列是时限（整数，单位小时），与「要求完成时间」不是同一列"
  },
  {
    key: "waterSupply",
    tab: "停/通水维护单",
    table: "work_watersupply",
    columns: [
      {
        key: "CutWater_ID",
        label: "主键（停通水单）",
        kind: "code",
        hidden: true
      },
      { key: "Code", label: "单号", kind: "text" },
      { key: "Task_State", label: "任务状态", kind: "status", width: 110 },
      { key: "Send_Time", label: "派单时间", kind: "text" },
      { key: "Addr", label: "作业地址", kind: "text" },
      { key: "OperatorName", label: "接单人", kind: "text" },
      { key: "Plan_End_Time", label: "计划完成时间", kind: "text", width: 150 }
    ],
    keywordColumns: "停水单号、地址、编码",
    limitNote: "本域只提供「计划完成时间」一列"
  }
];
export function workDomainView(key: WorkDomainKey): WorkDomainView {
  return workDomainViews.find(view => view.key === key) ?? workDomainViews[0];
}
export const taskStatusOptions = [
  { value: "-1", label: "已拒单" },
  { value: "1", label: "未执行" },
  { value: "2", label: "已接单" },
  { value: "3", label: "已执行" },
  { value: "4", label: "已完成" },
  { value: "5", label: "已确认" }
];
export function taskStatusLabel(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const hit = taskStatusOptions.find(opt => opt.value === String(value));
  return hit ? hit.label : String(value);
}
export function taskStatusParam(values: string[]): string {
  return values.length > 0 ? values.join(",") : "";
}
export function workCellText(value: unknown, unit?: string): string {
  const text = showValue(value);
  return unit && text !== "—" ? `${text}${unit}` : text;
}
export const detailLabels: Record<string, string> = {
  Task_State: "任务状态",
  Send_Time: "派单时间",
  Finish_Time: "完成时间",
  Process_ID: "流程实例号",
  Leak_addr: "测漏位置",
  Addr: "作业地址",
  Location_Addr: "漏点定位"
};
