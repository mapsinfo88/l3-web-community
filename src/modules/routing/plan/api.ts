import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import { flowAction, type RawRecord } from "@/api/flow";
import { buildActionForm, type ActionInputs } from "@/modules/flow/actions";
import { FLOW_DOMAINS } from "@/modules/flow/config";
import {
  normalizePage,
  normalizeTimeline,
  type RoutingPlanPage,
  type RoutingPlanQuery,
  type RoutingPlanTimeline
} from "./types";
export { routingPlanDetail, routingPlanUpdate } from "@/api/flow";
const PLANS_PATH = "/routing/plans";
const timelinePath = (id: string): string =>
  `/routing/plans/${encodeURIComponent(id)}/timeline`;
export async function routingPlans(
  query: RoutingPlanQuery,
  signal?: AbortSignal
): Promise<Outcome<RoutingPlanPage>> {
  const params: Record<string, unknown> = {
    pageNo: query.pageNo || 1,
    pageSize: query.pageSize || 20
  };
  if (query.planMonth !== "" && query.planMonth !== undefined)
    params.planMonth = query.planMonth;
  if (query.deptId?.trim()) params.deptId = query.deptId.trim();
  if (query.routingMan?.trim()) params.routingMan = query.routingMan.trim();
  if (query.routingType?.trim()) params.routingType = query.routingType.trim();
  if (query.status) params.status = query.status;
  if (query.keyword?.trim()) params.keyword = query.keyword.trim();
  const outcome = await callApi<unknown>(
    {
      opId: "routing.plans",
      method: "get",
      path: PLANS_PATH,
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalizePage(outcome.data, query) };
}
export async function routingPlanTimeline(
  routingPlanId: string,
  signal?: AbortSignal
): Promise<Outcome<RoutingPlanTimeline>> {
  const outcome = await callApi<unknown>(
    {
      opId: "routing.planTimeline",
      method: "get",
      path: timelinePath(routingPlanId),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: normalizeTimeline(outcome.data, routingPlanId)
  };
}
const FLOW_SEGMENT = {
  submit: "go2SubmitRoutingPlan",
  delete: "go2deleteRoutingPlan",
  approve: "go2ApprovalRoutingPlan",
  generateTask: "go2generateRoutingTask",
  assign: "go2RoutingTaskAssign"
} as const;
export type RoutingFlowActionKey = keyof typeof FLOW_SEGMENT;
export function routingActionForm(
  key: RoutingFlowActionKey,
  inputs: ActionInputs,
  batch?: ActionInputs[]
): {
  opId: string;
  path: string;
  form: Record<string, string>;
} {
  const operationId = `routing.${FLOW_SEGMENT[key]}`;
  const action = FLOW_DOMAINS.routing.actions.find(a => a.opId === operationId);
  if (!action) {
    throw new Error(`FLOW_DOMAINS.routing 缺少动作 ${operationId}`);
  }
  return {
    opId: action.opId,
    path: action.path,
    form: buildActionForm(
      action,
      FLOW_DOMAINS.routing.planIdParam,
      inputs,
      batch
    )
  };
}
export function routingFlowAction(
  key: RoutingFlowActionKey,
  inputs: ActionInputs,
  batch?: ActionInputs[]
): Promise<Outcome<RawRecord>> {
  const { opId, path, form } = routingActionForm(key, inputs, batch);
  return flowAction(opId, path, form);
}
export function routingPlanCreate(
  form: Record<string, string>
): Promise<Outcome<RawRecord>> {
  return callApi<RawRecord>(
    {
      opId: "routing.go2AddRoutingPlan",
      method: "post",
      path: "/routing/go2AddRoutingPlan.mvc",
      form: { ...form, operationId: crypto.randomUUID() }
    },
    "object"
  );
}
export function routingPlanSaveLine(
  routingPlanId: string,
  routingLine: string,
  mapScopeJson: string,
  signal?: AbortSignal
): Promise<Outcome<RawRecord>> {
  return callApi<RawRecord>(
    {
      opId: "routing.saveRoutingLine",
      method: "post",
      path: "/routing/saveRoutingLine.mvc",
      form: {
        routingPlanId,
        routingLine: routingLine ?? "",
        mapScope_Json: mapScopeJson
      },
      signal
    },
    "object"
  );
}
