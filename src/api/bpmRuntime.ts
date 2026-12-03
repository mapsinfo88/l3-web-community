import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
const asText = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);
const asArray = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];
const asCount = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
export type BpmTaskScope =
  | "todo"
  | "done"
  | "started"
  | "involved"
  | "candidate";
export interface BpmRuntimeTaskRow {
  taskId?: string | null;
  taskName?: string | null;
  taskDefKey?: string | null;
  assignee?: string | null;
  processInstanceId: string;
  processName?: string | null;
  businessKey?: string | null;
  createTime?: string | null;
  endTime?: string | null;
  overdueDays?: number | null;
  overdue?: boolean;
  remindUsers?: string[];
}
export interface BpmRuntimeTaskPage {
  dataList: BpmRuntimeTaskRow[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export async function bpmRuntimeTasks(
  scope: BpmTaskScope,
  pageNo = 1,
  pageSize = 20,
  signal?: AbortSignal
): Promise<Outcome<BpmRuntimeTaskPage>> {
  const outcome = await callApi<BpmRuntimeTaskPage>(
    {
      opId: "bpm.runtime.tasks",
      method: "get",
      path: "/bpm/runtime/tasks",
      query: { scope, pageNo, pageSize },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmRuntimeTaskPage>;
  return {
    ...outcome,
    data: {
      dataList: asArray<BpmRuntimeTaskRow>(data.dataList).map(row => ({
        ...row,
        processInstanceId: asText(row.processInstanceId)
      })),
      pageNo: asCount(data.pageNo) || pageNo,
      pageSize: asCount(data.pageSize) || pageSize,
      total: asCount(data.total),
      pages: asCount(data.pages)
    }
  };
}
export interface BpmTaskCandidate {
  groupId: string;
  groupName?: string | null;
}
export interface BpmTaskComment {
  userId?: string | null;
  action?: string | null;
  message?: string | null;
  time?: string | null;
}
export interface BpmSigner {
  taskId?: string | null;
  signer?: string | null;
  signType?: string | null;
  status?: string | null;
  createTime?: string | null;
  endTime?: string | null;
}
export interface BpmSignProgress {
  signGroup?: string | null;
  mode?: string | null;
  ratio?: number | null;
  required?: number | null;
  total: number;
  done: number;
  pending: number;
  signers: BpmSigner[];
}
const asSign = (value: unknown): BpmSignProgress | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<BpmSignProgress>;
  return {
    signGroup: asText(raw.signGroup) || null,
    mode: asText(raw.mode) || "single",
    ratio: Number(raw.ratio ?? 0),
    required: asCount(raw.required),
    total: asCount(raw.total),
    done: asCount(raw.done),
    pending: asCount(raw.pending),
    signers: asArray<BpmSigner>(raw.signers)
  };
};
export const asTaskForm = (value: unknown): BpmTaskForm | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<BpmTaskForm>;
  const legacyUrl = asText(raw.legacyUrl).trim();
  if (!legacyUrl) return null;
  return {
    nodeId: asText(raw.nodeId) || null,
    nodeName: asText(raw.nodeName) || null,
    formType: asText(raw.formType) || null,
    startFormUrl: asText(raw.startFormUrl) || null,
    handleFormUrl: asText(raw.handleFormUrl) || null,
    legacyUrl
  };
};
export interface BpmTaskForm {
  nodeId?: string | null;
  nodeName?: string | null;
  formType?: string | null;
  startFormUrl?: string | null;
  handleFormUrl?: string | null;
  legacyUrl?: string | null;
}
export interface BpmTaskDetail {
  taskId: string;
  taskName?: string | null;
  taskDefKey?: string | null;
  assignee?: string | null;
  processInstanceId?: string | null;
  procDefId?: string | null;
  createTime?: string | null;
  processName?: string | null;
  businessKey?: string | null;
  startUserId?: string | null;
  startTime?: string | null;
  versionId?: string | null;
  candidates: BpmTaskCandidate[];
  comments: BpmTaskComment[];
  operable: boolean;
  sign?: BpmSignProgress | null;
  overdueDays?: number | null;
  overdue?: boolean;
  remindUsers?: string[];
  form?: BpmTaskForm | null;
}
export async function bpmTaskDetail(
  taskId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmTaskDetail>> {
  const outcome = await callApi<BpmTaskDetail>(
    {
      opId: "bpm.runtime.taskDetail",
      method: "get",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmTaskDetail>;
  return {
    ...outcome,
    data: {
      ...data,
      taskId: asText(data.taskId) || taskId,
      operable: data.operable === true,
      candidates: asArray<BpmTaskCandidate>(data.candidates),
      comments: asArray<BpmTaskComment>(data.comments),
      sign: asSign(
        (
          data as {
            sign?: unknown;
          }
        ).sign
      ),
      form: asTaskForm(
        (
          data as {
            form?: unknown;
          }
        ).form
      )
    }
  };
}
export interface BpmClaimResult {
  taskId: string;
  assignee?: string | null;
}
export async function bpmClaimTask(
  taskId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmClaimResult>> {
  const outcome = await callApi<BpmClaimResult>(
    {
      opId: "bpm.runtime.claimTask",
      method: "post",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}/claim`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: { ...outcome.data, taskId } };
}
export interface BpmCompleteResult {
  processInstanceId?: string | null;
  ended: boolean;
  waiting?: boolean;
  sign?: BpmSignProgress | null;
  tasks: Array<{
    taskId?: string | null;
    taskName?: string | null;
    taskDefKey?: string | null;
  }>;
}
export async function bpmCompleteTask(
  taskId: string,
  payload: {
    comment?: string;
    vars?: Record<string, string>;
  } = {},
  signal?: AbortSignal
): Promise<Outcome<BpmCompleteResult>> {
  const json: Record<string, unknown> = {};
  if (payload.comment?.trim()) json.comment = payload.comment.trim();
  if (payload.vars && Object.keys(payload.vars).length > 0)
    json.vars = payload.vars;
  const outcome = await callApi<BpmCompleteResult>(
    {
      opId: "bpm.runtime.completeTask",
      method: "post",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}/complete`,
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmCompleteResult>;
  return {
    ...outcome,
    data: {
      processInstanceId: asText(data.processInstanceId) || null,
      ended: data.ended === true,
      waiting: data.waiting === true,
      sign: asSign(
        (
          data as {
            sign?: unknown;
          }
        ).sign
      ),
      tasks: asArray<BpmCompleteResult["tasks"][number]>(data.tasks)
    }
  };
}
export interface BpmTransferResult {
  taskId: string;
  assignee?: string | null;
}
export async function bpmTransferTask(
  taskId: string,
  toUserId: string,
  comment = "",
  signal?: AbortSignal
): Promise<Outcome<BpmTransferResult>> {
  const json: Record<string, unknown> = { toUserId };
  if (comment.trim()) json.comment = comment.trim();
  const outcome = await callApi<BpmTransferResult>(
    {
      opId: "bpm.runtime.transferTask",
      method: "post",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}/transfer`,
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: { ...outcome.data, taskId } };
}
export interface BpmAddSignerResult {
  taskId: string;
  parentTaskId: string;
  signGroup?: string | null;
  sign: BpmSignProgress | null;
}
export async function bpmAddSigner(
  taskId: string,
  toUserId: string,
  comment = "",
  signal?: AbortSignal
): Promise<Outcome<BpmAddSignerResult>> {
  const json: Record<string, unknown> = { toUserId };
  if (comment.trim()) json.comment = comment.trim();
  const outcome = await callApi<BpmAddSignerResult>(
    {
      opId: "bpm.runtime.addSigner",
      method: "post",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}/add-signer`,
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmAddSignerResult>;
  return {
    ...outcome,
    data: {
      taskId: asText(data.taskId),
      parentTaskId: asText(data.parentTaskId) || taskId,
      signGroup: asText(data.signGroup) || null,
      sign: asSign(data.sign)
    }
  };
}
export async function bpmTaskSigners(
  taskId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmSignProgress | null>> {
  const outcome = await callApi<unknown>(
    {
      opId: "bpm.runtime.taskSigners",
      method: "get",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}/signers`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: asSign(outcome.data) };
}
export interface BpmRemindResult {
  taskId: string;
  overdueDays: number;
  ageMinutes: number;
  remindUsers: string[];
}
export async function bpmRemindTask(
  taskId: string,
  comment = "",
  signal?: AbortSignal
): Promise<Outcome<BpmRemindResult>> {
  const json: Record<string, unknown> = {};
  if (comment.trim()) json.comment = comment.trim();
  const outcome = await callApi<BpmRemindResult>(
    {
      opId: "bpm.runtime.remindTask",
      method: "post",
      path: `/bpm/runtime/tasks/${encodeURIComponent(taskId)}/remind`,
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmRemindResult>;
  return {
    ...outcome,
    data: {
      taskId: asText(data.taskId) || taskId,
      overdueDays: asCount(data.overdueDays),
      ageMinutes: asCount(data.ageMinutes),
      remindUsers: asArray<string>(data.remindUsers).map(asText)
    }
  };
}
export interface BpmAgentTaskRow {
  taskId: string;
  taskName?: string | null;
  taskDefKey?: string | null;
  assignee?: string | null;
  originalUserName?: string | null;
  processInstanceId?: string | null;
  processName?: string | null;
  businessKey?: string | null;
  createTime?: string | null;
  agentNames?: string[];
}
export interface BpmAgentLogRow {
  id: string;
  taskId?: string | null;
  taskName?: string | null;
  processInstanceId?: string | null;
  processName?: string | null;
  originalUserId?: string | null;
  originalUserName?: string | null;
  agentUserId?: string | null;
  agentUserName?: string | null;
  agentType?: string | null;
  agentAllocationTime?: string | null;
}
export interface BpmAgentPage<T> {
  dataList: T[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
function normalizeAgentPage<T>(
  value: unknown,
  pageNo: number,
  pageSize: number
): BpmAgentPage<T> {
  const raw = (value ?? {}) as Record<string, unknown>;
  return {
    dataList: asArray<T>(raw.dataList),
    pageNo: asCount(raw.pageNo) || pageNo,
    pageSize: asCount(raw.pageSize) || pageSize,
    total: asCount(raw.total),
    pages: asCount(raw.pages)
  };
}
export async function bpmAgentTasksToMe(
  pageNo = 1,
  pageSize = 20,
  signal?: AbortSignal
): Promise<Outcome<BpmAgentPage<BpmAgentTaskRow>>> {
  const outcome = await callApi<BpmAgentPage<BpmAgentTaskRow>>(
    {
      opId: "bpm.runtime.agentToMe",
      method: "get",
      path: "/bpm/runtime/agents/to-me",
      query: { pageNo, pageSize },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = normalizeAgentPage<BpmAgentTaskRow>(
    outcome.data,
    pageNo,
    pageSize
  );
  return {
    ...outcome,
    data: {
      ...page,
      dataList: page.dataList.map(row => ({
        ...row,
        taskId: asText(row.taskId)
      }))
    }
  };
}
export async function bpmAgentTasksFromMe(
  pageNo = 1,
  pageSize = 20,
  signal?: AbortSignal
): Promise<Outcome<BpmAgentPage<BpmAgentTaskRow>>> {
  const outcome = await callApi<BpmAgentPage<BpmAgentTaskRow>>(
    {
      opId: "bpm.runtime.agentFromMe",
      method: "get",
      path: "/bpm/runtime/agents/from-me",
      query: { pageNo, pageSize },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = normalizeAgentPage<BpmAgentTaskRow>(
    outcome.data,
    pageNo,
    pageSize
  );
  return {
    ...outcome,
    data: {
      ...page,
      dataList: page.dataList.map(row => ({
        ...row,
        taskId: asText(row.taskId),
        agentNames: asArray<string>(row.agentNames).map(asText)
      }))
    }
  };
}
export async function bpmAgentLogs(
  direction: "toMe" | "fromMe",
  pageNo = 1,
  pageSize = 20,
  signal?: AbortSignal
): Promise<Outcome<BpmAgentPage<BpmAgentLogRow>>> {
  const outcome = await callApi<BpmAgentPage<BpmAgentLogRow>>(
    {
      opId: "bpm.runtime.agentLogs",
      method: "get",
      path: "/bpm/runtime/agents/logs",
      query: { direction, pageNo, pageSize },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = normalizeAgentPage<BpmAgentLogRow>(
    outcome.data,
    pageNo,
    pageSize
  );
  return {
    ...outcome,
    data: {
      ...page,
      dataList: page.dataList.map(row => ({ ...row, id: asText(row.id) }))
    }
  };
}
