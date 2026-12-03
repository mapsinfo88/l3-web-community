<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch
} from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { FLOW_LABEL_DOMAIN } from "../status";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  bpmActivateVersion,
  bpmAssigneeCandidates,
  bpmCategories,
  bpmCreateDefinition,
  bpmCreateVersion,
  bpmDefinitionList,
  bpmDefinitionXml,
  bpmDeleteDefinition,
  bpmDeleteVersion,
  bpmDesignCapabilities,
  bpmDefinitionForms,
  bpmSaveDefinitionXml,
  bpmSetDefinitionStatus,
  type BpmCapabilities,
  type BpmCategory,
  type BpmDefinitionRow
} from "@/api/bpmDesign";
import { metaFormIds } from "@/api/metaForm";
import {
  bpmFormBindings,
  saveFormBinding,
  deleteFormBinding,
  type FormBindingView
} from "@/api/bpmDesign";
import { joinNodeForms, rendererLabel, type NodeFormView } from "./formBinding";
import {
  buildCondition,
  buildPalette,
  formatBytes,
  nodeTypeLabel,
  parseCondition,
  splitIssues,
  validateDiagram,
  xmlByteLength,
  type ConditionOperator,
  type ConditionValueKind,
  type DiagramFlowInfo,
  type DiagramIssue,
  type DiagramNodeInfo
} from "./config";
import { createModeler, createViewer } from "./modeler";
import IconZoomIn from "~icons/ri/zoom-in-line";
import IconZoomOut from "~icons/ri/zoom-out-line";
import IconFit from "~icons/ri/fullscreen-line";
defineOptions({ name: "BpmDesignPage" });
interface BpmnElement {
  id: string;
  type: string;
  businessObject?: {
    name?: string;
    conditionExpression?: {
      body?: string;
    };
    default?: {
      id?: string;
    };
    $type?: string;
    extensionElements?: {
      values?: Array<{
        $type?: string;
        type?: string;
        value?: string;
        mode?: string;
        ratio?: string;
        values?: Array<{
          name?: string;
          value?: string;
        }>;
        days?: string;
        users?: string;
      }>;
    };
  };
  outgoing?: Array<{
    id: string;
  }>;
  incoming?: Array<{
    id: string;
  }>;
  source?: BpmnElement;
  target?: BpmnElement;
  labelTarget?: unknown;
  parent?: BpmnElement;
}
interface ModelingLike {
  updateProperties(element: unknown, properties: Record<string, unknown>): void;
}
interface ModdleLike {
  create(type: string, attrs: Record<string, unknown>): unknown;
}
interface ElementRegistryLike {
  getAll(): BpmnElement[];
}
interface CanvasLike {
  zoom(level?: "fit-viewport" | number): number;
  scroll?(delta: { dx: number; dy: number }): unknown;
}
type ModelerInstance = Awaited<ReturnType<typeof createModeler>>;
type ViewerInstance = Awaited<ReturnType<typeof createViewer>>;
type DiagramInstance = ModelerInstance | ViewerInstance;
const definitions = ref<BpmDefinitionRow[]>([]);
const total = ref(0);
const listPage = reactive({ pageNo: 1, pageSize: 10 });
const filters = reactive({ keyword: "", deployStatus: "1" });
const listView = ref<StateView>(loadingView());
const listLoading = ref(false);
const capabilities = ref<BpmCapabilities | null>(null);
const capabilityError = ref("");
const unknownNodes = ref<string[]>([]);
const selected = ref<BpmDefinitionRow | null>(null);
const nodeForms = ref<Map<string, NodeFormView> | null>(null);
const nodeFormError = ref("");
async function loadNodeForms(versionId: string, signal?: AbortSignal) {
  nodeFormError.value = "";
  const [bindings, formIds] = await Promise.all([
    bpmDefinitionForms(versionId, signal),
    metaFormIds(signal)
  ]);
  if (isFailure(bindings)) {
    nodeForms.value = new Map();
    nodeFormError.value = bindings.message;
    return;
  }
  const available = isFailure(formIds) ? [] : (formIds.data ?? []);
  formIdOptions.value = available;
  nodeForms.value = joinNodeForms(bindings.data?.dataList ?? [], available);
}
const nodeFormView = computed<NodeFormView | undefined>(() => {
  const id = selection.value?.id;
  if (!id || !nodeForms.value) return undefined;
  return nodeForms.value.get(id);
});
const nodeFormText = computed(() =>
  nodeFormError.value
    ? `读取失败：${nodeFormError.value}`
    : rendererLabel(nodeFormView.value)
);
const newBindings = ref<Map<string, FormBindingView>>(new Map());
const formIdOptions = ref<string[]>([]);
const formIdDraft = ref("");
const bindingSaving = ref(false);
const bindingMessage = ref("");
async function loadNewBindings(versionId: string, signal?: AbortSignal) {
  const out = await bpmFormBindings(versionId, signal);
  if (isFailure(out)) {
    bindingMessage.value = `新表单绑定读取失败：${out.message}`;
    return;
  }
  newBindings.value = new Map((out.data ?? []).map(b => [b.nodeId, b]));
}
const currentBinding = computed(() => {
  const id = selection.value?.id;
  return id ? newBindings.value.get(id) : undefined;
});
watch(
  () => [selection.value?.id, currentBinding.value?.formId] as const,
  ([, formId]) => {
    formIdDraft.value = formId ?? "";
    bindingMessage.value = "";
  },
  { immediate: true }
);
async function applyFormBinding() {
  const versionId = selected.value?.versionId;
  const nodeId = selection.value?.id;
  if (!versionId || !nodeId || readOnly.value) return;
  bindingSaving.value = true;
  const out = await saveFormBinding(versionId, nodeId, formIdDraft.value);
  bindingSaving.value = false;
  if (isFailure(out)) {
    bindingMessage.value = `保存失败：${out.message}`;
    return;
  }
  bindingMessage.value = "已保存";
  await loadNewBindings(versionId);
}
async function removeFormBinding() {
  const versionId = selected.value?.versionId;
  const nodeId = selection.value?.id;
  if (!versionId || !nodeId || readOnly.value) return;
  bindingSaving.value = true;
  const out = await deleteFormBinding(versionId, nodeId);
  bindingSaving.value = false;
  if (isFailure(out)) {
    bindingMessage.value = `删除失败：${out.message}`;
    return;
  }
  formIdDraft.value = "";
  await loadNewBindings(versionId);
}
const editorLoading = ref(false);
const editorError = ref("");
const dirty = ref(false);
const saving = ref(false);
const saveMessage = ref("");
const backendWarnings = ref<string[]>([]);
const issues = ref<DiagramIssue[]>([]);
const canvasEl = ref<HTMLElement | null>(null);
const loadedHash = ref("");
const editUnlocked = ref(false);
const readOnly = computed(
  () => selected.value?.deployStatus === "1" && !editUnlocked.value
);
const rowBusy = ref("");
const createDialog = reactive({
  visible: false,
  subject: "",
  description: "",
  typeId: "",
  submitting: false
});
const categories = ref<BpmCategory[]>([]);
const selection = ref<{
  id: string;
  type: string;
  label: string;
  isFlow: boolean;
  isGatewaySource: boolean;
  isDefaultFlow: boolean;
  rawCondition: string;
} | null>(null);
const nameDraft = ref("");
const conditionForm = reactive({
  variable: "",
  operator: "==" as ConditionOperator,
  value: "",
  kind: "string" as ConditionValueKind
});
const LIST_WIDTH_DEFAULT = 500;
const LIST_WIDTH_MIN = 320;
const LIST_WIDTH_MAX = 760;
const listWidth = ref(LIST_WIDTH_DEFAULT);
const layoutEl = ref<HTMLElement | null>(null);
const resizing = ref(false);
function startResize(event: MouseEvent) {
  if (event.button !== 0) return;
  event.preventDefault();
  resizing.value = true;
  document.body.style.cursor = "col-resize";
  document.body.style.userSelect = "none";
  window.addEventListener("mousemove", onResizing);
  window.addEventListener("mouseup", stopResize);
}
function onResizing(event: MouseEvent) {
  if (!resizing.value) return;
  const box = layoutEl.value?.getBoundingClientRect();
  const next = event.clientX - (box?.left ?? 0);
  listWidth.value = Math.min(
    LIST_WIDTH_MAX,
    Math.max(LIST_WIDTH_MIN, Math.round(next))
  );
}
function stopResize() {
  resizing.value = false;
  document.body.style.cursor = "";
  document.body.style.userSelect = "";
  window.removeEventListener("mousemove", onResizing);
  window.removeEventListener("mouseup", stopResize);
}
function resetListWidth() {
  listWidth.value = LIST_WIDTH_DEFAULT;
}
const propsVisible = ref(false);
const propsSuppressedFor = ref<string | null>(null);
function openProps() {
  propsSuppressedFor.value = null;
  propsVisible.value = true;
}
function syncPropsDrawer(id: string | null) {
  if (!id) return;
  if (propsSuppressedFor.value === id) return;
  propsVisible.value = true;
}
watch(
  () => selection.value?.id ?? null,
  id => syncPropsDrawer(id)
);
onBeforeUnmount(() => {
  stopResize();
});
function closeProps() {
  propsVisible.value = false;
  propsSuppressedFor.value = selection.value?.id ?? null;
}
const assigneeForm = reactive({ type: "", value: "" });
const assigneeOptions = ref<
  Array<{
    id: string;
    label: string;
  }>
>([]);
const assigneeLoading = ref(false);
const countersignForm = reactive({
  enabled: false,
  mode: "all" as "all" | "ratio",
  ratioPercent: 50,
  signers: [] as string[]
});
const countersignOptions = ref<
  Array<{
    id: string;
    label: string;
  }>
>([]);
const countersignLoading = ref(false);
const variablesForm = ref<
  Array<{
    name: string;
    value: string;
  }>
>([]);
const overdueForm = reactive({
  enabled: false,
  days: 2,
  users: [] as string[]
});
let diagram: DiagramInstance | null = null;
let modelerInstance: ModelerInstance | null = null;
let selectedElement: BpmnElement | null = null;
const loadedXml = ref("");
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 4;
const isPanning = ref(false);
let panStartX = 0;
let panStartY = 0;
let listSeq = 0;
let editorSeq = 0;
let listCtl: AbortController | null = null;
let editorCtl: AbortController | null = null;
function diagramService<T>(name: string): T | undefined {
  if (!diagram) return undefined;
  const service = (
    diagram as unknown as {
      get(name: string): unknown;
    }
  ).get(name);
  return service as T | undefined;
}
function canvasOf(): CanvasLike | undefined {
  return diagramService<CanvasLike>("canvas");
}
function fitView() {
  canvasOf()?.zoom("fit-viewport");
}
function zoomBy(factor: number) {
  const canvas = canvasOf();
  if (!canvas) return;
  const current = Number(canvas.zoom()) || 1;
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, current * factor));
  canvas.zoom(next);
}
function zoomIn() {
  zoomBy(1.15);
}
function zoomOut() {
  zoomBy(1 / 1.15);
}
function onDiagramWheel(event: WheelEvent) {
  if (!diagram || editorLoading.value || editorError.value) return;
  const canvas = canvasOf();
  if (!canvas) return;
  if (event.ctrlKey || event.metaKey) {
    zoomBy(event.deltaY < 0 ? 1.1 : 0.9);
    return;
  }
  canvas.scroll?.({ dx: 0, dy: event.deltaY });
}
function onDiagramPointerDown(event: PointerEvent) {
  if (!diagram || event.button !== 0 || editorLoading.value) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest(".djs-element")) return;
  if (!canvasOf()?.scroll) return;
  isPanning.value = true;
  panStartX = event.clientX;
  panStartY = event.clientY;
  (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(
    event.pointerId
  );
}
function onDiagramPointerMove(event: PointerEvent) {
  if (!isPanning.value) return;
  const dx = event.clientX - panStartX;
  const dy = event.clientY - panStartY;
  if (dx === 0 && dy === 0) return;
  canvasOf()?.scroll?.({ dx, dy });
  panStartX = event.clientX;
  panStartY = event.clientY;
}
function endPan(event: PointerEvent) {
  if (!isPanning.value) return;
  isPanning.value = false;
  (event.currentTarget as HTMLElement | null)?.releasePointerCapture?.(
    event.pointerId
  );
}
async function destroyDiagram() {
  const current = diagram;
  diagram = null;
  modelerInstance = null;
  if (!current) return;
  try {
    await current.destroy();
  } catch {}
}
const diagramReady = computed(
  () => !!diagram && !editorLoading.value && !editorError.value
);
function localName(element: BpmnElement): string {
  const raw = element.type.includes(":")
    ? element.type.split(":")[1]
    : element.type;
  return raw.charAt(0).toLowerCase() + raw.slice(1);
}
function isFlowNode(element: BpmnElement): boolean {
  if (element.type === "bpmn:SequenceFlow" || element.type === "label") {
    return false;
  }
  if (!element.type.startsWith("bpmn:")) return false;
  return element.parent != null && !element.labelTarget;
}
function collectDiagram(): {
  nodes: DiagramNodeInfo[];
  flows: DiagramFlowInfo[];
} {
  const registry = diagramService<ElementRegistryLike>("elementRegistry");
  const all = registry?.getAll() ?? [];
  const nodes: DiagramNodeInfo[] = [];
  const flows: DiagramFlowInfo[] = [];
  for (const element of all) {
    if (element.type === "bpmn:SequenceFlow") {
      flows.push({
        id: element.id,
        sourceId: element.source?.id ?? "",
        targetId: element.target?.id ?? "",
        condition: element.businessObject?.conditionExpression?.body ?? ""
      });
      continue;
    }
    if (!isFlowNode(element)) continue;
    const type = localName(element);
    nodes.push({
      id: element.id,
      type,
      name: element.businessObject?.name ?? "",
      isStart: type.endsWith("startEvent") || type === "startEvent",
      isEnd: type.endsWith("endEvent") || type === "endEvent",
      isGateway: type.endsWith("Gateway"),
      isTask: type.endsWith("Task"),
      outgoing: (element.outgoing ?? []).map(flow => flow.id),
      incoming: (element.incoming ?? []).map(flow => flow.id),
      defaultFlowId: element.businessObject?.default?.id
    });
  }
  return { nodes, flows };
}
function refreshIssues() {
  if (!diagram || !capabilities.value) return;
  const { nodes, flows } = collectDiagram();
  issues.value = validateDiagram({
    nodes,
    flows,
    supportedNodes: capabilities.value.supportedNodes
  });
}
function resetSelection() {
  selection.value = null;
  selectedElement = null;
  nameDraft.value = "";
  assigneeForm.type = "";
  assigneeForm.value = "";
  assigneeOptions.value = [];
  resetCountersignForm();
  conditionForm.variable = "";
  conditionForm.operator = "==";
  conditionForm.value = "";
  conditionForm.kind = "string";
}
function syncSelection(next: BpmnElement | null) {
  if (!next || next.type === "bpmn:SequenceFlow") {
    selectedElement = next;
    if (!next) {
      resetSelection();
      return;
    }
    const condition = next.businessObject?.conditionExpression?.body ?? "";
    const parts = parseCondition(condition);
    if (parts) {
      conditionForm.variable = parts.variable;
      conditionForm.operator = parts.operator;
      conditionForm.value = parts.value;
      conditionForm.kind = parts.kind;
    } else {
      conditionForm.variable = "";
      conditionForm.operator = "==";
      conditionForm.value = "";
      conditionForm.kind = "string";
    }
    const source = next.source ?? null;
    const sourceName = source?.businessObject?.name?.trim();
    selection.value = {
      id: next.id,
      type: "sequenceFlow",
      label: `${sourceName || source?.id || "?"} → ${next.target?.businessObject?.name?.trim() || next.target?.id || "?"}`,
      isFlow: true,
      isGatewaySource: Boolean(source?.type.endsWith("Gateway")),
      isDefaultFlow: source?.businessObject?.default?.id === next.id,
      rawCondition: condition
    };
    return;
  }
  const local = localName(next);
  selectedElement = next;
  const name = next.businessObject?.name ?? "";
  nameDraft.value = name;
  conditionForm.variable = "";
  conditionForm.operator = "==";
  conditionForm.value = "";
  conditionForm.kind = "string";
  selection.value = {
    id: next.id,
    type: local,
    label: name.trim() ? `${name}（${next.id}）` : next.id,
    isFlow: false,
    isGatewaySource: false,
    isDefaultFlow: false,
    rawCondition: ""
  };
  assigneeForm.type = "";
  assigneeForm.value = "";
  assigneeOptions.value = [];
  if (local === "userTask") {
    const rule = findAssigneeRule(next);
    if (rule) {
      assigneeForm.type = rule.type ?? "";
      assigneeForm.value = rule.value ?? "";
      if (assigneeForm.type === "user" || assigneeForm.type === "group") {
        void loadAssigneeOptions(assigneeForm.type);
      }
    }
    const countersign = findCountersign(next);
    if (countersign) {
      countersignForm.enabled = true;
      countersignForm.mode = countersign.mode === "ratio" ? "ratio" : "all";
      const r = Number(countersign.ratio ?? 0.5);
      countersignForm.ratioPercent = Math.min(
        100,
        Math.max(1, Math.round((Number.isFinite(r) ? r : 0.5) * 100))
      );
      countersignForm.signers = String(countersign.value ?? "")
        .split(",")
        .map(v => v.trim())
        .filter(Boolean);
      void loadCountersignOptions();
    }
    variablesForm.value = findNodeVariables(next).map(item => ({
      name: item.name ?? "",
      value: item.value ?? ""
    }));
    const overdue = findOverdueRule(next);
    overdueForm.enabled = overdue != null;
    overdueForm.days = overdue ? Math.max(1, Number(overdue.days ?? 2)) : 2;
    overdueForm.users = String(overdue?.users ?? "")
      .split(",")
      .map(v => v.trim())
      .filter(Boolean);
    if (overdueForm.enabled) {
      void loadCountersignOptions();
    }
  }
}
function applyName() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    selection.value?.isFlow
  )
    return;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  modeling.updateProperties(selectedElement, { name: nameDraft.value });
  ElMessage.success("节点名称已更新（尚未保存）");
}
function findAssigneeRule(element: BpmnElement) {
  const values = element.businessObject?.extensionElements?.values ?? [];
  return values.find(item => item.$type === "l3:Assignee") ?? null;
}
async function loadAssigneeOptions(type: "user" | "group", keyword = "") {
  assigneeLoading.value = true;
  const outcome = await bpmAssigneeCandidates(type, keyword);
  assigneeLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  assigneeOptions.value = outcome.data.map(item => ({
    id: item.id,
    label: item.name || item.username || item.id
  }));
}
function onAssigneeTypeChange() {
  assigneeForm.value = "";
  assigneeOptions.value = [];
  if (assigneeForm.type === "user" || assigneeForm.type === "group") {
    void loadAssigneeOptions(assigneeForm.type);
  }
}
function searchAssignee(keyword: string) {
  if (assigneeForm.type !== "user" && assigneeForm.type !== "group") return;
  void loadAssigneeOptions(assigneeForm.type, keyword);
}
function applyAssignee() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    selection.value?.isFlow
  )
    return;
  const type = assigneeForm.type;
  if (type !== "" && type !== "starter" && !assigneeForm.value) {
    ElMessage.error("请选择具体的人员或组");
    return;
  }
  const moddle = modelerInstance.get("moddle") as ModdleLike;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  const current =
    selectedElement.businessObject?.extensionElements?.values ?? [];
  const values: unknown[] = current.filter(
    item => item.$type !== "l3:Assignee"
  );
  if (type !== "") {
    values.push(
      moddle.create("l3:Assignee", {
        type,
        value: type === "starter" ? "" : assigneeForm.value
      })
    );
  }
  modeling.updateProperties(selectedElement, {
    extensionElements:
      values.length === 0
        ? undefined
        : moddle.create("bpmn:ExtensionElements", { values })
  });
  ElMessage.success(
    type === "" ? "已清除办理人（尚未保存）" : "办理人已更新（尚未保存）"
  );
}
function resetCountersignForm() {
  countersignForm.enabled = false;
  countersignForm.mode = "all";
  countersignForm.ratioPercent = 50;
  countersignForm.signers = [];
  countersignOptions.value = [];
}
function findCountersign(element: BpmnElement) {
  const values = element.businessObject?.extensionElements?.values ?? [];
  return values.find(item => item.$type === "l3:Countersign") ?? null;
}
async function loadCountersignOptions(keyword = "") {
  countersignLoading.value = true;
  const outcome = await bpmAssigneeCandidates("user", keyword);
  countersignLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  const loaded = outcome.data.map(item => ({
    id: item.id,
    label: item.name || item.username || item.id
  }));
  const known = new Set(loaded.map(item => item.id));
  const kept = countersignOptions.value.filter(
    item => countersignForm.signers.includes(item.id) && !known.has(item.id)
  );
  countersignOptions.value = [...kept, ...loaded];
}
function searchCounterSigner(keyword: string) {
  void loadCountersignOptions(keyword);
}
function onCountersignToggle(value: string | number | boolean) {
  if (value === true && countersignOptions.value.length === 0) {
    void loadCountersignOptions();
  }
}
function applyCountersign() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    selection.value?.isFlow
  )
    return;
  if (countersignForm.signers.length < 2) {
    ElMessage.error("会签至少需要 2 名签署人");
    return;
  }
  if (
    countersignForm.mode === "ratio" &&
    (countersignForm.ratioPercent < 1 || countersignForm.ratioPercent > 100)
  ) {
    ElMessage.error("通过比例要在 1% 到 100% 之间");
    return;
  }
  const moddle = modelerInstance.get("moddle") as ModdleLike;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  const current =
    selectedElement.businessObject?.extensionElements?.values ?? [];
  const values: unknown[] = current.filter(
    item => item.$type !== "l3:Countersign" && item.$type !== "l3:Assignee"
  );
  values.push(
    moddle.create("l3:Countersign", {
      mode: countersignForm.mode,
      ratio:
        countersignForm.mode === "ratio"
          ? String(countersignForm.ratioPercent / 100)
          : "",
      type: "user",
      value: countersignForm.signers.join(",")
    })
  );
  modeling.updateProperties(selectedElement, {
    extensionElements: moddle.create("bpmn:ExtensionElements", { values })
  });
  assigneeForm.type = "";
  assigneeForm.value = "";
  ElMessage.success("会签已配置（尚未保存）");
}
function clearCountersign() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    selection.value?.isFlow
  )
    return;
  const moddle = modelerInstance.get("moddle") as ModdleLike;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  const current =
    selectedElement.businessObject?.extensionElements?.values ?? [];
  const values = current.filter(item => item.$type !== "l3:Countersign");
  modeling.updateProperties(selectedElement, {
    extensionElements:
      values.length === 0
        ? undefined
        : moddle.create("bpmn:ExtensionElements", { values })
  });
  resetCountersignForm();
  ElMessage.success("已取消会签（尚未保存）");
}
function findNodeVariables(element: BpmnElement) {
  const values = element.businessObject?.extensionElements?.values ?? [];
  const group = values.find(item => item.$type === "l3:Variables");
  return group?.values ?? [];
}
function findOverdueRule(element: BpmnElement) {
  const values = element.businessObject?.extensionElements?.values ?? [];
  return values.find(item => item.$type === "l3:Overdue") ?? null;
}
function addVariableRow() {
  variablesForm.value.push({ name: "", value: "" });
}
function removeVariableRow(index: number) {
  variablesForm.value.splice(index, 1);
}
function applyVariables() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    selection.value?.isFlow
  )
    return;
  const rows = variablesForm.value
    .map(item => ({ name: item.name.trim(), value: item.value }))
    .filter(item => item.name);
  const moddle = modelerInstance.get("moddle") as ModdleLike;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  const current =
    selectedElement.businessObject?.extensionElements?.values ?? [];
  const values: unknown[] = current.filter(
    item => item.$type !== "l3:Variables"
  );
  if (rows.length > 0) {
    values.push(
      moddle.create("l3:Variables", {
        values: rows.map(item =>
          moddle.create("l3:Variable", { name: item.name, value: item.value })
        )
      })
    );
  }
  modeling.updateProperties(selectedElement, {
    extensionElements:
      values.length === 0
        ? undefined
        : moddle.create("bpmn:ExtensionElements", { values })
  });
  ElMessage.success(
    rows.length > 0
      ? "节点变量已更新（尚未保存）"
      : "已清除节点变量（尚未保存）"
  );
}
function applyOverdue() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    selection.value?.isFlow
  )
    return;
  const days = Number(overdueForm.days);
  if (overdueForm.enabled && (!Number.isFinite(days) || days <= 0)) {
    ElMessage.error("超时天数必须是正整数");
    return;
  }
  const moddle = modelerInstance.get("moddle") as ModdleLike;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  const current =
    selectedElement.businessObject?.extensionElements?.values ?? [];
  const values: unknown[] = current.filter(item => item.$type !== "l3:Overdue");
  if (overdueForm.enabled) {
    values.push(
      moddle.create("l3:Overdue", {
        days: String(Math.floor(days)),
        users: overdueForm.users.join(",")
      })
    );
  }
  modeling.updateProperties(selectedElement, {
    extensionElements:
      values.length === 0
        ? undefined
        : moddle.create("bpmn:ExtensionElements", { values })
  });
  ElMessage.success(
    overdueForm.enabled
      ? "催办规则已更新（尚未保存）"
      : "已取消催办（尚未保存）"
  );
}
function applyCondition() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    !selection.value?.isFlow
  )
    return;
  let expression: string;
  try {
    expression = buildCondition({
      variable: conditionForm.variable,
      operator: conditionForm.operator,
      value: conditionForm.value,
      kind: conditionForm.kind
    });
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "条件无效");
    return;
  }
  const moddle = modelerInstance.get("moddle") as ModdleLike;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  modeling.updateProperties(selectedElement, {
    conditionExpression: moddle.create("bpmn:FormalExpression", {
      body: expression
    })
  });
  ElMessage.success("出口条件已更新（尚未保存）");
}
function clearCondition() {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    !selection.value?.isFlow
  )
    return;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  modeling.updateProperties(selectedElement, {
    conditionExpression: undefined
  });
  ElMessage.success("出口条件已清除（尚未保存）");
}
function setDefaultFlow(makeDefault: boolean) {
  if (
    readOnly.value ||
    !modelerInstance ||
    !selectedElement ||
    !selection.value?.isFlow
  )
    return;
  const source = selectedElement.source;
  if (!source || !source.type.endsWith("Gateway")) return;
  const modeling = modelerInstance.get("modeling") as ModelingLike;
  if (makeDefault) {
    modeling.updateProperties(selectedElement, {
      conditionExpression: undefined
    });
    modeling.updateProperties(source, {
      default: selectedElement.businessObject
    });
    ElMessage.success("已设为默认流，并清除了该流条件（尚未保存）");
  } else {
    modeling.updateProperties(source, { default: undefined });
    ElMessage.success("已取消默认流（尚未保存）");
  }
}
function attachDiagramEvents(instance: DiagramInstance) {
  const emitter = instance as unknown as {
    on(event: string, handler: (event: unknown) => void): void;
  };
  emitter.on("selection.changed", event => {
    const elements =
      (
        event as {
          newSelection?: BpmnElement[];
        }
      ).newSelection ?? [];
    syncSelection(elements.length === 1 ? elements[0] : null);
  });
  if (instance === modelerInstance) {
    emitter.on("commandStack.changed", () => {
      dirty.value = true;
      saveMessage.value = "";
      refreshIssues();
    });
  }
}
async function ensureDiagram(): Promise<boolean> {
  const wantModeler = !readOnly.value;
  if (diagram && (modelerInstance != null) === wantModeler) return true;
  await destroyDiagram();
  await nextTick();
  if (!canvasEl.value) {
    editorError.value = "画布容器未就绪";
    return false;
  }
  if (wantModeler) {
    if (!capabilities.value) {
      editorError.value =
        capabilityError.value || "引擎能力清单未就绪，无法打开编辑器";
      return false;
    }
    const palette = buildPalette(capabilities.value.supportedNodes);
    unknownNodes.value = palette.unknown;
    modelerInstance = await createModeler(canvasEl.value, palette.entries);
    diagram = modelerInstance;
  } else {
    diagram = await createViewer(canvasEl.value);
  }
  attachDiagramEvents(diagram);
  return true;
}
async function openDefinition(row: BpmDefinitionRow, force = false) {
  if (!row.versionId) return;
  if (!force && selected.value?.versionId === row.versionId && !dirty.value) {
    return;
  }
  if (dirty.value) {
    try {
      await ElMessageBox.confirm(
        "当前流程有未保存的修改，切换后这些修改会丢失。",
        "切换流程定义",
        {
          type: "warning",
          confirmButtonText: "放弃修改并切换",
          cancelButtonText: "继续编辑"
        }
      );
    } catch {
      return;
    }
  }
  editorCtl?.abort();
  editorCtl = new AbortController();
  const current = ++editorSeq;
  selected.value = row;
  void loadNodeForms(row.versionId, editorCtl.signal);
  void loadNewBindings(row.versionId, editorCtl.signal);
  editUnlocked.value = false;
  editorLoading.value = true;
  editorError.value = "";
  saveMessage.value = "";
  backendWarnings.value = [];
  dirty.value = false;
  resetSelection();
  const outcome = await bpmDefinitionXml(row.versionId, editorCtl.signal);
  if (current !== editorSeq) return;
  if (isFailure(outcome)) {
    editorLoading.value = false;
    editorError.value = outcome.message;
    return;
  }
  if (!outcome.data.xml.trim()) {
    editorLoading.value = false;
    editorError.value =
      "该定义 DEFXML 为空（未部署或仅有草稿），没有可编辑的流程图";
    return;
  }
  try {
    loadedXml.value = outcome.data.xml;
    const ready = await ensureDiagram();
    if (current !== editorSeq) return;
    if (!ready || !diagram) {
      editorLoading.value = false;
      return;
    }
    await diagram.importXML(outcome.data.xml);
    if (current !== editorSeq) return;
    fitView();
    loadedHash.value = await sha256Hex(outcome.data.xml);
    editorLoading.value = false;
    dirty.value = false;
    refreshIssues();
  } catch (error) {
    editorLoading.value = false;
    const raw = error instanceof Error ? error.message : String(error);
    editorError.value = /no diagram to display/i.test(raw)
      ? "流程图解析失败：该流程定义缺少图形信息（BPMNDiagram），无法渲染画布。请联系管理员补齐图形段或重新保存一次流程定义。"
      : `流程图解析失败：${raw}`;
  }
}
async function reloadCurrent() {
  if (!selected.value) return;
  await openDefinition(selected.value, true);
}
function handleRowClick(row: BpmDefinitionRow) {
  openDefinition(row);
}
async function sha256Hex(text: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return "";
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}
function isActiveVersion(row: BpmDefinitionRow): boolean {
  return Boolean(row.activeVersionId && row.activeVersionId === row.versionId);
}
function activateLabel(row: BpmDefinitionRow): string {
  if (isActiveVersion(row)) return "已是启动版本";
  if (row.definitionDisableStatus === "0") return "部署生效（流程已停用）";
  if (!row.xmlBytes) return "部署生效（无 XML）";
  return "部署生效";
}
function activateDisabled(row: BpmDefinitionRow): boolean {
  return (
    !row.defId ||
    isActiveVersion(row) ||
    row.definitionDisableStatus === "0" ||
    !row.xmlBytes
  );
}
function openCreateDialog() {
  createDialog.subject = "";
  createDialog.description = "";
  createDialog.typeId = "";
  createDialog.visible = true;
}
async function loadCategories() {
  const outcome = await bpmCategories();
  if (!isFailure(outcome)) {
    categories.value = outcome.data;
  }
}
async function submitCreate() {
  const subject = createDialog.subject.trim();
  if (!subject) {
    ElMessage.error("请填写流程名称");
    return;
  }
  createDialog.submitting = true;
  const outcome = await bpmCreateDefinition({
    subject,
    description: createDialog.description.trim(),
    typeId: createDialog.typeId || undefined
  });
  createDialog.submitting = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  createDialog.visible = false;
  ElMessage.success(
    "已新建流程定义（未部署）。画好流程图保存后，点「设为启动版本」上线"
  );
  await loadDefinitions();
  const created = definitions.value.find(
    row => row.versionId === outcome.data.versionId
  );
  if (created) void openDefinition(created);
}
async function rebuildCurrentDiagram() {
  if (!loadedXml.value || !selected.value) return;
  editorLoading.value = true;
  editorError.value = "";
  saveMessage.value = "";
  resetSelection();
  try {
    const ready = await ensureDiagram();
    if (!ready || !diagram) return;
    await diagram.importXML(loadedXml.value);
    fitView();
    dirty.value = false;
    refreshIssues();
  } catch (error) {
    editorError.value = `流程图重建失败：${error instanceof Error ? error.message : String(error)}`;
  } finally {
    editorLoading.value = false;
  }
}
async function unlockEdit() {
  try {
    await ElMessageBox.confirm(
      "直接修改已部署版本，会让业务下一次发起就用上新定义。推荐用「另存新版本」再设为启动版本。\n\n" +
        "本系统只更新库内定义，运行中实例下次推进会按新定义继续；强制编辑不会影响正在推进的实例。确定要强制编辑？",
      "强制编辑已部署版本",
      {
        type: "warning",
        confirmButtonText: "仍然编辑",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  editUnlocked.value = true;
  await rebuildCurrentDiagram();
}
function handleRowCommand(command: string, row: BpmDefinitionRow) {
  if (command === "version") void createVersionOf(row);
  else if (command === "activate") void activateOf(row);
  else if (command === "delete") void deleteOf(row);
  else if (command === "def-status") void toggleDefinitionStatusOf(row);
  else if (command === "delete-def") void deleteDefinitionOf(row);
}
async function deleteDefinitionOf(row: BpmDefinitionRow) {
  if (!row.defId || rowBusy.value) return;
  const subject = row.subject || "该流程";
  try {
    await ElMessageBox.confirm(
      `删除整个流程定义「${subject}」？\n\n` +
        "这会同时删除它的**全部版本**和授权绑定，不可恢复。\n" +
        "只有「未被设为启动版本 + 无运行中任务 + 无历史实例」的定义才允许删除；\n" +
        "只是想不再发起新流程，请改用「停用」。",
      "删除整个流程定义",
      {
        type: "error",
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        dangerouslyUseHTMLString: false
      }
    );
  } catch {
    return;
  }
  rowBusy.value = row.versionId;
  const outcome = await bpmDeleteDefinition(row.defId);
  rowBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success(
    `已删除「${outcome.data.subject || subject}」：${outcome.data.deletedVersions} 个版本`
  );
  if (selected.value?.defId === row.defId) {
    selected.value = null;
    dirty.value = false;
  }
  await loadDefinitions();
}
async function createVersionOf(row: BpmDefinitionRow) {
  if (!row.defId || rowBusy.value) return;
  try {
    await ElMessageBox.confirm(
      `以 v${row.version || "?"} 为模板新建一个版本；新版本默认未部署，要生效需再点「设为启动版本」。`,
      "另存新版本",
      { type: "info", confirmButtonText: "新建", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  rowBusy.value = row.versionId;
  const outcome = await bpmCreateVersion(row.defId, row.versionId);
  rowBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success(
    `已新建 v${outcome.data.version ?? "?"}（未部署，设为启动版本后生效）`
  );
  await loadDefinitions();
}
async function activateOf(row: BpmDefinitionRow) {
  if (!row.defId || rowBusy.value) return;
  try {
    await ElMessageBox.confirm(
      `部署生效后，业务域下一次发起将使用 v${row.version || "?"}；运行中的实例不受影响。`,
      "部署生效（设为启动版本）",
      { type: "warning", confirmButtonText: "确定", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  rowBusy.value = row.versionId;
  const outcome = await bpmActivateVersion(row.defId, row.versionId);
  rowBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已部署生效，引擎下次 start 生效");
  await loadDefinitions();
}
async function toggleDefinitionStatusOf(row: BpmDefinitionRow) {
  if (rowBusy.value || !row.defId) return;
  const next = row.definitionDisableStatus === "0" ? "1" : "0";
  const action = next === "0" ? "停用" : "启用";
  const tip =
    next === "0"
      ? "将停用整个流程：其下所有版本一起停用，整条流程不能再启动新实例" +
        "（运行中实例与历史数据不受影响）。"
      : "将启用整个流程：定义及其下所有版本一起恢复可用。";
  try {
    await ElMessageBox.confirm(tip, `${action}流程`, {
      type: "warning",
      confirmButtonText: action,
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  rowBusy.value = row.versionId;
  const outcome = await bpmSetDefinitionStatus(row.defId, next);
  rowBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data.warnings.length > 0) {
    ElMessage.warning(outcome.data.warnings.join("；"));
  } else {
    ElMessage.success(`已${action}流程`);
  }
  await loadDefinitions();
}
async function deleteOf(row: BpmDefinitionRow) {
  if (rowBusy.value) return;
  if (row.deployStatus === "1") {
    ElMessageBox.alert(
      `「${row.subject || "该流程"}」v${row.version || "?"} 已部署，不能删除。\n\n` +
        "删除会断掉历史实例与流程定义的关联，所以系统有意禁止。\n" +
        "如果目的是「下线这个流程」，请用「停用」：停用后不能再启动新实例，运行中实例与历史数据都不受影响。",
      "已部署版本不可删除",
      { type: "warning", confirmButtonText: "知道了" }
    ).catch(() => undefined);
    return;
  }
  try {
    await ElMessageBox.confirm(
      `删除 v${row.version || "?"}？只允许未部署、非启动版本、无历史实例的版本。` +
        "（已部署的版本请用「停用」下线，不要删）",
      "删除版本",
      { type: "error", confirmButtonText: "删除", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  rowBusy.value = row.versionId;
  const outcome = await bpmDeleteVersion(row.versionId);
  rowBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已删除");
  if (selected.value?.versionId === row.versionId) {
    selected.value = null;
    dirty.value = false;
  }
  await loadDefinitions();
}
async function saveCurrent() {
  if (readOnly.value || !modelerInstance || !selected.value || saving.value)
    return;
  refreshIssues();
  const { errors } = splitIssues(issues.value);
  if (errors.length > 0) {
    ElMessage.error(`有 ${errors.length} 个错误需要先修正，未提交保存`);
    return;
  }
  let xml = "";
  try {
    const result = await modelerInstance.saveXML({ format: true });
    xml = result.xml ?? "";
  } catch (error) {
    ElMessage.error(
      `生成 BPMN 失败：${error instanceof Error ? error.message : String(error)}`
    );
    return;
  }
  if (!xml.trim()) {
    ElMessage.error("生成的 BPMN 为空，未提交保存");
    return;
  }
  const bytes = xmlByteLength(xml);
  const limit = capabilities.value?.maxXmlBytes ?? 5 * 1024 * 1024;
  if (bytes > limit) {
    ElMessage.error(
      `BPMN 原文 ${formatBytes(bytes)} 超过上限 ${formatBytes(limit)}`
    );
    return;
  }
  const warnings = splitIssues(issues.value).warnings;
  const warningText =
    warnings.length > 0
      ? `\n\n以下警告不阻断保存，但会影响运行：\n- ${warnings
          .map(warning => warning.message)
          .join("\n- ")}`
      : "";
  const deployed = selected.value.deployStatus === "1";
  const deployedNote = deployed
    ? "\n\n注意：该版本已部署。保存会直接更新库内定义，运行中实例下次推进会按新定义继续，改节点或连线可能让在跑的实例走错分支。"
    : "";
  try {
    await ElMessageBox.confirm(
      `保存后立即对引擎生效，运行中的实例下次推进将使用新定义。${deployedNote}${warningText}`,
      "确认保存 BPMN",
      { type: "warning", confirmButtonText: "保存", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  saving.value = true;
  backendWarnings.value = [];
  const outcome = await bpmSaveDefinitionXml(selected.value.versionId, xml, {
    baseXmlHash: loadedHash.value || undefined,
    force: deployed && editUnlocked.value
  });
  saving.value = false;
  if (isFailure(outcome)) {
    saveMessage.value = outcome.message;
    ElMessage.error(outcome.message);
    return;
  }
  dirty.value = false;
  loadedHash.value = outcome.data.xmlHash || (await sha256Hex(xml));
  saveMessage.value = `已保存：${outcome.data.nodeCount ?? "?"} 个节点，${formatBytes(outcome.data.xmlBytes ?? bytes)}，保存即生效。`;
  backendWarnings.value = outcome.data.warnings;
  const row = definitions.value.find(
    item => item.versionId === selected.value?.versionId
  );
  if (row) {
    row.xmlBytes = outcome.data.xmlBytes ?? bytes;
    row.updateTime = new Date().toISOString().slice(0, 10);
  }
  ElMessage.success("保存成功，已对引擎生效");
}
async function loadDefinitions() {
  listCtl?.abort();
  listCtl = new AbortController();
  const current = ++listSeq;
  listLoading.value = true;
  if (definitions.value.length === 0) listView.value = loadingView();
  const outcome = await bpmDefinitionList(
    {
      keyword: filters.keyword,
      deployStatus: filters.deployStatus,
      pageNo: listPage.pageNo,
      pageSize: listPage.pageSize
    },
    listCtl.signal
  );
  if (current !== listSeq) return;
  listLoading.value = false;
  if (isFailure(outcome)) {
    if (definitions.value.length > 0) {
      ElMessage.error(`定义列表刷新失败：${outcome.message}`);
      listView.value = { state: "ready", message: "", retryable: false };
    } else {
      listView.value = toStateView(outcome);
    }
    return;
  }
  definitions.value = outcome.data.dataList;
  total.value = outcome.data.total;
  if (selected.value) {
    const fresh = definitions.value.find(
      row => row.versionId === selected.value?.versionId
    );
    if (fresh) selected.value = fresh;
  }
  listView.value = {
    state: definitions.value.length > 0 ? "ready" : "empty",
    message: definitions.value.length > 0 ? "" : "没有匹配的流程定义",
    retryable: false
  };
}
async function loadCapabilities() {
  capabilityError.value = "";
  const outcome = await bpmDesignCapabilities();
  if (isFailure(outcome)) {
    capabilityError.value = outcome.message;
    return;
  }
  capabilities.value = outcome.data;
  if (unknownNodes.value.length === 0) {
    unknownNodes.value = buildPalette(outcome.data.supportedNodes).unknown;
  }
}
function search() {
  listPage.pageNo = 1;
  loadDefinitions();
}
function resetFilters() {
  filters.keyword = "";
  filters.deployStatus = "1";
  search();
}
function handlePageChange(page: number) {
  listPage.pageNo = page;
  loadDefinitions();
}
onMounted(async () => {
  await Promise.all([loadCapabilities(), loadDefinitions(), loadCategories()]);
});
onBeforeUnmount(() => {
  listCtl?.abort();
  editorCtl?.abort();
  void destroyDiagram();
});
</script>

<template>
  <div
    class="l3-page l3-controls bpm-design"
    :class="{ 'bpm-design--props-open': propsVisible }"
  >
    <header class="bpm-design__head">
      <div>
        <h2>流程定义管理</h2>
        <p>
          新建流程为「未部署」草稿，画好流程图保存后点「设为启动版本」上线；
          停用 /
          启用是对<strong>流程</strong>来说的，「设为启动版本」是对<strong>版本</strong>来说的。
          已部署版本默认只读，改流程请「另存新版本」再设为启动版本；保存立即生效。
        </p>
      </div>
      <div class="bpm-design__caps">
        <StatusTag
          v-if="capabilities"
          :domain="FLOW_LABEL_DOMAIN"
          value="能力-可用"
          :label="`${capabilities.engine} · ${capabilities.level}`"
        />
        <StatusTag
          v-else-if="capabilityError"
          :domain="FLOW_LABEL_DOMAIN"
          value="能力-不可用"
        />
        <StatusTag v-else :domain="FLOW_LABEL_DOMAIN" value="能力-加载中" />
        <span v-if="unknownNodes.length" class="bpm-design__unknown">
          流程含本系统暂不支持的节点：{{ unknownNodes.join("、") }}
        </span>
      </div>
    </header>

    <div
      ref="layoutEl"
      class="bpm-design__layout"
      :style="{ '--bpm-list-width': `${listWidth}px` }"
    >
      <aside class="bpm-design__list">
        <div class="bpm-design__filters">
          <el-input
            v-model="filters.keyword"
            placeholder="版本/定义 ID/名称/描述"
            clearable
            @keyup.enter="search"
          />
          <el-select v-model="filters.deployStatus" class="bpm-design__status">
            <el-option label="已部署" value="1" />
            <el-option label="未部署" value="0" />
            <el-option label="全部" value="" />
          </el-select>
          <div class="bpm-design__filter-actions">
            <el-button type="primary" :loading="listLoading" @click="search">
              查询
            </el-button>
            <el-button @click="resetFilters">重置</el-button>
          </div>
          <el-button
            class="bpm-design__create"
            type="primary"
            plain
            @click="openCreateDialog"
          >
            新建流程定义
          </el-button>
        </div>

        <L3State :view="listView" min-height="260px" @retry="loadDefinitions">
          <el-table
            class="l3-table"
            :data="definitions"
            size="small"
            highlight-current-row
            :current-row-key="selected?.versionId"
            row-key="versionId"
            @row-click="handleRowClick"
          >
            <el-table-column label="流程">
              <template #default="{ row }">
                <div class="bpm-design__name">
                  {{ row.subject || row.actDefKey || row.versionId }}
                </div>
                <div class="bpm-design__sub">
                  {{ row.versionId }} · v{{ row.version || "?" }}
                </div>
              </template>
            </el-table-column>
            <el-table-column label="分类" width="90">
              <template #default="{ row }">
                {{ row.typeName || "—" }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="132">
              <template #default="{ row }">
                <div class="bpm-design__badges">
                  <StatusTag
                    :domain="FLOW_LABEL_DOMAIN"
                    :value="row.deployStatus === '1' ? '已部署' : '未部署'"
                  />

                  <StatusTag
                    v-if="row.definitionDisableStatus === '0'"
                    :domain="FLOW_LABEL_DOMAIN"
                    value="流程停用"
                    title="流程已停用：整条流程不能再启动新实例，运行中实例与历史数据不受影响"
                  />
                  <StatusTag
                    v-if="isActiveVersion(row)"
                    :domain="FLOW_LABEL_DOMAIN"
                    value="启动版本"
                    title="该定义锁定的启动版本（新实例用这个版本）"
                  />

                  <StatusTag
                    v-if="!row.xmlBytes"
                    :domain="FLOW_LABEL_DOMAIN"
                    value="无 XML"
                  />
                </div>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="68" fixed="right">
              <template #default="{ row }">
                <span class="bpm-design__row-more" @click.stop>
                  <el-dropdown
                    trigger="click"
                    @command="handleRowCommand($event, row)"
                  >
                    <el-button
                      size="small"
                      text
                      :loading="rowBusy === row.versionId"
                    >
                      更多
                    </el-button>
                    <template #dropdown>
                      <el-dropdown-menu>
                        <el-dropdown-item command="version">
                          另存新版本
                        </el-dropdown-item>
                        <el-dropdown-item
                          command="activate"
                          :disabled="activateDisabled(row)"
                        >
                          {{ activateLabel(row) }}
                        </el-dropdown-item>

                        <el-dropdown-item
                          command="def-status"
                          :disabled="!row.defId"
                        >
                          {{
                            row.definitionDisableStatus === "0"
                              ? "启用流程"
                              : "停用流程"
                          }}
                        </el-dropdown-item>
                        <el-dropdown-item command="delete" divided>
                          删除（本版本）
                        </el-dropdown-item>
                        <el-dropdown-item
                          command="delete-def"
                          :disabled="!row.defId"
                        >
                          删除整个流程定义
                        </el-dropdown-item>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </span>
              </template>
            </el-table-column>
          </el-table>
        </L3State>

        <PagerBar
          :page-no="listPage.pageNo"
          :page-size="listPage.pageSize"
          :total="total"
          layout="prev, pager, next, total"
          @current-change="handlePageChange"
        />
      </aside>

      <div
        class="bpm-design__splitter"
        :class="{ 'is-resizing': resizing }"
        role="separator"
        aria-orientation="vertical"
        :aria-valuenow="listWidth"
        :aria-valuemin="LIST_WIDTH_MIN"
        :aria-valuemax="LIST_WIDTH_MAX"
        title="拖动调整左栏宽度，双击恢复默认"
        @mousedown="startResize"
        @dblclick="resetListWidth"
      >
        <span class="bpm-design__splitter-grip" />
      </div>

      <main class="bpm-design__editor">
        <div v-if="!selected" class="bpm-design__blank">
          <p>从左侧选择一个流程定义开始编辑。</p>
          <p class="bpm-design__hint">
            新建流程是「未部署」草稿，画好流程图保存后再「设为启动版本」上线。
            保存会直接写入数据，页面不会自动保存。
          </p>
        </div>

        <template v-else>
          <div class="bpm-design__toolbar">
            <div class="bpm-design__title">
              <strong>{{ selected.subject || selected.actDefKey }}</strong>
              <span>v{{ selected.version || "?" }}</span>
              <StatusTag
                v-if="readOnly"
                :domain="FLOW_LABEL_DOMAIN"
                value="只读"
              />
              <StatusTag
                v-if="dirty"
                :domain="FLOW_LABEL_DOMAIN"
                value="未保存"
              />
            </div>
            <div class="bpm-design__actions">
              <el-button-group class="bpm-design__zoom">
                <el-button
                  :icon="IconZoomIn"
                  title="放大（Ctrl/⌘ + 滚轮）"
                  :disabled="!diagramReady"
                  @click="zoomIn"
                />
                <el-button
                  :icon="IconZoomOut"
                  title="缩小（Ctrl/⌘ + 滚轮）"
                  :disabled="!diagramReady"
                  @click="zoomOut"
                />
                <el-button
                  :icon="IconFit"
                  title="适应画布"
                  :disabled="!diagramReady"
                  @click="fitView"
                />
              </el-button-group>
              <el-button :disabled="saving" @click="reloadCurrent">
                重新加载
              </el-button>

              <el-button @click="openProps">属性</el-button>
              <el-button
                type="primary"
                :loading="saving"
                :disabled="readOnly || editorLoading || Boolean(editorError)"
                @click="saveCurrent"
              >
                保存 BPMN
              </el-button>
            </div>
          </div>

          <div v-if="editorError" class="bpm-design__error" role="alert">
            <span>{{ editorError }}</span>
            <el-button size="small" @click="reloadCurrent">重试</el-button>
          </div>

          <div class="bpm-design__stage">
            <div class="bpm-design__canvas-wrap">
              <div
                ref="canvasEl"
                class="bpm-design__canvas"
                :class="{ 'is-panning': isPanning }"
                @pointerdown="onDiagramPointerDown"
                @pointermove="onDiagramPointerMove"
                @pointerup="endPan"
                @pointercancel="endPan"
                @wheel.prevent="onDiagramWheel"
              />
              <div
                v-if="readOnly && !editorLoading && !editorError"
                class="bpm-design__readonly"
              >
                <p>
                  已部署版本只读：可缩放、拖动空白处平移、点选节点查看属性。
                </p>
                <p class="bpm-design__readonly-hint">
                  Ctrl/⌘ +
                  滚轮缩放，普通滚轮上下平移；改流程建议「另存新版本」再设为启动版本。
                </p>
                <div class="bpm-design__readonly-actions">
                  <el-button
                    size="small"
                    type="warning"
                    plain
                    @click="unlockEdit"
                  >
                    强制编辑
                  </el-button>
                  <el-button
                    size="small"
                    type="primary"
                    plain
                    @click="selected && createVersionOf(selected)"
                  >
                    另存新版本
                  </el-button>
                </div>
              </div>
              <div v-if="editorLoading" class="bpm-design__canvas-mask">
                正在加载流程图…
              </div>
            </div>
          </div>
        </template>
      </main>

      <aside v-show="propsVisible" class="bpm-design__props">
        <header class="bpm-design__props-head">
          <strong>节点属性</strong>
          <el-button link size="small" @click="closeProps"> 关闭 </el-button>
        </header>
        <div class="bpm-design__props-body">
          <p v-if="readOnly" class="bpm-design__hint">
            已部署版本只读，这里只查看属性；需要修改请「另存新版本」或点画布上的「强制编辑」。
          </p>
          <template v-if="selection">
            <div class="bpm-design__prop-row">
              <label>选中</label>
              <span class="bpm-design__prop-value">
                {{ selection.label }}
              </span>
            </div>
            <div class="bpm-design__prop-row">
              <label>类型</label>
              <span class="bpm-design__prop-value">
                {{ selection.isFlow ? "连线" : nodeTypeLabel(selection.type) }}
              </span>
            </div>

            <template v-if="!selection.isFlow">
              <div class="bpm-design__prop-row is-block">
                <label>业务表单</label>
                <span class="bpm-design__prop-value">
                  {{ nodeFormText }}
                </span>
              </div>

              <div class="bpm-design__prop-row is-block">
                <label>新表单绑定</label>
                <span class="bpm-design__prop-value">
                  <el-select
                    v-model="formIdDraft"
                    filterable
                    clearable
                    placeholder="未绑定"
                    :disabled="readOnly"
                    size="small"
                    style="width: 100%"
                  >
                    <el-option
                      v-for="id in formIdOptions"
                      :key="id"
                      :label="id"
                      :value="id"
                    />
                  </el-select>
                  <span v-if="bindingMessage" class="bpm-design__sub">{{
                    bindingMessage
                  }}</span>
                  <el-button
                    v-if="!readOnly"
                    size="small"
                    type="primary"
                    text
                    :loading="bindingSaving"
                    @click="applyFormBinding"
                    >保存绑定</el-button
                  >
                  <el-button
                    v-if="!readOnly && currentBinding"
                    size="small"
                    type="danger"
                    text
                    :loading="bindingSaving"
                    @click="removeFormBinding"
                    >移除</el-button
                  >
                </span>
              </div>
              <div class="bpm-design__prop-row is-block">
                <label>节点名称</label>
                <el-input
                  v-model="nameDraft"
                  :disabled="readOnly"
                  placeholder="留空则不显示名称"
                  clearable
                  @change="applyName"
                />
              </div>

              <div
                v-if="selection.type === 'userTask'"
                class="bpm-design__prop-row is-block"
              >
                <label>办理人</label>
                <el-select
                  v-model="assigneeForm.type"
                  placeholder="未配置（任何人可办）"
                  :disabled="readOnly || countersignForm.enabled"
                  @change="onAssigneeTypeChange"
                >
                  <el-option label="未配置" value="" />
                  <el-option label="指定人员" value="user" />
                  <el-option label="指定组" value="group" />
                  <el-option label="流程发起人" value="starter" />
                </el-select>
                <el-select
                  v-if="
                    assigneeForm.type === 'user' ||
                    assigneeForm.type === 'group'
                  "
                  v-model="assigneeForm.value"
                  :disabled="readOnly"
                  filterable
                  remote
                  :remote-method="searchAssignee"
                  :loading="assigneeLoading"
                  placeholder="搜索并选择"
                >
                  <el-option
                    v-for="item in assigneeOptions"
                    :key="item.id"
                    :label="item.label"
                    :value="item.id"
                  />
                </el-select>
                <div class="bpm-design__condition-actions">
                  <el-button
                    size="small"
                    type="primary"
                    :disabled="readOnly || countersignForm.enabled"
                    @click="applyAssignee"
                  >
                    应用办理人
                  </el-button>
                </div>
                <p class="bpm-design__hint">
                  保存后生效；未配置办理人的节点，任何人都能看到待办。
                </p>
              </div>

              <div
                v-if="selection.type === 'userTask'"
                class="bpm-design__prop-row is-block"
              >
                <label>会签</label>
                <el-switch
                  v-model="countersignForm.enabled"
                  :disabled="readOnly"
                  active-text="多人共办同一节点"
                  @change="onCountersignToggle"
                />
                <template v-if="countersignForm.enabled">
                  <el-select
                    v-model="countersignForm.mode"
                    :disabled="readOnly"
                  >
                    <el-option label="全部签完才推进" value="all" />
                    <el-option label="达到比例即通过" value="ratio" />
                  </el-select>
                  <div
                    v-if="countersignForm.mode === 'ratio'"
                    class="bpm-design__condition"
                  >
                    <span class="bpm-design__hint">通过比例</span>
                    <el-input-number
                      v-model="countersignForm.ratioPercent"
                      :disabled="readOnly"
                      :min="1"
                      :max="100"
                      :step="10"
                      controls-position="right"
                    />
                    <span class="bpm-design__hint">
                      %（{{
                        Math.ceil(
                          (countersignForm.ratioPercent / 100) *
                            countersignForm.signers.length
                        )
                      }}
                      票通过）
                    </span>
                  </div>
                  <el-select
                    v-model="countersignForm.signers"
                    :disabled="readOnly"
                    multiple
                    filterable
                    remote
                    :remote-method="searchCounterSigner"
                    :loading="countersignLoading"
                    placeholder="搜索并选择会签人（至少 2 人）"
                  >
                    <el-option
                      v-for="item in countersignOptions"
                      :key="item.id"
                      :label="item.label"
                      :value="item.id"
                    />
                  </el-select>
                  <div class="bpm-design__condition-actions">
                    <el-button
                      size="small"
                      type="primary"
                      :disabled="readOnly"
                      @click="applyCountersign"
                    >
                      应用会签
                    </el-button>
                    <el-button
                      size="small"
                      :disabled="readOnly"
                      @click="clearCountersign"
                    >
                      取消会签
                    </el-button>
                  </div>
                  <p class="bpm-design__hint">
                    会签以名单为准，应用后会清除该节点原有的办理人配置，保存后生效。
                  </p>
                </template>
              </div>

              <div
                v-if="selection.type === 'userTask'"
                class="bpm-design__prop-row is-block"
              >
                <label>节点变量</label>
                <p class="bpm-design__hint">
                  进入该节点时写入变量；已存在的同名变量不覆盖。
                </p>
                <div
                  v-for="(row, index) in variablesForm"
                  :key="index"
                  class="bpm-design__condition"
                >
                  <el-input
                    v-model="row.name"
                    :disabled="readOnly"
                    placeholder="变量名"
                  />
                  <el-input
                    v-model="row.value"
                    :disabled="readOnly"
                    placeholder="变量值"
                  />
                  <el-button
                    link
                    type="danger"
                    :disabled="readOnly"
                    @click="removeVariableRow(index)"
                  >
                    删除
                  </el-button>
                </div>
                <div class="bpm-design__condition-actions">
                  <el-button
                    size="small"
                    :disabled="readOnly"
                    @click="addVariableRow"
                  >
                    添加变量
                  </el-button>
                  <el-button
                    size="small"
                    type="primary"
                    :disabled="readOnly"
                    @click="applyVariables"
                  >
                    应用变量
                  </el-button>
                </div>
              </div>

              <div
                v-if="selection.type === 'userTask'"
                class="bpm-design__prop-row is-block"
              >
                <label>任务催办</label>
                <el-switch
                  v-model="overdueForm.enabled"
                  :disabled="readOnly"
                  active-text="超过时限后可催办"
                />
                <template v-if="overdueForm.enabled">
                  <div class="bpm-design__condition">
                    <span class="bpm-design__hint">超时</span>
                    <el-input-number
                      v-model="overdueForm.days"
                      :disabled="readOnly"
                      :min="1"
                      :max="365"
                      controls-position="right"
                    />
                    <span class="bpm-design__hint">天后可催办</span>
                  </div>
                  <el-select
                    v-model="overdueForm.users"
                    :disabled="readOnly"
                    multiple
                    filterable
                    remote
                    :remote-method="searchCounterSigner"
                    :loading="countersignLoading"
                    placeholder="可催办人（留空=任何登录人）"
                  >
                    <el-option
                      v-for="item in countersignOptions"
                      :key="item.id"
                      :label="item.label"
                      :value="item.id"
                    />
                  </el-select>
                  <div class="bpm-design__condition-actions">
                    <el-button
                      size="small"
                      type="primary"
                      :disabled="readOnly"
                      @click="applyOverdue"
                    >
                      应用催办
                    </el-button>
                  </div>
                  <p class="bpm-design__hint">
                    按任务到达时间判定「已超时」；催办只记入办理记录，不会自动发消息。
                  </p>
                </template>
              </div>
            </template>

            <template v-else>
              <div class="bpm-design__prop-row is-block">
                <label>出口条件</label>
                <div class="bpm-design__condition">
                  <el-input
                    v-model="conditionForm.variable"
                    :disabled="readOnly"
                    placeholder="变量名"
                  />
                  <el-select
                    v-model="conditionForm.operator"
                    :disabled="readOnly"
                  >
                    <el-option label="等于 ==" value="==" />
                    <el-option label="不等于 !=" value="!=" />
                  </el-select>
                  <el-select v-model="conditionForm.kind" :disabled="readOnly">
                    <el-option label="字符串" value="string" />
                    <el-option label="数字" value="number" />
                  </el-select>
                  <el-input
                    v-model="conditionForm.value"
                    :disabled="readOnly"
                    placeholder="比较值"
                  />
                </div>
                <div class="bpm-design__condition-actions">
                  <el-button
                    size="small"
                    type="primary"
                    :disabled="readOnly"
                    @click="applyCondition"
                  >
                    应用条件
                  </el-button>
                  <el-button
                    size="small"
                    :disabled="readOnly"
                    @click="clearCondition"
                  >
                    清除条件
                  </el-button>
                </div>
                <p v-if="selection.rawCondition" class="bpm-design__raw">
                  当前：{{ selection.rawCondition }}
                </p>
                <p
                  v-else-if="conditionForm.variable || conditionForm.value"
                  class="bpm-design__raw"
                >
                  当前未设置条件
                </p>
                <p class="bpm-design__hint">
                  只支持「等于 / 不等于 / 数值比较」三种条件，不支持
                  &&、||、函数与括号。
                </p>
              </div>

              <div
                v-if="selection.isGatewaySource"
                class="bpm-design__prop-row is-block"
              >
                <label>默认流</label>
                <StatusTag
                  v-if="selection.isDefaultFlow"
                  :domain="FLOW_LABEL_DOMAIN"
                  value="当前连线是该网关的默认流"
                />
                <el-button
                  v-if="!selection.isDefaultFlow"
                  size="small"
                  :disabled="readOnly"
                  @click="setDefaultFlow(true)"
                >
                  设为默认流（并清除条件）
                </el-button>
                <el-button
                  v-else
                  size="small"
                  :disabled="readOnly"
                  @click="setDefaultFlow(false)"
                >
                  取消默认流
                </el-button>
              </div>
            </template>
          </template>
          <p v-else class="bpm-design__hint">
            {{
              readOnly
                ? "在图上选中一个节点或连线以查看属性。"
                : "在图上选中一个节点或连线以编辑属性。"
            }}
          </p>

          <div class="bpm-design__issues">
            <div class="bpm-design__issues-head">
              <h3>保存前检查</h3>
              <el-button
                size="small"
                link
                type="primary"
                @click="refreshIssues"
              >
                重新检查
              </el-button>
            </div>
            <p v-if="issues.length === 0" class="bpm-design__ok">
              未发现问题。
            </p>
            <ul v-else>
              <li
                v-for="(issue, index) in issues"
                :key="`${issue.level}-${index}`"
                :class="`is-${issue.level}`"
              >
                <strong>{{ issue.level === "error" ? "错误" : "警告" }}</strong>
                {{ issue.message }}
              </li>
            </ul>
          </div>

          <div v-if="saveMessage" class="bpm-design__saved">
            {{ saveMessage }}
          </div>
          <div v-if="backendWarnings.length" class="bpm-design__warnings">
            <strong>校验提示（已保存）</strong>
            <ul>
              <li v-for="(warning, index) in backendWarnings" :key="index">
                {{ warning }}
              </li>
            </ul>
          </div>
        </div>
      </aside>
    </div>

    <el-dialog
      v-model="createDialog.visible"
      title="新建流程定义"
      width="460px"
      :close-on-click-modal="!createDialog.submitting"
    >
      <el-form label-width="76px" @submit.prevent>
        <el-form-item label="流程名称" required>
          <el-input
            v-model="createDialog.subject"
            maxlength="50"
            show-word-limit
            placeholder="例如：流量计校验流程"
          />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="createDialog.description"
            type="textarea"
            :rows="2"
            maxlength="1000"
            placeholder="可选"
          />
        </el-form-item>
        <el-form-item label="分类">
          <el-select
            v-model="createDialog.typeId"
            clearable
            filterable
            placeholder="可选；在「流程分类」里维护"
            style="width: 100%"
          >
            <el-option
              v-for="item in categories"
              :key="item.typeId"
              :label="item.typeName || item.typeId"
              :value="item.typeId"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="首版">
          <span class="bpm-design__hint">
            系统会生成「开始 → 办理 → 结束」的最小流程，首版自动启用。
          </span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button
          :disabled="createDialog.submitting"
          @click="createDialog.visible = false"
        >
          取消
        </el-button>
        <el-button
          type="primary"
          :loading="createDialog.submitting"
          @click="submitCreate"
        >
          创建
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.bpm-design {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 640px;

  &--props-open {
    .bpm-design__layout {
      grid-template-columns:
        minmax(260px, var(--bpm-list-width)) 6px minmax(320px, 1fr)
        var(--bpm-props-width);
    }
  }

  &__head {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: flex-start;
    justify-content: space-between;

    h2 {
      margin: 0 0 4px;
      font-size: 18px;
    }

    p {
      margin: 0;
      max-width: 860px;
      color: var(--el-text-color-secondary);
      font-size: 12px;
      line-height: 1.6;
    }

    code {
      padding: 0 4px;
      background: var(--el-fill-color-light);
      border-radius: 3px;
    }
  }

  &__caps {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: flex-end;
  }

  &__unknown {
    max-width: 320px;
    color: var(--el-color-warning);
    font-size: 12px;
    text-align: right;
  }

  &__layout {
    display: grid;
    --bpm-props-width: 340px;
    grid-template-columns:
      minmax(260px, var(--bpm-list-width, 500px))
      6px minmax(320px, 1fr);
    gap: 12px;
    min-height: 0;
    flex: 1;
  }

  &__list,
  &__editor {
    min-height: 0;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
  }

  &__list {
    display: flex;
    flex-direction: column;
    padding: 10px;
  }

  &__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 8px;

    :deep(.el-input) {
      flex: 1;
    }
  }

  &__status {
    width: 96px;
  }

  &__filter-actions {
    display: flex;
    gap: 6px;
    width: 100%;
  }

  &__create {
    width: 100%;
    margin-top: 8px;
  }

  &__badges {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  &__row-more {
    padding: 0 4px;

    :deep(.el-button) {
      padding: 2px 4px;
    }
  }

  &__name {
    font-size: 13px;
    line-height: 1.4;
  }

  &__sub {
    color: var(--el-text-color-secondary);
    font-size: 11px;
    word-break: break-all;
  }

  &__editor {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__blank {
    padding: 48px 24px;
    color: var(--el-text-color-secondary);
    text-align: center;
  }

  &__hint {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  &__toolbar {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    min-width: 0;
  }

  &__title {
    display: flex;
    gap: 8px;
    align-items: center;
    flex: 1 1 auto;
    min-width: 0;

    strong {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    span {
      color: var(--el-text-color-secondary);
      font-size: 12px;
    }
  }

  &__actions {
    display: flex;
    flex: none;
    gap: 8px;
  }

  &__error {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    font-size: 13px;
  }

  &__stage {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: 1;
    min-height: 0;
  }

  &__splitter {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 3px;
    cursor: col-resize;
    transition: background-color 0.15s;

    &:hover,
    &.is-resizing {
      background: var(--el-color-primary-light-8);
    }

    &.is-resizing .bpm-design__splitter-grip {
      background: var(--el-color-primary);
    }
  }

  &__splitter-grip {
    width: 2px;
    height: 40px;
    border-radius: 1px;
    background: var(--el-border-color);
    transition: background-color 0.15s;
  }

  &__canvas-wrap {
    position: relative;
    min-height: 460px;
    background:
      linear-gradient(90deg, var(--l3-canvas-grid) 1px, transparent 1px),
      linear-gradient(var(--l3-canvas-grid) 1px, transparent 1px);
    background-size: 20px 20px;
  }

  &__readonly {
    position: absolute;
    z-index: 5;
    top: 8px;
    right: 8px;
    left: 8px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
    justify-content: space-between;
    padding: 7px 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    background: var(--el-bg-color-overlay);
    box-shadow: var(--el-box-shadow-light);
    font-size: 12px;
    color: var(--el-text-color-secondary);
    pointer-events: none;

    p {
      margin: 0;
    }
  }

  &__readonly-hint {
    color: var(--el-text-color-tertiary);
  }

  &__readonly-actions {
    display: flex;
    gap: 8px;
    pointer-events: auto;
  }

  &__canvas {
    position: absolute;
    inset: 0;
    cursor: grab;

    &.is-panning {
      cursor: grabbing;
    }
  }

  &__zoom {
    flex: 0 0 auto;
  }

  &__canvas-mask {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--el-text-color-secondary);
    background: var(--el-bg-color);
    opacity: 0.86;
  }

  &__props {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    padding: 10px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    background: var(--el-bg-color);

    h3 {
      margin: 0 0 8px;
      font-size: 13px;
    }
  }

  &__props-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;

    strong {
      font-size: 13px;
    }
  }

  &__props-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  &__prop-row {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 10px;
    font-size: 12px;

    label {
      flex: none;
      width: 58px;
      color: var(--el-text-color-secondary);
    }

    &.is-block {
      flex-direction: column;
      align-items: stretch;

      label {
        width: auto;
      }
    }
  }

  &__prop-value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__condition {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  &__condition-actions {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }

  &__raw {
    margin: 6px 0 0;
    font-family: monospace;
    font-size: 11px;
    word-break: break-all;
  }

  &__issues {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px dashed var(--el-border-color);

    ul {
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }

    li {
      margin-bottom: 6px;
      padding: 6px 8px;
      font-size: 12px;
      line-height: 1.5;
      border-radius: 4px;

      strong {
        margin-right: 4px;
      }

      &.is-error {
        color: var(--el-color-danger);
        background: var(--el-color-danger-light-9);
      }

      &.is-warning {
        color: var(--el-color-warning-dark-2);
        background: var(--el-color-warning-light-9);
      }
    }
  }

  &__issues-head {
    display: flex;
    align-items: center;
    justify-content: space-between;

    h3 {
      margin: 0;
    }
  }

  &__ok {
    margin: 6px 0 0;
    color: var(--el-color-success);
    font-size: 12px;
  }

  &__saved {
    margin-top: 12px;
    padding: 8px;
    color: var(--el-color-success-dark-2);
    background: var(--el-color-success-light-9);
    font-size: 12px;
    border-radius: 4px;
  }

  &__warnings {
    margin-top: 8px;
    padding: 8px;
    color: var(--el-color-warning-dark-2);
    background: var(--el-color-warning-light-9);
    font-size: 12px;
    border-radius: 4px;

    ul {
      margin: 4px 0 0;
      padding-left: 16px;
    }
  }
}

@media (max-width: 960px) {
  .bpm-design__layout {
    grid-template-columns: 1fr;
  }

  .bpm-design--props-open .bpm-design__layout {
    grid-template-columns: 1fr;
  }

  .bpm-design__splitter {
    display: none;
  }

  .bpm-design__stage {
    grid-template-columns: 1fr;
  }
}
</style>
