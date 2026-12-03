import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import {
  equipGroupMembers,
  equipPlanDetail,
  equipPlanUpdate,
  equipState,
  flowAction,
  type RawList,
  type RawRecord
} from "@/api/flow";
export interface EquipPage<T> {
  dataList: T[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface EquipPlanRow {
  equipPlanId?: string;
  planMan?: string | null;
  planBeginTimeString?: string | null;
  planEndTimeString?: string | null;
  planMonth?: number | null;
  equipContent?: string | null;
  equipCount?: string | null;
  dealCondition?: string | null;
  isSubmit?: number | null;
  approveReason?: string | null;
  equipArea?: string | null;
  equipLine?: string | null;
  generateTaskStatus?: number | null;
  mapScope?: string | null;
  equipPlanCreateTime?: string | null;
  processId?: string | null;
  flowTaskId?: string | null;
  taskId?: string | null;
  taskDefKey?: string | null;
}
export interface EquipTaskRow {
  equipTaskId?: string;
  equipPlanId?: string;
  code?: string | null;
  planMan?: string | null;
  equipMan?: string | null;
  equipManAccount?: string | null;
  planMonth?: number | null;
  planBeginTimeString?: string | null;
  planEndTimeString?: string | null;
  equipContent?: string | null;
  equipCount?: string | null;
  equipArea?: string | null;
  equipLine?: string | null;
  mapScope?: string | null;
  isSend?: number | null;
  taskStatus?: string | null;
  planDealCondition?: string | null;
  dealCondition?: number | null;
  finishRatie?: string | null;
  notFinishRatie?: string | null;
  undoneReason?: string | null;
  createTime?: string | null;
  allotTime?: string | null;
  finishTime?: string | null;
  deadlineString?: string | null;
  isDelay?: number | null;
  delayReason?: string | null;
  equipTaskCreateTime?: string | null;
  flowTaskId?: string | null;
  taskId?: string | null;
  taskDefKey?: string | null;
}
export interface EquipGroup {
  groupId?: string;
  groupName?: string;
}
const asRows = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];
const asCount = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : Number(value) || 0;
async function listPage<T>(
  opId: string,
  path: string,
  query: Record<string, unknown>,
  pageNo: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<Outcome<EquipPage<T>>> {
  const outcome = await callApi<EquipPage<T>>(
    {
      opId,
      method: "get",
      path,
      query: { ...query, pageNo, pageSize },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = outcome.data ?? ({} as EquipPage<T>);
  return {
    ...outcome,
    data: {
      dataList: asRows<T>(page.dataList),
      pageNo: asCount(page.pageNo) || pageNo,
      pageSize: asCount(page.pageSize) || pageSize,
      total: asCount(page.total),
      pages: asCount(page.pages)
    }
  };
}
export function equipPlanList(
  query: {
    planMan?: string;
    planMonth?: number;
    isSubmit?: number;
  },
  pageNo = 1,
  pageSize = 10,
  signal?: AbortSignal
) {
  return listPage<EquipPlanRow>(
    "equip.plan.list",
    "/equip/plan/list.mvc",
    query,
    pageNo,
    pageSize,
    signal
  );
}
export function equipApproveList(
  query: {
    planMan?: string;
    planMonth?: number;
    isSubmit?: number;
  },
  pageNo = 1,
  pageSize = 10,
  signal?: AbortSignal
) {
  return listPage<EquipPlanRow>(
    "equip.approve.list",
    "/equip/approve/list.mvc",
    query,
    pageNo,
    pageSize,
    signal
  );
}
export function equipTaskList(
  query: {
    equipMan?: string;
    planMonth?: number;
    taskStatus?: string;
    isSend?: number;
  },
  pageNo = 1,
  pageSize = 10,
  signal?: AbortSignal
) {
  return listPage<EquipTaskRow>(
    "equip.task.list",
    "/equip/task/list.mvc",
    query,
    pageNo,
    pageSize,
    signal
  );
}
export async function equipPlanTasks(
  equipPlanId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    equipPlanId: string;
    dataList: EquipTaskRow[];
  }>
> {
  const outcome = await callApi<{
    equipPlanId?: string;
    dataList?: unknown;
  }>(
    {
      opId: "equip.planTasks",
      method: "get",
      path: `/equip/plans/${encodeURIComponent(equipPlanId)}/tasks.mvc`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      equipPlanId: outcome.data?.equipPlanId ?? equipPlanId,
      dataList: asRows<EquipTaskRow>(outcome.data?.dataList)
    }
  };
}
export function equipGroups(): Promise<Outcome<EquipGroup[]>> {
  return callApi<EquipGroup[]>(
    { opId: "equip.groups", method: "get", path: "/equip/groups.mvc" },
    "array"
  );
}
export function equipPlanAdd(form: Record<string, string>) {
  return flowAction(
    "equip.go2AddEquipPlan",
    "/equip/go2AddEquipPlan.mvc",
    form
  );
}
export function equipPlanSubmit(
  rows: {
    equipPlanId: string;
    taskId?: string;
  }[]
) {
  return flowAction(
    "equip.go2SubmitEquipPlan",
    "/equip/go2SubmitEquipPlan.mvc",
    {
      equipPlanIdTaskIdJson: JSON.stringify(
        rows.map(r => ({ equipPlanId: r.equipPlanId, taskId: r.taskId ?? "" }))
      )
    }
  );
}
export function equipPlanDelete(
  rows: {
    equipPlanId: string;
    taskId?: string;
  }[]
) {
  return flowAction(
    "equip.go2deleteEquipPlan",
    "/equip/go2deleteEquipPlan.mvc",
    {
      equipPlanIdTaskIdJson: JSON.stringify(
        rows.map(r => ({ equipPlanId: r.equipPlanId, taskId: r.taskId ?? "" }))
      )
    }
  );
}
export function equipPlanGenerateTask(equipPlanId: string, taskId?: string) {
  return flowAction(
    "equip.go2generateEquipTask",
    "/equip/go2generateEquipTask.mvc",
    { equipPlanId, taskId: taskId ?? "" }
  );
}
export function equipPlanApprove(
  rows: {
    equipPlanId: string;
    taskId?: string;
  }[],
  isSubmit: string,
  approveReason: string
) {
  return flowAction(
    "equip.go2ApprovalEquipPlan",
    "/equip/go2ApprovalEquipPlan.mvc",
    {
      equipPlanIdTaskIdJson: JSON.stringify(
        rows.map(r => ({ equipPlanId: r.equipPlanId, taskId: r.taskId ?? "" }))
      ),
      isSubmit,
      approveReason
    }
  );
}
export function equipTaskAllot(
  rows: {
    equipPlanId: string;
    equipTaskId: string;
    taskId?: string;
  }[],
  equipManId: string
) {
  return flowAction("equip.go2EquipTaskAllot", "/equip/go2EquipTaskAllot.mvc", {
    equipPlanIdEquipTaskIdGzlTaskIdJson: JSON.stringify(
      rows.map(r => ({
        equipPlanId: r.equipPlanId,
        equipTaskId: r.equipTaskId,
        taskId: r.taskId ?? ""
      }))
    ),
    equipManId
  });
}
export {
  equipGroupMembers,
  equipPlanDetail,
  equipPlanUpdate,
  equipState,
  type RawList,
  type RawRecord
};
