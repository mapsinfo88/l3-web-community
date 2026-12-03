import type { KpiReportKey } from "@/api/kpi";
export interface KpiColumn {
  key: string;
  label: string;
  kind: "count" | "rate";
  width?: string;
}
export interface KpiTab {
  key: KpiReportKey;
  path: string;
  title: string;
  personLabel: string;
  columns: KpiColumn[];
  note: string;
}
export const kpiTabs: KpiTab[] = [
  {
    key: "repairTimely",
    path: "/kpi/repair-timely",
    title: "抢修及时性",
    personLabel: "抢修人员",
    columns: [
      { key: "finishTaskTimes", label: "抢修任务合格任务", kind: "count" },
      { key: "totalTaskTimes", label: "抢修总任务", kind: "count" },
      { key: "rate", label: "任务完成率", kind: "rate" }
    ],
    note: "rate＝FINISH_TASK_TIMES / TOTAL_TASK_TIMES（workRepar_month_kpi_v）。"
  },
  {
    key: "leakTimely",
    path: "/kpi/leak-deal-timely",
    title: "漏损处理及时性",
    personLabel: "技术人员",
    columns: [
      { key: "finishTaskTimes", label: "任务合格任务", kind: "count" },
      { key: "totalTaskTimes", label: "总任务", kind: "count" },
      { key: "rate", label: "任务完成率", kind: "rate" }
    ],
    note: "rate＝FINISH_TASK_TIMES / TOTAL_TASK_TIMES（leak_month_kpi_v）；这张视图同时有 leak_Man_id 与 LEAK_MAN。"
  },
  {
    key: "valveTimely",
    path: "/kpi/valve-deal-timely",
    title: "阀门处理及时性",
    personLabel: "阀门人员",
    columns: [
      { key: "finishTaskTimes", label: "任务合格任务", kind: "count" },
      { key: "totalTaskTimes", label: "总任务", kind: "count" },
      { key: "rate", label: "任务完成率", kind: "rate" }
    ],
    note: "完成率＝合格任务数 / 总任务数；执行人缺失时本页只显示姓名。"
  },
  {
    key: "inspectionAbnormal",
    path: "/kpi/routing-break-timely",
    title: "巡检异常处理及时性",
    personLabel: "巡检人员",
    columns: [
      { key: "totalTaskTimes", label: "违章跑水总任务", kind: "count" },
      { key: "finishTaskTimes", label: "按时完成任务", kind: "count" },
      { key: "rate", label: "任务完成率", kind: "rate" }
    ],
    note: "rate＝FINISH_TASK_TIMES / TOTAL_TASK_TIMES（workill_month_kpi_v）；列序先总任务、后按时完成。"
  },
  {
    key: "inspectionFinish",
    path: "/kpi/routing-task-finish",
    title: "巡检任务完成率",
    personLabel: "巡检人员",
    columns: [
      { key: "taskTimes", label: "合格任务", kind: "count" },
      { key: "totalTaskTimes", label: "总任务", kind: "count" },
      { key: "rate", label: "任务完成率", kind: "rate" }
    ],
    note: "rate＝TASK_TIMES / TOTAL_TASK_TIMES（routing_month_kpi_v）；分子是 TASK_TIMES，不是 FINISH_TASK_TIMES。"
  },
  {
    key: "dispatchEvent",
    path: "/kpi/dispatch-event-deal",
    title: "调度事件处理统计",
    personLabel: "调度人员",
    columns: [
      { key: "qualifiedOrder", label: "合格派单数", kind: "count" },
      { key: "orderTotals", label: "派单总数", kind: "count" },
      { key: "rate", label: "事件处理效率", kind: "rate" }
    ],
    note: "rate＝QUALIFIED_ORDER / ORDER_TOTALS（dispatch_eventdeal_kpi_v）；接口同时回 rebackRate，本表不展示退单率。"
  },
  {
    key: "dispatchReback",
    path: "/kpi/dispatch-charge-back",
    title: "调度退单统计",
    personLabel: "调度人员",
    columns: [
      { key: "rebackTimes", label: "退单次数", kind: "count" },
      { key: "orderTotals", label: "派单总数", kind: "count" },
      { key: "rebackRate", label: "退单率", kind: "rate" }
    ],
    note: "rebackRate＝REBACK_TIMES / ORDER_TOTALS（与 NB-KPI-06 同一张视图换列）；这条接口只回 rebackRate。"
  }
];
export function kpiTabForPath(path: string): KpiTab | undefined {
  return kpiTabs.find(tab => tab.path === path);
}
export function kpiTabFor(key: KpiReportKey): KpiTab {
  const tab = kpiTabs.find(item => item.key === key);
  if (!tab) throw new Error(`未知的 KPI 报表：${key}`);
  return tab;
}
const pad = (value: number) => String(value).padStart(2, "0");
export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}`;
}
