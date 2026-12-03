import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export type KpiReportKey =
  | "repairTimely"
  | "leakTimely"
  | "valveTimely"
  | "inspectionAbnormal"
  | "inspectionFinish"
  | "dispatchEvent"
  | "dispatchReback";
export interface KpiReportRow {
  personId?: string | null;
  personName?: string | null;
  sender?: string | null;
  month?: string | null;
  checkType?: string | null;
  finishTaskTimes?: number | null;
  totalTaskTimes?: number | null;
  taskTimes?: number | null;
  qualifiedOrder?: number | null;
  orderTotals?: number | null;
  rebackTimes?: number | null;
  rate?: number | null;
  rebackRate?: number | null;
}
export interface KpiReportQuery {
  monthStart: string;
  monthEnd?: string;
  checkType?: string;
}
interface KpiEndpoint {
  opId: string;
  path: string;
}
export const KPI_ENDPOINTS: Record<KpiReportKey, KpiEndpoint> = {
  repairTimely: {
    opId: "kpi.report.repairTimely",
    path: "/kpi/repairTimely"
  },
  leakTimely: { opId: "kpi.report.leakTimely", path: "/kpi/leakTimely" },
  valveTimely: { opId: "kpi.report.valveTimely", path: "/kpi/valveTimely" },
  inspectionAbnormal: {
    opId: "kpi.report.inspectionAbnormal",
    path: "/kpi/inspectionAbnormal"
  },
  inspectionFinish: {
    opId: "kpi.report.inspectionFinish",
    path: "/kpi/inspectionFinish"
  },
  dispatchEvent: {
    opId: "kpi.report.dispatchEvent",
    path: "/kpi/dispatchEvent"
  },
  dispatchReback: {
    opId: "kpi.report.dispatchReback",
    path: "/kpi/dispatchReback"
  }
};
function compact(query: KpiReportQuery): Record<string, string> {
  const out: Record<string, string> = { monthStart: query.monthStart };
  if (query.monthEnd && query.monthEnd !== query.monthStart)
    out.monthEnd = query.monthEnd;
  if (query.checkType) out.checkType = query.checkType;
  return out;
}
export async function kpiReport(
  key: KpiReportKey,
  query: KpiReportQuery,
  signal?: AbortSignal
): Promise<Outcome<KpiReportRow[]>> {
  const endpoint = KPI_ENDPOINTS[key];
  const outcome = await callApi<KpiReportRow[]>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      query: compact(query),
      signal
    },
    "array"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: Array.isArray(outcome.data) ? outcome.data : []
  };
}
export function formatKpiRate(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(2)}%`;
}
export function isMonthText(value: string): boolean {
  return /^[0-9]{6}$/.test(value);
}
