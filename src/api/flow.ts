import { callApi } from "@/api/adapters/client";
import type { ExpectShape, Outcome } from "@/api/adapters/envelope";
export type RawRecord = Record<string, unknown>;
export type RawList = RawRecord[] | RawRecord[][];
function post<T>(
  opId: string,
  path: string,
  form: Record<string, string>,
  expect: ExpectShape = "any"
): Promise<Outcome<T>> {
  return callApi<T>({ opId, method: "post", path, form }, expect);
}
export function leakState(
  leaktime: string,
  username: string,
  signal?: AbortSignal
): Promise<Outcome<RawList>> {
  return callApi<RawList>(
    {
      opId: "leak.leakstate",
      method: "get",
      path: "/leak/leakstate.mvc",
      query: { leaktime, username },
      signal
    },
    "array"
  );
}
export function leakPlanDetail(
  leakPlanId: string
): Promise<Outcome<RawRecord>> {
  return callApi<RawRecord>(
    {
      opId: "leak.getLeakPlanDetailByLeakPlanId",
      method: "get",
      path: "/leak/getLeakPlanDetailByLeakPlanId.mvc",
      query: { leakPlanId }
    },
    "object"
  );
}
export function leakPlanUpdate(
  form: Record<string, string>
): Promise<Outcome<string>> {
  return post<string>(
    "leak.go2UpdateLeakPlan",
    "/leak/go2UpdateLeakPlan.mvc",
    form,
    "text"
  );
}
export function leakJudgment(taskId: string): Promise<Outcome<string>> {
  return post<string>(
    "leak.getJudgmentWorkFlowTaskId",
    "/leak/getJudgmentWorkFlowTaskId.mvc",
    { taskId },
    "text"
  );
}
export function leakJudgmentBatch(
  taskIdsStr: string
): Promise<Outcome<string>> {
  return post<string>(
    "leak.getBatchJudgmentWorkFlowTaskId",
    "/leak/getBatchJudgmentWorkFlowTaskId.mvc",
    { taskIdsStr },
    "text"
  );
}
export function leakGroupMembers(groupId: string): Promise<Outcome<RawList>> {
  return post<RawList>(
    "leak.getLeakManGroupMemberByGroupId",
    "/leak/getLeakManGroupMemberByGroupId.mvc",
    { groupId },
    "array"
  );
}
export function leakUsersByDept(deptId: string): Promise<Outcome<RawList>> {
  return post<RawList>(
    "leak.getUserListByDeptId",
    "/leak/getUserListByDeptId.mvc",
    { deptId },
    "array"
  );
}
export function leakMobileTaskSubmit(form: Record<string, string>) {
  return post("leak.go2LeakMobileTask", "/leak/go2LeakMobileTask.mvc", form);
}
export function equipState(
  equiptime: string,
  username: string,
  signal?: AbortSignal
): Promise<Outcome<RawList>> {
  return callApi<RawList>(
    {
      opId: "equip.equipstate",
      method: "get",
      path: "/equip/equipstate.mvc",
      query: { equiptime, username },
      signal
    },
    "array"
  );
}
export function equipPlanDetail(
  equipPlanId: string
): Promise<Outcome<RawRecord>> {
  return callApi<RawRecord>(
    {
      opId: "equip.getEquipPlanDetailByEquipPlanId",
      method: "get",
      path: "/equip/getEquipPlanDetailByEquipPlanId.mvc",
      query: { equipPlanId }
    },
    "object"
  );
}
export function equipPlanUpdate(
  form: Record<string, string>
): Promise<Outcome<string>> {
  return post<string>(
    "equip.go2UpdateEquipPlan",
    "/equip/go2UpdateEquipPlan.mvc",
    form,
    "text"
  );
}
export function equipJudgment(taskId: string): Promise<Outcome<string>> {
  return post<string>(
    "equip.getJudgmentWorkFlowTaskId",
    "/equip/getJudgmentWorkFlowTaskId.mvc",
    { taskId },
    "text"
  );
}
export function equipJudgmentBatch(
  taskIdsStr: string
): Promise<Outcome<string>> {
  return post<string>(
    "equip.getBatchJudgmentWorkFlowTaskId",
    "/equip/getBatchJudgmentWorkFlowTaskId.mvc",
    { taskIdsStr },
    "text"
  );
}
export function equipGroupMembers(groupId: string): Promise<Outcome<RawList>> {
  return post<RawList>(
    "equip.getEquipManGroupMemberByGroupId",
    "/equip/getEquipManGroupMemberByGroupId.mvc",
    { groupId },
    "array"
  );
}
export function equipUsersByDept(deptId: string): Promise<Outcome<RawList>> {
  return post<RawList>(
    "equip.getUserListByDeptId",
    "/equip/getUserListByDeptId.mvc",
    { deptId },
    "array"
  );
}
export function equipMobileTaskSubmit(form: Record<string, string>) {
  return post(
    "equip.go2EquipMobileTask",
    "/equip/go2EquipMobileTask.mvc",
    form
  );
}
export function routingPlanDetail(
  routingPlanId: string
): Promise<Outcome<RawRecord>> {
  return callApi<RawRecord>(
    {
      opId: "routing.getRoutingPlanDetailByPlanId",
      method: "get",
      path: "/routing/getRoutingPlanDetailByPlanId.mvc",
      query: { routingPlanId }
    },
    "object"
  );
}
export function routingPlanUpdate(
  form: Record<string, string>
): Promise<Outcome<string>> {
  return post<string>(
    "routing.go2UpdateRoutingPlan",
    "/routing/go2UpdateRoutingPlan.mvc",
    form,
    "text"
  );
}
export function routingInspectors(
  signal?: AbortSignal
): Promise<Outcome<RawList>> {
  return callApi<RawList>(
    {
      opId: "routing.getRoutingMans",
      method: "post",
      path: "/routing/getRoutingMans.mvc",
      form: {},
      signal
    },
    "array"
  );
}
export function routingInspectorPositions(
  signal?: AbortSignal
): Promise<Outcome<RawList>> {
  return callApi<RawList>(
    {
      opId: "routing.getRoutingMansXy",
      method: "post",
      path: "/routing/getRoutingMansXy.mvc",
      form: {},
      signal
    },
    "array"
  );
}
export function routingTrackHistory(query: {
  userName?: string;
  taskId?: string;
  dateStart?: string;
  dateEnd?: string;
}): Promise<Outcome<RawList>> {
  return post<RawList>(
    "routing.getRoutingHistXy",
    "/routing/getRoutingHistXy.mvc",
    {
      userName: query.userName ?? "",
      taskId: query.taskId ?? "",
      date_start: query.dateStart ?? "",
      date_end: query.dateEnd ?? ""
    },
    "array"
  );
}
export function routingTrackSave(
  routingXysJson: string
): Promise<Outcome<RawRecord>> {
  return post<RawRecord>(
    "routing.saveRoutingXys",
    "/routing/saveRoutingXys.mvc",
    { routingXys_Json: routingXysJson },
    "object"
  );
}
export function routingSignIn(
  routingPlanId: string,
  mapScopeJson: string
): Promise<Outcome<RawRecord>> {
  return post<RawRecord>(
    "routing.signIn_routing",
    "/routing/signIn_routing.mvc",
    { routingPlanID: routingPlanId, mapScope_Json: mapScopeJson },
    "object"
  );
}
export function routingTaskUpdate(
  routingTaskJson: string,
  operating: string
): Promise<Outcome<RawRecord>> {
  return post<RawRecord>(
    "routing.updateAppRoutingTaskById",
    "/routing/updateAppRoutingTaskById.mvc",
    { routingTask_Json: routingTaskJson, operating },
    "object"
  );
}
export function routingMobileTasks(userStr: string): Promise<Outcome<RawList>> {
  return post<RawList>(
    "routing.getMobileTasks_xj",
    "/routing/getMobileTasks_xj.mvc",
    { userStr },
    "array"
  );
}
export function routingJudgment(taskId: string): Promise<Outcome<string>> {
  return post<string>(
    "routing.getJudgmentWorkFlowTaskId",
    "/routing/getJudgmentWorkFlowTaskId.mvc",
    { taskId },
    "text"
  );
}
export function routingJudgmentBatch(
  taskIdsStr: string
): Promise<Outcome<string>> {
  return post<string>(
    "routing.getBatchJudgmentWorkFlowTaskId",
    "/routing/getBatchJudgmentWorkFlowTaskId.mvc",
    { taskIdsStr },
    "text"
  );
}
export function routingGroupMembers(
  groupId: string
): Promise<Outcome<RawList>> {
  return post<RawList>(
    "routing.getRoutingManGroupMemberByGroupId",
    "/routing/getRoutingManGroupMemberByGroupId.mvc",
    { groupId },
    "array"
  );
}
export function routingUsersByDept(deptId: string): Promise<Outcome<RawList>> {
  return post<RawList>(
    "routing.getUserListByDeptId",
    "/routing/getUserListByDeptId.mvc",
    { deptId },
    "array"
  );
}
export function flowAction(
  opId: string,
  path: string,
  form: Record<string, string>
): Promise<Outcome<RawRecord>> {
  return post<RawRecord>(opId, path, form, "object");
}
