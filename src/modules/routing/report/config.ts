import { routingInspectors, type RawList } from "@/api/flow";
import { isFailure } from "@/api/adapters/envelope";
export interface ReportColumn {
  key: string;
  label: string;
  width?: string;
}
export const dayColumns: ReportColumn[] = [
  { key: "userName", label: "员工编号", width: "110" },
  { key: "realName", label: "员工姓名", width: "110" },
  { key: "deptName", label: "所属部门", width: "150" },
  { key: "phone", label: "手机号", width: "130" },
  { key: "routingDate", label: "巡检日期", width: "120" },
  { key: "routingTime", label: "巡检时间", width: "110" }
];
export const monthColumns: ReportColumn[] = [
  { key: "deptName", label: "部门名称", width: "200" },
  { key: "routingMonth", label: "月报日期", width: "120" },
  { key: "areaNum", label: "巡检片区数量", width: "130" },
  { key: "taskNum", label: "工作人数", width: "110" }
];
export const eventColumns: ReportColumn[] = [
  { key: "reportTime", label: "上报时间", width: "160" },
  { key: "eventAddr", label: "事件地址", width: "260" },
  { key: "eventDes", label: "隐患描述" }
];
const pad = (value: number) => String(value).padStart(2, "0");
export function todayDate(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}`;
}
export interface InspectorOption {
  value: string;
  label: string;
}
export function inspectorOptions(raw: RawList): InspectorOption[] {
  const rows = (Array.isArray(raw) ? raw : []).flatMap(item =>
    Array.isArray(item) ? item : [item]
  );
  return rows
    .map(row => {
      const record = (row ?? {}) as Record<string, unknown>;
      const value = record.id;
      if (value === null || value === undefined || value === "") return null;
      const name = record.realName ?? record.userName ?? value;
      return { value: String(value), label: String(name) };
    })
    .filter((item): item is InspectorOption => item !== null);
}
export async function loadInspectors(): Promise<{
  options: InspectorOption[];
  error?: string;
}> {
  const outcome = await routingInspectors();
  if (isFailure(outcome)) return { options: [], error: outcome.message };
  return { options: inspectorOptions(outcome.data) };
}
export const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
