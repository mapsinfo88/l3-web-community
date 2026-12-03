import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import { flowAction, type RawRecord } from "@/api/flow";
import { buildActionForm, type ActionInputs } from "@/modules/flow/actions";
import { FLOW_DOMAINS } from "@/modules/flow/config";
import {
  normalizePage,
  normalizeTaskPage,
  normalizeTasks,
  normalizeTimeline,
  type LeakPlanPage,
  type LeakPlanQuery,
  type LeakPlanTimeline,
  type LeakTaskItem,
  type LeakTaskPage,
  type LeakTaskQuery
} from "./types";
export { leakPlanDetail, leakPlanUpdate, leakJudgment } from "@/api/flow";
const PLANS_PATH = "/leak/plans";
const timelinePath = (id: string): string =>
  `/leak/plans/${encodeURIComponent(id)}/timeline`;
const tasksPath = (id: string): string =>
  `/leak/plans/${encodeURIComponent(id)}/tasks`;
export async function leakPlans(
  query: LeakPlanQuery,
  signal?: AbortSignal
): Promise<Outcome<LeakPlanPage>> {
  const params: Record<string, unknown> = {
    pageNo: query.pageNo || 1,
    pageSize: query.pageSize || 20
  };
  if (query.planMonth !== "" && query.planMonth !== undefined)
    params.planMonth = query.planMonth;
  if (query.deptId?.trim()) params.deptId = query.deptId.trim();
  if (query.userId?.trim()) params.userId = query.userId.trim();
  if (query.planMan?.trim()) params.planMan = query.planMan.trim();
  if (query.status) params.status = query.status;
  if (query.keyword?.trim()) params.keyword = query.keyword.trim();
  const outcome = await callApi<unknown>(
    {
      opId: "leak.plans",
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
export async function leakPlanTimeline(
  leakPlanId: string,
  signal?: AbortSignal
): Promise<Outcome<LeakPlanTimeline>> {
  const outcome = await callApi<unknown>(
    {
      opId: "leak.planTimeline",
      method: "get",
      path: timelinePath(leakPlanId),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: normalizeTimeline(outcome.data, leakPlanId)
  };
}
export async function leakPlanTasks(
  leakPlanId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    leakPlanId: string;
    dataList: LeakTaskItem[];
  }>
> {
  const outcome = await callApi<unknown>(
    {
      opId: "leak.planTasks",
      method: "get",
      path: tasksPath(leakPlanId),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalizeTasks(outcome.data, leakPlanId) };
}
export async function leakTasks(
  query: LeakTaskQuery,
  signal?: AbortSignal
): Promise<Outcome<LeakTaskPage>> {
  const params: Record<string, unknown> = {
    pageNo: query.pageNo || 1,
    pageSize: query.pageSize || 10
  };
  if (query.leakMan?.trim()) params.leakMan = query.leakMan.trim();
  if (query.planMonth !== "" && query.planMonth !== undefined)
    params.planMonth = query.planMonth;
  if (query.taskStatus) params.taskStatus = query.taskStatus;
  if (query.isSend !== "" && query.isSend !== undefined)
    params.isSend = query.isSend;
  const outcome = await callApi<unknown>(
    {
      opId: "leak.tasks",
      method: "get",
      path: "/leak/tasks",
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalizeTaskPage(outcome.data, query) };
}
export function leakGroups(): Promise<
  Outcome<
    {
      groupId: string;
      groupName: string;
    }[]
  >
> {
  return callApi<
    {
      groupId: string;
      groupName: string;
    }[]
  >({ opId: "leak.groups", method: "get", path: "/leak/groups" }, "array");
}
export function leakGroupMembers(groupId: string): Promise<
  Outcome<
    {
      id: string;
      realName?: string;
      userName?: string;
    }[]
  >
> {
  return callApi<
    {
      id: string;
      realName?: string;
      userName?: string;
    }[]
  >(
    {
      opId: "leak.getLeakManGroupMemberByGroupId",
      method: "post",
      path: "/leak/getLeakManGroupMemberByGroupId",
      form: { groupId }
    },
    "array"
  );
}
const FLOW_SEGMENT = {
  submit: "go2SubmitLeakPlan",
  delete: "go2deleteLeakPlan",
  approve: "go2ApprovalLeakPlan",
  generateTask: "go2generateLeakTask",
  assign: "go2LeakTaskAllot"
} as const;
export type LeakFlowActionKey = keyof typeof FLOW_SEGMENT;
export const LEAK_FLOW_ACTION_KEYS = Object.keys(
  FLOW_SEGMENT
) as LeakFlowActionKey[];
export function leakActionForm(
  key: LeakFlowActionKey,
  inputs: ActionInputs,
  batch?: ActionInputs[]
): {
  opId: string;
  path: string;
  form: Record<string, string>;
} {
  const operationId = `leak.${FLOW_SEGMENT[key]}`;
  const action = FLOW_DOMAINS.leak.actions.find(a => a.opId === operationId);
  if (!action) {
    throw new Error(`FLOW_DOMAINS.leak 缺少动作 ${operationId}`);
  }
  return {
    opId: action.opId,
    path: action.path,
    form: buildActionForm(action, FLOW_DOMAINS.leak.planIdParam, inputs, batch)
  };
}
export function leakFlowAction(
  key: LeakFlowActionKey,
  inputs: ActionInputs,
  batch?: ActionInputs[]
): Promise<Outcome<RawRecord>> {
  const { opId, path, form } = leakActionForm(key, inputs, batch);
  return flowAction(opId, path, form);
}
export function leakPlanCreate(
  form: Record<string, string>
): Promise<Outcome<RawRecord>> {
  return callApi<RawRecord>(
    {
      opId: "leak.go2AddLeakPlan",
      method: "post",
      path: "/leak/go2AddLeakPlan.mvc",
      form: { ...form, operationId: crypto.randomUUID() }
    },
    "object"
  );
}
