import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import type { RawRecord } from "@/api/flow";
import type { ActionInputs } from "@/modules/flow/actions";
import { routingFlowAction } from "../plan/api";
import {
  normalizePage,
  normalizePlanTasks,
  type RoutingPlanTasks,
  type RoutingTaskItem,
  type RoutingTaskPage,
  type RoutingTaskQuery
} from "./types";
const TASKS_PATH = "/routing/tasks";
const planTasksPath = (id: string): string =>
  `/routing/plans/${encodeURIComponent(id)}/tasks`;
export async function routingTasks(
  query: RoutingTaskQuery,
  signal?: AbortSignal
): Promise<Outcome<RoutingTaskPage>> {
  const params: Record<string, unknown> = {
    pageNo: query.pageNo || 1,
    pageSize: query.pageSize || 20
  };
  if (query.status?.trim()) params.status = query.status.trim();
  if (query.routingMan?.trim()) params.routingMan = query.routingMan.trim();
  if (query.dateStart?.trim()) params.dateStart = query.dateStart.trim();
  if (query.dateEnd?.trim()) params.dateEnd = query.dateEnd.trim();
  if (query.routingPlanId?.trim())
    params.routingPlanId = query.routingPlanId.trim();
  if (query.keyword?.trim()) params.keyword = query.keyword.trim();
  const outcome = await callApi<unknown>(
    {
      opId: "routing.tasks",
      method: "get",
      path: TASKS_PATH,
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalizePage(outcome.data, query) };
}
export async function routingPlanTasks(
  routingPlanId: string,
  signal?: AbortSignal
): Promise<Outcome<RoutingPlanTasks>> {
  const outcome = await callApi<unknown>(
    {
      opId: "routing.planTasks",
      method: "get",
      path: planTasksPath(routingPlanId),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: normalizePlanTasks(outcome.data, routingPlanId)
  };
}
export function toAssignInputs(
  row: Pick<RoutingTaskItem, "routingTaskId" | "routingPlanId" | "flowTaskId">,
  man: string
): ActionInputs {
  return {
    planId: row.routingPlanId,
    taskRowId: row.routingTaskId,
    flowTaskId: row.flowTaskId ?? "",
    man,
    approveReason: "",
    isSubmit: ""
  };
}
export function routingTaskAssign(
  inputs: ActionInputs,
  batch?: ActionInputs[]
): Promise<Outcome<RawRecord>> {
  return routingFlowAction("assign", inputs, batch);
}
