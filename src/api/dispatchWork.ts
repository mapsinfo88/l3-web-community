import { callApi } from "@/api/adapters/client";
import type { Outcome } from "@/api/adapters/envelope";
import { workEndpoints, type WorkDomainKey } from "@/api/workQuery";
export type WorkFlowAction = "make" | "close" | "refuse";
export interface WorkActionResult {
  result?: string;
  message?: string;
  nextTaskId?: string;
}
const ACTION_NAME: Record<WorkDomainKey, Record<WorkFlowAction, string>> = {
  leak: {
    make: "makeLeakTask",
    close: "finishLeakTask",
    refuse: "refuseLeakTask"
  },
  equip: {
    make: "makeEquipTask",
    close: "finishEquipTask",
    refuse: "refuseEquipTask"
  },
  repair: {
    make: "makeRepairTask",
    close: "finishRepairTask",
    refuse: "refuseRepairTask"
  },
  illRunWater: {
    make: "makeIllRunWaterTask",
    close: "finishIllRunWaterTask",
    refuse: "refuseIllRunWaterTask"
  },
  location: {
    make: "makeLocationTask",
    close: "finishLocationTask",
    refuse: "refuseLocationTask"
  },
  waterSupply: {
    make: "makeWaterSupplyTask",
    close: "finishWaterSupplyTask",
    refuse: "refuseWaterSupplyTask"
  }
};
const OP_PREFIX: Record<WorkDomainKey, string> = {
  leak: "workLeak",
  equip: "workEquip",
  repair: "workRepair",
  illRunWater: "workIllRunWater",
  location: "workLocation",
  waterSupply: "workWaterSupply"
};
export interface WorkActionParams {
  id?: string;
  eventId?: string;
  formtype?: string;
  parentFormId?: string;
  userId?: string;
  form?: Record<string, string>;
}
function buildQuery(
  action: WorkFlowAction,
  params: WorkActionParams
): Record<string, string> {
  if (action === "make") {
    return {
      eventId: params.eventId ?? "",
      formtype: params.formtype ?? "",
      parentFormId: params.parentFormId ?? "",
      userId: params.userId ?? ""
    };
  }
  return { id: params.id ?? "", taskId: "" };
}
export function workActionOperationId(
  domain: WorkDomainKey,
  action: WorkFlowAction
): string {
  return `${OP_PREFIX[domain]}.${ACTION_NAME[domain][action]}`;
}
export function dispatchWorkAction(
  domain: WorkDomainKey,
  action: WorkFlowAction,
  params: WorkActionParams,
  signal?: AbortSignal
): Promise<Outcome<WorkActionResult>> {
  const name = ACTION_NAME[domain][action];
  return callApi<WorkActionResult>(
    {
      opId: workActionOperationId(domain, action),
      method: "post",
      path: `${workEndpoints[domain].path}/${name}`,
      query: buildQuery(action, params),
      form: action === "make" ? (params.form ?? {}) : undefined,
      signal
    },
    "object"
  );
}
export function isWorkActionOk(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  return (
    String((data as WorkActionResult).result ?? "").toLowerCase() === "success"
  );
}
export function workActionMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const message = (data as WorkActionResult).message;
  return message ? String(message) : fallback;
}
