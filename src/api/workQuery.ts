import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export type WorkRow = Record<string, unknown>;
export interface WorkPage {
  dataList: WorkRow[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface WorkListQuery {
  pageNo?: number;
  pageSize?: number;
  taskStatus?: string;
  startTime?: string;
  endTime?: string;
  keyword?: string;
}
export type WorkDomainKey =
  | "leak"
  | "equip"
  | "repair"
  | "illRunWater"
  | "location"
  | "waterSupply";
interface WorkDomainEndpoint {
  listOp: string;
  detailOp: string;
  path: string;
  pk: string;
}
export const workEndpoints: Record<WorkDomainKey, WorkDomainEndpoint> = {
  leak: {
    listOp: "workQuery.leak.listPage",
    detailOp: "workQuery.leak.detail",
    path: "/workLeak",
    pk: "Leak_ID"
  },
  equip: {
    listOp: "workQuery.equip.listPage",
    detailOp: "workQuery.equip.detail",
    path: "/workEquip",
    pk: "RepairForm_ID"
  },
  repair: {
    listOp: "workQuery.repair.listPage",
    detailOp: "workQuery.repair.detail",
    path: "/workRepair",
    pk: "Repair_ID"
  },
  illRunWater: {
    listOp: "workQuery.illRunWater.listPage",
    detailOp: "workQuery.illRunWater.detail",
    path: "/workIllRunWater",
    pk: "RiunWateForm_ID"
  },
  location: {
    listOp: "workQuery.location.listPage",
    detailOp: "workQuery.location.detail",
    path: "/workLocation",
    pk: "Location_ID"
  },
  waterSupply: {
    listOp: "workQuery.waterSupply.listPage",
    detailOp: "workQuery.waterSupply.detail",
    path: "/workWaterSupply",
    pk: "CutWater_ID"
  }
};
export const workDomainKeys = Object.keys(workEndpoints) as WorkDomainKey[];
export function buildWorkListQuery(
  query: WorkListQuery
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (query.pageNo) out.pageNo = query.pageNo;
  if (query.pageSize) out.pageSize = query.pageSize;
  if (query.taskStatus) out.taskStatus = query.taskStatus;
  if (query.startTime) out.startTime = query.startTime;
  if (query.endTime) out.endTime = query.endTime;
  if (query.keyword) out.keyword = query.keyword;
  return out;
}
export function workListPage(
  domain: WorkDomainKey,
  query: WorkListQuery,
  signal?: AbortSignal
): Promise<Outcome<WorkPage>> {
  const ep = workEndpoints[domain];
  return callApi<WorkPage>(
    {
      opId: ep.listOp,
      method: "get",
      path: `${ep.path}/listPage`,
      query: buildWorkListQuery(query),
      signal
    },
    "object"
  );
}
export async function workDetail(
  domain: WorkDomainKey,
  id: string,
  signal?: AbortSignal
): Promise<Outcome<WorkRow | null>> {
  const ep = workEndpoints[domain];
  const outcome = await callApi<WorkRow>(
    {
      opId: ep.detailOp,
      method: "get",
      path: `${ep.path}/detail`,
      query: { id },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data ?? null;
  return { ...outcome, data, noData: data === null };
}
export function rowPrimaryKey(domain: WorkDomainKey, row: WorkRow): string {
  const value = row[workEndpoints[domain].pk];
  return value === null || value === undefined ? "" : String(value);
}
