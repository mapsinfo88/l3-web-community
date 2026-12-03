import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export interface BpmPage<T> {
  dataList: T[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface BpmDefinitionRow {
  versionId: string;
  version?: string | null;
  defId?: string | null;
  subject?: string | null;
  typeId?: string | null;
  typeName?: string | null;
  description?: string | null;
  deployStatus?: string | null;
  disableStatus?: string | null;
  definitionDisableStatus?: string | null;
  createTime?: string | null;
  updateTime?: string | null;
  updateUserId?: string | null;
  actDefKey?: string | null;
  actDefId?: string | null;
  activeVersionId?: string | null;
  xmlBytes?: number | null;
}
export interface BpmDefinitionXml {
  versionId: string;
  version?: string | null;
  defId?: string | null;
  subject?: string | null;
  description?: string | null;
  deployStatus?: string | null;
  disableStatus?: string | null;
  updateTime?: string | null;
  actDefId?: string | null;
  xml: string;
  xmlBytes?: number | null;
}
export interface BpmSaveResult {
  versionId: string;
  xmlBytes?: number | null;
  nodeCount?: number | null;
  startId?: string | null;
  processName?: string | null;
  warnings: string[];
  xmlHash?: string | null;
}
export interface BpmTask {
  taskId?: string | null;
  taskName?: string | null;
  taskDefKey?: string | null;
  assignee?: string | null;
  createTime?: string | null;
}
export interface BpmInstanceRow {
  processInstanceId: string;
  businessKey?: string | null;
  procDefId?: string | null;
  processName?: string | null;
  startTime?: string | null;
  startUserId?: string | null;
  startActId?: string | null;
  endTime?: string | null;
  deleteReason?: string | null;
  currentActIds?: string[] | null;
  currentActId?: string | null;
  tasks?: BpmTask[] | null;
  taskId?: string | null;
  taskName?: string | null;
  taskDefKey?: string | null;
  assignee?: string | null;
  taskCreateTime?: string | null;
}
export interface BpmConditionExpression {
  supported?: string | null;
  unsupported?: string | null;
}
export interface BpmCapabilities {
  engine?: string | null;
  level?: string | null;
  supportedNodes: string[];
  nodeSemantics?: Record<string, string> | null;
  rejectedNodes?: string[] | null;
  limits?: Record<string, string> | null;
  conditionExpression?: BpmConditionExpression | null;
  maxXmlBytes: number;
}
const asArray = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];
const asCount = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : Number(value) || fallback;
const asText = (value: unknown): string =>
  typeof value === "string" ? value : "";
function normalizePage<T>(value: unknown, pageNo: number, pageSize: number) {
  const raw = (value ?? {}) as Record<string, unknown>;
  return {
    dataList: asArray<T>(raw.dataList),
    pageNo: asCount(raw.pageNo, pageNo),
    pageSize: asCount(raw.pageSize, pageSize),
    total: asCount(raw.total),
    pages: asCount(raw.pages)
  };
}
function normalizeDefinition(row: BpmDefinitionRow): BpmDefinitionRow {
  return {
    ...row,
    versionId: asText(row.versionId),
    xmlBytes: asCount(row.xmlBytes)
  };
}
function normalizeInstance(row: BpmInstanceRow): BpmInstanceRow {
  const currentActIds = asArray<string>(row.currentActIds)
    .map(id => asText(id))
    .filter(Boolean);
  return {
    ...row,
    processInstanceId: asText(row.processInstanceId),
    currentActIds,
    currentActId: asText(row.currentActId) || (currentActIds[0] ?? null),
    tasks: asArray<BpmTask>(row.tasks).map(task => ({
      ...task,
      taskId: asText(task.taskId)
    }))
  };
}
export interface BpmDefinitionQuery {
  keyword?: string;
  deployStatus?: string;
  typeId?: string;
  pageNo?: number;
  pageSize?: number;
}
export async function bpmDefinitionList(
  query: BpmDefinitionQuery = {},
  signal?: AbortSignal
): Promise<Outcome<BpmPage<BpmDefinitionRow>>> {
  const pageNo = query.pageNo ?? 1;
  const pageSize = query.pageSize ?? 20;
  const params: Record<string, unknown> = { pageNo, pageSize };
  if (query.keyword?.trim()) params.keyword = query.keyword.trim();
  if (query.deployStatus) params.deployStatus = query.deployStatus;
  if (query.typeId) params.typeId = query.typeId;
  const outcome = await callApi<BpmPage<BpmDefinitionRow>>(
    {
      opId: "bpm.design.definitions",
      method: "get",
      path: "/bpm/design/definitions",
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = normalizePage<BpmDefinitionRow>(outcome.data, pageNo, pageSize);
  return {
    ...outcome,
    data: { ...page, dataList: page.dataList.map(normalizeDefinition) }
  };
}
export async function bpmDefinitionXml(
  versionId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmDefinitionXml>> {
  const outcome = await callApi<BpmDefinitionXml>(
    {
      opId: "bpm.design.definitionXml",
      method: "get",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/xml`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmDefinitionXml;
  return {
    ...outcome,
    data: {
      ...data,
      versionId: asText(data.versionId) || versionId,
      xml: asText(data.xml),
      xmlBytes: asCount(data.xmlBytes)
    }
  };
}
export async function bpmSaveDefinitionXml(
  versionId: string,
  xml: string,
  options: {
    baseXmlHash?: string;
    force?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<Outcome<BpmSaveResult>> {
  const json: Record<string, unknown> = { xml };
  if (options.baseXmlHash) json.baseXmlHash = options.baseXmlHash;
  if (options.force) json.force = true;
  const outcome = await callApi<BpmSaveResult>(
    {
      opId: "bpm.design.saveDefinitionXml",
      method: "post",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/xml`,
      json,
      signal: options.signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmSaveResult;
  return {
    ...outcome,
    data: {
      ...data,
      versionId: asText(data.versionId) || versionId,
      warnings: asArray<string>(data.warnings).map(asText).filter(Boolean)
    }
  };
}
export interface BpmCreateDefinitionInput {
  subject: string;
  description?: string;
  typeId?: string;
  xml?: string;
}
export interface BpmCreateDefinitionResult {
  defId: string;
  versionId: string;
  version?: string | null;
  actDefId?: string | null;
  xmlBytes?: number | null;
}
export interface BpmCreateVersionResult {
  defId: string;
  versionId: string;
  version?: string | null;
  actDefId?: string | null;
  xmlBytes?: number | null;
}
export async function bpmCreateDefinition(
  input: BpmCreateDefinitionInput,
  signal?: AbortSignal
): Promise<Outcome<BpmCreateDefinitionResult>> {
  const json: Record<string, unknown> = { subject: input.subject.trim() };
  if (input.description?.trim()) json.description = input.description.trim();
  if (input.typeId) json.typeId = input.typeId;
  if (input.xml) json.xml = input.xml;
  const outcome = await callApi<BpmCreateDefinitionResult>(
    {
      opId: "bpm.design.createDefinition",
      method: "post",
      path: "/bpm/design/definitions",
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmCreateDefinitionResult;
  return {
    ...outcome,
    data: {
      ...data,
      defId: asText(data.defId),
      versionId: asText(data.versionId),
      xmlBytes: asCount(data.xmlBytes)
    }
  };
}
export async function bpmCreateVersion(
  defId: string,
  sourceVersionId?: string,
  signal?: AbortSignal
): Promise<Outcome<BpmCreateVersionResult>> {
  const json: Record<string, unknown> = {};
  if (sourceVersionId) json.sourceVersionId = sourceVersionId;
  const outcome = await callApi<BpmCreateVersionResult>(
    {
      opId: "bpm.design.createVersion",
      method: "post",
      path: `/bpm/design/definitions/${encodeURIComponent(defId)}/versions`,
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmCreateVersionResult;
  return {
    ...outcome,
    data: {
      ...data,
      defId: asText(data.defId) || defId,
      versionId: asText(data.versionId),
      xmlBytes: asCount(data.xmlBytes)
    }
  };
}
export interface BpmActivateResult {
  defId: string;
  versionId: string;
  previousVersionId?: string | null;
}
export async function bpmActivateVersion(
  defId: string,
  versionId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmActivateResult>> {
  const outcome = await callApi<BpmActivateResult>(
    {
      opId: "bpm.design.activateVersion",
      method: "post",
      path: `/bpm/design/definitions/${encodeURIComponent(defId)}/activate`,
      json: { versionId },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmActivateResult;
  return {
    ...outcome,
    data: {
      ...data,
      defId: asText(data.defId) || defId,
      versionId: asText(data.versionId) || versionId
    }
  };
}
export interface BpmVersionStatusResult {
  versionId: string;
  disableStatus: string;
  warnings: string[];
}
export async function bpmSetVersionStatus(
  versionId: string,
  disableStatus: "0" | "1",
  signal?: AbortSignal
): Promise<Outcome<BpmVersionStatusResult>> {
  const outcome = await callApi<BpmVersionStatusResult>(
    {
      opId: "bpm.design.setVersionStatus",
      method: "patch",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/status`,
      json: { disableStatus },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmVersionStatusResult;
  return {
    ...outcome,
    data: {
      ...data,
      versionId: asText(data.versionId) || versionId,
      disableStatus: asText(data.disableStatus) || disableStatus,
      warnings: asArray<string>(data.warnings).map(asText).filter(Boolean)
    }
  };
}
export interface BpmDefinitionStatusResult {
  defId: string;
  disableStatus: string;
  affectedVersions: number;
  warnings: string[];
}
export async function bpmSetDefinitionStatus(
  defId: string,
  disableStatus: "0" | "1",
  signal?: AbortSignal
): Promise<Outcome<BpmDefinitionStatusResult>> {
  const outcome = await callApi<BpmDefinitionStatusResult>(
    {
      opId: "bpm.design.setDefinitionStatus",
      method: "patch",
      path: `/bpm/design/defs/${encodeURIComponent(defId)}/status`,
      json: { disableStatus },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmDefinitionStatusResult;
  return {
    ...outcome,
    data: {
      ...data,
      defId: asText(data.defId) || defId,
      disableStatus: asText(data.disableStatus) || disableStatus,
      affectedVersions: Number(data.affectedVersions ?? 0),
      warnings: asArray<string>(data.warnings).map(asText).filter(Boolean)
    }
  };
}
export async function bpmDeleteVersion(
  versionId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    versionId: string;
    deleted: boolean;
  }>
> {
  const outcome = await callApi<{
    versionId: string;
    deleted: boolean;
  }>(
    {
      opId: "bpm.design.deleteVersion",
      method: "delete",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    versionId?: unknown;
    deleted?: unknown;
  };
  return {
    ...outcome,
    data: {
      versionId: asText(data.versionId) || versionId,
      deleted: data.deleted === true
    }
  };
}
export interface BpmDeleteDefinitionResult {
  defId: string;
  subject?: string | null;
  deletedVersions: number;
  deletedBindings: number;
  deleted: boolean;
}
export async function bpmDeleteDefinition(
  defId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmDeleteDefinitionResult>> {
  const outcome = await callApi<BpmDeleteDefinitionResult>(
    {
      opId: "bpm.design.deleteDefinition",
      method: "delete",
      path: `/bpm/design/defs/${encodeURIComponent(defId)}`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmDeleteDefinitionResult>;
  return {
    ...outcome,
    data: {
      defId: asText(data.defId) || defId,
      subject: asText(data.subject) || null,
      deletedVersions: asCount(data.deletedVersions),
      deletedBindings: asCount(data.deletedBindings),
      deleted: data.deleted === true
    }
  };
}
export interface BpmInstanceQuery {
  versionId?: string;
  status?: string;
  startUserId?: string;
  startFrom?: string;
  startTo?: string;
  pageNo?: number;
  pageSize?: number;
}
export async function bpmDesignInstances(
  query: BpmInstanceQuery = {},
  signal?: AbortSignal
): Promise<Outcome<BpmPage<BpmInstanceRow>>> {
  const pageNo = query.pageNo ?? 1;
  const pageSize = query.pageSize ?? 20;
  const params: Record<string, unknown> = { pageNo, pageSize };
  if (query.versionId) params.versionId = query.versionId;
  if (query.status) params.status = query.status;
  if (query.startUserId?.trim()) params.startUserId = query.startUserId.trim();
  if (query.startFrom) params.startFrom = query.startFrom;
  if (query.startTo) params.startTo = query.startTo;
  const outcome = await callApi<BpmPage<BpmInstanceRow>>(
    {
      opId: "bpm.design.instances",
      method: "get",
      path: "/bpm/design/instances",
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const page = normalizePage<BpmInstanceRow>(outcome.data, pageNo, pageSize);
  return {
    ...outcome,
    data: { ...page, dataList: page.dataList.map(normalizeInstance) }
  };
}
export async function bpmDesignCapabilities(
  signal?: AbortSignal
): Promise<Outcome<BpmCapabilities>> {
  const outcome = await callApi<BpmCapabilities>(
    {
      opId: "bpm.design.capabilities",
      method: "get",
      path: "/bpm/design/capabilities",
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as BpmCapabilities;
  return {
    ...outcome,
    data: {
      ...data,
      supportedNodes: asArray<string>(data.supportedNodes)
        .map(asText)
        .filter(Boolean),
      rejectedNodes: asArray<string>(data.rejectedNodes).map(asText),
      maxXmlBytes: asCount(data.maxXmlBytes, 5 * 1024 * 1024)
    }
  };
}
export interface BpmAssignee {
  type: string;
  value: string;
}
export interface BpmNodeInfo {
  id: string;
  type: string;
  name?: string | null;
  assignee?: BpmAssignee | null;
}
export async function bpmDefinitionNodes(
  versionId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    dataList: BpmNodeInfo[];
    configured: number;
  }>
> {
  const outcome = await callApi<{
    dataList: BpmNodeInfo[];
    configured: number;
  }>(
    {
      opId: "bpm.design.definitionNodes",
      method: "get",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/nodes`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    dataList?: unknown;
    configured?: unknown;
  };
  return {
    ...outcome,
    data: {
      dataList: asArray<BpmNodeInfo>(data.dataList).map(node => ({
        ...node,
        id: asText(node.id),
        type: asText(node.type),
        assignee: node.assignee
          ? {
              type: asText(node.assignee.type),
              value: asText(node.assignee.value)
            }
          : null
      })),
      configured: asCount(data.configured)
    }
  };
}
export interface BpmFormBinding {
  nodeId: string;
  nodeName?: string | null;
  formType?: string | null;
  startFormUrl?: string | null;
  handleFormUrl?: string | null;
  legacyUrl?: string | null;
}
export async function bpmDefinitionForms(
  versionId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    dataList: BpmFormBinding[];
    total: number;
  }>
> {
  const outcome = await callApi<{
    dataList: BpmFormBinding[];
    total: number;
  }>(
    {
      opId: "bpm.design.definitionForms",
      method: "get",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/forms`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    dataList?: unknown;
    total?: unknown;
  };
  const dataList = asArray<BpmFormBinding>(data.dataList).map(row => ({
    ...row,
    nodeId: asText(row.nodeId),
    nodeName: asText(row.nodeName) || null,
    formType: asText(row.formType) || null,
    startFormUrl: asText(row.startFormUrl) || null,
    handleFormUrl: asText(row.handleFormUrl) || null,
    legacyUrl: asText(row.legacyUrl) || null
  }));
  return {
    ...outcome,
    data: {
      dataList,
      total: asCount(data.total) || dataList.length
    }
  };
}
export interface BpmCandidate {
  id: string;
  name?: string | null;
  username?: string | null;
  groupType?: string | null;
}
export async function bpmAssigneeCandidates(
  type: "user" | "group",
  keyword = "",
  signal?: AbortSignal
): Promise<Outcome<BpmCandidate[]>> {
  const query: Record<string, unknown> = { type };
  if (keyword.trim()) query.keyword = keyword.trim();
  const outcome = await callApi<{
    dataList: BpmCandidate[];
  }>(
    {
      opId: "bpm.design.assigneeCandidates",
      method: "get",
      path: "/bpm/design/assignee-candidates",
      query,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    dataList?: unknown;
  };
  return {
    ...outcome,
    data: asArray<BpmCandidate>(data.dataList).map(item => ({
      ...item,
      id: asText(item.id)
    }))
  };
}
export interface BpmActivityRow {
  actId?: string | null;
  actName?: string | null;
  actType?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}
export interface BpmTaskHistoryRow {
  taskId?: string | null;
  taskName?: string | null;
  taskDefKey?: string | null;
  assignee?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  duration?: number | null;
  deleteReason?: string | null;
}
export interface BpmVariableRow {
  name?: string | null;
  value?: string | null;
  type?: string | null;
}
export interface BpmInstanceDetail {
  processInstanceId: string;
  businessKey?: string | null;
  procDefId?: string | null;
  processName?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  startUserId?: string | null;
  deleteReason?: string | null;
  ended: boolean;
  suspended: boolean;
  currentActIds: string[];
  tasks: BpmTaskHistoryRow[];
  activities: BpmActivityRow[];
  variables: BpmVariableRow[];
}
export async function bpmInstanceDetail(
  processInstanceId: string,
  signal?: AbortSignal
): Promise<Outcome<BpmInstanceDetail>> {
  const outcome = await callApi<BpmInstanceDetail>(
    {
      opId: "bpm.design.instanceDetail",
      method: "get",
      path: `/bpm/design/instances/${encodeURIComponent(processInstanceId)}`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as Partial<BpmInstanceDetail>;
  return {
    ...outcome,
    data: {
      processInstanceId: asText(data.processInstanceId) || processInstanceId,
      ended: data.ended === true,
      suspended: data.suspended === true,
      currentActIds: asArray<string>(data.currentActIds).map(asText),
      tasks: asArray<BpmTaskHistoryRow>(data.tasks),
      activities: asArray<BpmActivityRow>(data.activities),
      variables: asArray<BpmVariableRow>(data.variables)
    }
  };
}
export async function bpmTerminateInstance(
  processInstanceId: string,
  reason: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    processInstanceId: string;
    terminated: boolean;
    reason?: string;
  }>
> {
  const outcome = await callApi<{
    processInstanceId: string;
    terminated: boolean;
    reason?: string;
  }>(
    {
      opId: "bpm.design.terminateInstance",
      method: "post",
      path: `/bpm/design/instances/${encodeURIComponent(processInstanceId)}/terminate`,
      json: { reason: reason.trim() },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: { ...outcome.data, processInstanceId } };
}
export interface BpmSuspendResult {
  processInstanceId: string;
  suspended: boolean;
  changed: boolean;
}
async function setSuspended(
  processInstanceId: string,
  suspend: boolean,
  signal?: AbortSignal
): Promise<Outcome<BpmSuspendResult>> {
  const outcome = await callApi<BpmSuspendResult>(
    {
      opId: suspend
        ? "bpm.design.suspendInstance"
        : "bpm.design.resumeInstance",
      method: "post",
      path: `/bpm/design/instances/${encodeURIComponent(processInstanceId)}/${suspend ? "suspend" : "resume"}`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      processInstanceId,
      suspended: outcome.data?.suspended === true,
      changed: outcome.data?.changed === true
    }
  };
}
export const bpmSuspendInstance = (
  processInstanceId: string,
  signal?: AbortSignal
) => setSuspended(processInstanceId, true, signal);
export const bpmResumeInstance = (
  processInstanceId: string,
  signal?: AbortSignal
) => setSuspended(processInstanceId, false, signal);
export interface BpmCategory {
  typeId: string;
  parentId?: string | null;
  typeName?: string | null;
  description?: string | null;
  definitionCount?: number;
}
export interface BpmCategoryInput {
  typeName: string;
  parentId?: string;
  description?: string;
}
export async function bpmCategories(
  signal?: AbortSignal
): Promise<Outcome<BpmCategory[]>> {
  const outcome = await callApi<{
    dataList?: unknown;
  }>(
    {
      opId: "bpm.design.categories",
      method: "get",
      path: "/bpm/design/categories",
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    dataList?: unknown;
  };
  return {
    ...outcome,
    data: asArray<BpmCategory>(data.dataList).map(item => ({
      ...item,
      typeId: asText(item.typeId),
      definitionCount: asCount(item.definitionCount)
    }))
  };
}
function categoryJson(input: BpmCategoryInput): Record<string, unknown> {
  const json: Record<string, unknown> = { typeName: input.typeName.trim() };
  if (input.parentId) json.parentId = input.parentId;
  if (input.description?.trim()) json.description = input.description.trim();
  return json;
}
export async function bpmCreateCategory(
  input: BpmCategoryInput,
  signal?: AbortSignal
): Promise<
  Outcome<{
    typeId: string;
  }>
> {
  const outcome = await callApi<{
    typeId?: unknown;
  }>(
    {
      opId: "bpm.design.createCategory",
      method: "post",
      path: "/bpm/design/categories",
      json: categoryJson(input),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      typeId: asText(
        (
          outcome.data as {
            typeId?: unknown;
          }
        )?.typeId
      )
    }
  };
}
export async function bpmUpdateCategory(
  typeId: string,
  input: BpmCategoryInput,
  signal?: AbortSignal
): Promise<
  Outcome<{
    typeId: string;
  }>
> {
  const outcome = await callApi<{
    typeId?: unknown;
  }>(
    {
      opId: "bpm.design.updateCategory",
      method: "post",
      path: `/bpm/design/categories/${encodeURIComponent(typeId)}/update`,
      json: categoryJson(input),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      typeId:
        asText(
          (
            outcome.data as {
              typeId?: unknown;
            }
          )?.typeId
        ) || typeId
    }
  };
}
export async function bpmDeleteCategory(
  typeId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    typeId: string;
    deleted: boolean;
  }>
> {
  const outcome = await callApi<{
    typeId?: unknown;
    deleted?: unknown;
  }>(
    {
      opId: "bpm.design.deleteCategory",
      method: "post",
      path: `/bpm/design/categories/${encodeURIComponent(typeId)}/delete`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    typeId?: unknown;
    deleted?: unknown;
  };
  return {
    ...outcome,
    data: {
      typeId: asText(data.typeId) || typeId,
      deleted: data.deleted === true
    }
  };
}
export interface BpmAgentRuleRow {
  agentId: string;
  startTime?: string | null;
  endTime?: string | null;
  agentUserIds: string[];
  agentNames: string[];
  enabled: boolean;
  global: boolean;
  activeNow: boolean;
  versionIds: string[];
  versionLabels: string[];
  createTime?: string | null;
  updateTime?: string | null;
}
export interface BpmAgentRuleInput {
  agentId?: string;
  agentUserIds: string[];
  startTime: string;
  endTime: string;
  global: boolean;
  versionIds?: string[];
  enabled?: boolean;
}
export async function bpmAgentRules(
  signal?: AbortSignal
): Promise<Outcome<BpmAgentRuleRow[]>> {
  const outcome = await callApi<{
    dataList?: unknown;
  }>(
    {
      opId: "bpm.design.agents",
      method: "get",
      path: "/bpm/design/agents",
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    dataList?: unknown;
  };
  return {
    ...outcome,
    data: asArray<BpmAgentRuleRow>(data.dataList).map(row => ({
      ...row,
      agentId: asText(row.agentId),
      agentUserIds: asArray<string>(row.agentUserIds).map(asText),
      agentNames: asArray<string>(row.agentNames).map(asText),
      versionIds: asArray<string>(row.versionIds).map(asText),
      versionLabels: asArray<string>(row.versionLabels).map(asText),
      enabled: row.enabled === true,
      global: row.global === true,
      activeNow: row.activeNow === true
    }))
  };
}
export async function bpmSaveAgentRule(
  input: BpmAgentRuleInput,
  signal?: AbortSignal
): Promise<
  Outcome<{
    agentId: string;
  }>
> {
  const json: Record<string, unknown> = {
    agentUserIds: input.agentUserIds,
    startTime: input.startTime,
    endTime: input.endTime,
    global: input.global,
    enabled: input.enabled !== false
  };
  if (input.agentId) json.agentId = input.agentId;
  if (!input.global && input.versionIds?.length)
    json.versionIds = input.versionIds;
  const outcome = await callApi<{
    agentId?: unknown;
  }>(
    {
      opId: "bpm.design.saveAgent",
      method: "post",
      path: "/bpm/design/agents",
      json,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  return {
    ...outcome,
    data: {
      agentId: asText(
        (
          outcome.data as {
            agentId?: unknown;
          }
        )?.agentId
      )
    }
  };
}
export async function bpmToggleAgentRule(
  agentId: string,
  enabled: boolean,
  signal?: AbortSignal
): Promise<
  Outcome<{
    agentId: string;
    enabled: boolean;
  }>
> {
  const outcome = await callApi<{
    agentId?: unknown;
    enabled?: unknown;
  }>(
    {
      opId: "bpm.design.toggleAgent",
      method: "post",
      path: `/bpm/design/agents/${encodeURIComponent(agentId)}/toggle`,
      json: { enabled },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    agentId?: unknown;
    enabled?: unknown;
  };
  return {
    ...outcome,
    data: {
      agentId: asText(data.agentId) || agentId,
      enabled: data.enabled === true
    }
  };
}
export async function bpmDeleteAgentRule(
  agentId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    agentId: string;
    deleted: boolean;
  }>
> {
  const outcome = await callApi<{
    agentId?: unknown;
    deleted?: unknown;
  }>(
    {
      opId: "bpm.design.deleteAgent",
      method: "post",
      path: `/bpm/design/agents/${encodeURIComponent(agentId)}/delete`,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = (outcome.data ?? {}) as {
    agentId?: unknown;
    deleted?: unknown;
  };
  return {
    ...outcome,
    data: {
      agentId: asText(data.agentId) || agentId,
      deleted: data.deleted === true
    }
  };
}
export interface FormBindingView {
  versionId: string;
  nodeId: string;
  formId: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
}
export function bpmFormBindings(
  versionId: string,
  signal?: AbortSignal
): Promise<Outcome<FormBindingView[]>> {
  return callApi<{
    versionId?: unknown;
    bindings?: unknown;
  }>(
    {
      opId: "bpm.design.formBindings",
      method: "get",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/form-bindings`,
      signal
    },
    "object"
  ).then(outcome => {
    if (isFailure(outcome)) return outcome;
    const data = (outcome.data ?? {}) as {
      bindings?: unknown;
    };
    const bindings = Array.isArray(data.bindings)
      ? (data.bindings as FormBindingView[]).map(row => ({
          versionId: asText(row.versionId),
          nodeId: asText(row.nodeId),
          formId: asText(row.formId),
          updatedAt: asText(row.updatedAt) || null,
          updatedBy: asText(row.updatedBy) || null
        }))
      : [];
    return { ...outcome, data: bindings };
  });
}
export function saveFormBinding(
  versionId: string,
  nodeId: string,
  formId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    versionId: string;
    nodeId: string;
    formId: string;
  }>
> {
  return callApi<{
    versionId?: unknown;
    nodeId?: unknown;
    formId?: unknown;
  }>(
    {
      opId: "bpm.design.saveFormBinding",
      method: "post",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/form-bindings`,
      json: { nodeId, formId } as Record<string, unknown>,
      signal
    },
    "object"
  ).then(outcome =>
    isFailure(outcome)
      ? outcome
      : {
          ...outcome,
          data: {
            versionId: asText(outcome.data?.versionId),
            nodeId: asText(outcome.data?.nodeId) || nodeId,
            formId: asText(outcome.data?.formId) || formId
          }
        }
  );
}
export function deleteFormBinding(
  versionId: string,
  nodeId: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    deleted: boolean;
  }>
> {
  return callApi<{
    deleted?: unknown;
  }>(
    {
      opId: "bpm.design.deleteFormBinding",
      method: "delete",
      path: `/bpm/design/definitions/${encodeURIComponent(versionId)}/form-bindings/${encodeURIComponent(nodeId)}`,
      signal
    },
    "object"
  ).then(outcome =>
    isFailure(outcome)
      ? outcome
      : {
          ...outcome,
          data: {
            deleted:
              (
                outcome.data as {
                  deleted?: unknown;
                }
              )?.deleted === true
          }
        }
  );
}
