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
import { useRoute } from "vue-router";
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
  bpmDefinitionList,
  bpmDefinitionXml,
  bpmDesignInstances,
  bpmInstanceDetail,
  bpmResumeInstance,
  bpmSuspendInstance,
  bpmTerminateInstance,
  type BpmDefinitionRow,
  type BpmInstanceDetail,
  type BpmInstanceRow,
  type BpmTask
} from "@/api/bpmDesign";
import { createViewer } from "./modeler";
defineOptions({ name: "BpmInstancesPage" });
interface ViewerElement {
  id: string;
  type: string;
  businessObject?: {
    name?: string;
  };
}
interface ElementRegistryLike {
  get(id: string): ViewerElement | undefined;
}
interface CanvasLike {
  addMarker(element: ViewerElement, marker: string): void;
  removeMarker(element: ViewerElement, marker: string): void;
  zoom(level: "fit-viewport"): unknown;
  scrollToElement?(element: ViewerElement): void;
}
const MARKER = "bpm-instance-current";
const definitions = ref<BpmDefinitionRow[]>([]);
const definitionsLoading = ref(false);
const definitionError = ref("");
const selectedVersionId = ref("");
const instances = ref<BpmInstanceRow[]>([]);
const total = ref(0);
const page = reactive({ pageNo: 1, pageSize: 20 });
const instanceView = ref<StateView>(loadingView());
const instanceLoading = ref(false);
const selectedInstance = ref<BpmInstanceRow | null>(null);
const autoRefresh = ref(false);
const route = useRoute();
const filters = reactive({
  status: "running",
  startUserId: "",
  startFrom: "",
  startTo: ""
});
const pageTitle = computed(() =>
  route.path.endsWith("/history") ? "流程历史管理" : "流程实例管理"
);
const detailVisible = ref(false);
const detail = ref<BpmInstanceDetail | null>(null);
const detailLoading = ref(false);
const actionBusy = ref("");
const viewerEl = ref<HTMLElement | null>(null);
const xmlLoading = ref(false);
const xmlError = ref("");
const currentActIds = ref<string[]>([]);
const missingActIds = ref<string[]>([]);
const xmlCache = new Map<string, string>();
let viewer: Awaited<ReturnType<typeof createViewer>> | null = null;
let markedIds: string[] = [];
let defCtl: AbortController | null = null;
let instCtl: AbortController | null = null;
let xmlCtl: AbortController | null = null;
let instSeq = 0;
let xmlSeq = 0;
let timer: number | null = null;
const selectedDefinition = computed(
  () =>
    definitions.value.find(row => row.versionId === selectedVersionId.value) ??
    null
);
const selectedTasks = computed<BpmTask[]>(
  () => selectedInstance.value?.tasks ?? []
);
function definitionLabel(row: BpmDefinitionRow): string {
  const name = row.subject || row.actDefKey || row.versionId;
  const suffix = row.deployStatus === "1" ? "" : "（未部署）";
  return `${name} · v${row.version || "?"}${suffix}`;
}
function actLabel(id: string): string {
  if (!viewer) return id;
  const registry = viewer.get("elementRegistry") as
    | ElementRegistryLike
    | undefined;
  const element = registry?.get(id);
  return element?.businessObject?.name?.trim() || id;
}
function currentIds(row: BpmInstanceRow | null): string[] {
  if (!row) return [];
  if (row.currentActIds && row.currentActIds.length > 0) {
    return row.currentActIds;
  }
  return row.currentActId ? [row.currentActId] : [];
}
function taskSummary(row: BpmInstanceRow): string {
  const tasks = row.tasks ?? [];
  if (tasks.length === 0) return "无待办";
  const names = tasks.map(task => task.taskName || task.taskId || "待办");
  if (names.length <= 2) return names.join("、");
  return `${names.slice(0, 2).join("、")} 等 ${names.length} 项`;
}
async function ensureViewer(): Promise<boolean> {
  if (viewer) return true;
  await nextTick();
  if (!viewerEl.value) return false;
  viewer = await createViewer(viewerEl.value);
  return true;
}
function clearMarkers() {
  if (!viewer) return;
  const registry = viewer.get("elementRegistry") as
    | ElementRegistryLike
    | undefined;
  const canvas = viewer.get("canvas") as CanvasLike;
  for (const id of markedIds) {
    const element = registry?.get(id);
    if (element) {
      canvas.removeMarker(element, MARKER);
    }
  }
  markedIds = [];
}
function applyMarkers(row: BpmInstanceRow | null) {
  if (!viewer) return;
  const canvas = viewer.get("canvas") as CanvasLike;
  const registry = viewer.get("elementRegistry") as
    | ElementRegistryLike
    | undefined;
  clearMarkers();
  const ids = currentIds(row);
  const missing: string[] = [];
  if (ids.length > 0) {
    canvas.zoom("fit-viewport");
  }
  for (const id of ids) {
    const element = registry?.get(id);
    if (!element || element.type === "bpmn:SequenceFlow") {
      missing.push(id);
      continue;
    }
    canvas.addMarker(element, MARKER);
    markedIds.push(id);
  }
  if (markedIds.length === 1) {
    const element = registry?.get(markedIds[0]);
    if (element) canvas.scrollToElement?.(element);
  }
  missingActIds.value = missing;
}
async function importXml(versionId: string) {
  const current = ++xmlSeq;
  xmlError.value = "";
  if (viewer) {
    try {
      await viewer.clear();
    } catch {}
    markedIds = [];
    if (current !== xmlSeq) return;
  }
  const cached = xmlCache.get(versionId);
  let xml = cached ?? "";
  if (!cached) {
    xmlCtl?.abort();
    xmlCtl = new AbortController();
    xmlLoading.value = true;
    const outcome = await bpmDefinitionXml(versionId, xmlCtl.signal);
    if (current !== xmlSeq) return;
    xmlLoading.value = false;
    if (isFailure(outcome)) {
      xmlError.value = `流程图加载失败：${outcome.message}`;
      return;
    }
    xml = outcome.data.xml;
    if (!xml.trim()) {
      xmlError.value = "该定义 DEFXML 为空（未部署或仅有草稿），无法叠色";
      return;
    }
    xmlCache.set(versionId, xml);
  }
  try {
    const ready = await ensureViewer();
    if (current !== xmlSeq) return;
    if (!ready || !viewer) {
      xmlError.value = "画布容器未就绪";
      return;
    }
    await viewer.importXML(xml);
    if (current !== xmlSeq) return;
    applyMarkers(selectedInstance.value);
  } catch (error) {
    if (current !== xmlSeq) return;
    xmlError.value = `流程图解析失败：${error instanceof Error ? error.message : String(error)}`;
  }
}
async function loadDefinitions() {
  defCtl?.abort();
  defCtl = new AbortController();
  definitionsLoading.value = true;
  definitionError.value = "";
  const outcome = await bpmDefinitionList(
    { pageNo: 1, pageSize: 200 },
    defCtl.signal
  );
  definitionsLoading.value = false;
  if (isFailure(outcome)) {
    definitionError.value = outcome.message;
    return;
  }
  definitions.value = outcome.data.dataList;
  if (!selectedVersionId.value && definitions.value.length > 0) {
    selectedVersionId.value = definitions.value[0].versionId;
  }
}
async function loadInstances(silent = false) {
  if (!selectedVersionId.value) return;
  instCtl?.abort();
  instCtl = new AbortController();
  const current = ++instSeq;
  if (!silent) {
    instanceLoading.value = true;
    if (instances.value.length === 0) instanceView.value = loadingView();
  }
  const outcome = await bpmDesignInstances(
    {
      versionId: selectedVersionId.value,
      status: filters.status,
      startUserId: filters.startUserId,
      startFrom: filters.startFrom,
      startTo: filters.startTo,
      pageNo: page.pageNo,
      pageSize: page.pageSize
    },
    instCtl.signal
  );
  if (current !== instSeq) return;
  instanceLoading.value = false;
  if (isFailure(outcome)) {
    if (instances.value.length > 0) {
      ElMessage.error(`实例刷新失败：${outcome.message}`);
      return;
    }
    instanceView.value = toStateView(outcome);
    return;
  }
  instances.value = outcome.data.dataList;
  total.value = outcome.data.total;
  instanceView.value = {
    state: instances.value.length > 0 ? "ready" : "empty",
    message:
      instances.value.length > 0
        ? ""
        : filters.status === "finished"
          ? "没有已结束的实例"
          : "该流程定义当前没有运行中的实例",
    retryable: false
  };
  const keepId = selectedInstance.value?.processInstanceId;
  const kept = keepId
    ? instances.value.find(row => row.processInstanceId === keepId)
    : null;
  selectedInstance.value = kept ?? instances.value[0] ?? null;
  applyMarkers(selectedInstance.value);
}
function selectInstance(row: BpmInstanceRow) {
  selectedInstance.value = row;
  applyMarkers(row);
}
async function loadDetail(processInstanceId: string) {
  detailLoading.value = true;
  const outcome = await bpmInstanceDetail(processInstanceId);
  detailLoading.value = false;
  if (isFailure(outcome)) {
    detail.value = null;
    ElMessage.error(outcome.message);
    return;
  }
  detail.value = outcome.data;
}
function openDetail(row: BpmInstanceRow) {
  detailVisible.value = true;
  detail.value = null;
  void loadDetail(row.processInstanceId);
}
async function terminateInstance(processInstanceId: string) {
  if (actionBusy.value) return;
  let reason = "";
  try {
    const result = await ElMessageBox.prompt(
      "终止原因会写进流程历史，事后可追溯。",
      "终止流程实例",
      {
        confirmButtonText: "终止",
        cancelButtonText: "取消",
        inputPlaceholder: "例如：计划作废，人工终止",
        inputValidator: (value: string) =>
          value && value.trim() ? true : "请填写终止原因"
      }
    );
    reason = result.value ?? "";
  } catch {
    return;
  }
  actionBusy.value = processInstanceId;
  const outcome = await bpmTerminateInstance(processInstanceId, reason);
  actionBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已终止");
  detailVisible.value = false;
  await loadInstances();
}
async function toggleSuspend() {
  if (!detail.value || actionBusy.value) return;
  const suspend = !detail.value.suspended;
  try {
    await ElMessageBox.confirm(
      suspend
        ? "挂起后不能认领/办理，数据保留，随时可恢复。"
        : "恢复后即可继续办理。",
      suspend ? "挂起实例" : "恢复实例",
      {
        type: "warning",
        confirmButtonText: suspend ? "挂起" : "恢复",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const pid = detail.value.processInstanceId;
  actionBusy.value = pid;
  const outcome = suspend
    ? await bpmSuspendInstance(pid)
    : await bpmResumeInstance(pid);
  actionBusy.value = "";
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success(suspend ? "已挂起" : "已恢复");
  await loadDetail(pid);
  await loadInstances(true);
}
function onFilterChange() {
  page.pageNo = 1;
  selectedInstance.value = null;
  missingActIds.value = [];
  loadInstances();
}
function onVersionChange() {
  instances.value = [];
  total.value = 0;
  page.pageNo = 1;
  selectedInstance.value = null;
  missingActIds.value = [];
  currentActIds.value = [];
  xmlError.value = "";
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (!selectedVersionId.value) return;
  importXml(selectedVersionId.value);
  loadInstances();
  if (autoRefresh.value) startTimer();
}
function startTimer() {
  if (timer) clearInterval(timer);
  timer = window.setInterval(() => {
    if (selectedVersionId.value && !instanceLoading.value) {
      loadInstances(true);
    }
  }, 15000);
}
function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
watch(selectedVersionId, onVersionChange);
watch(autoRefresh, enabled => {
  if (enabled) startTimer();
  else stopTimer();
});
watch(selectedInstance, row => {
  currentActIds.value = currentIds(row);
});
function handlePageChange(next: number) {
  page.pageNo = next;
  loadInstances();
}
function refresh() {
  loadInstances();
}
onMounted(async () => {
  const preset = String(route.query.status ?? "").trim();
  if (preset === "finished" || preset === "all" || preset === "running") {
    filters.status = preset;
  }
  await loadDefinitions();
});
onBeforeUnmount(() => {
  defCtl?.abort();
  instCtl?.abort();
  xmlCtl?.abort();
  stopTimer();
  viewer?.destroy();
  viewer = null;
});
</script>

<template>
  <div class="l3-page l3-controls bpm-instances">
    <header class="bpm-instances__head">
      <div>
        <h2>{{ pageTitle }}</h2>
        <p>
          查看运行中的流程实例，并在流程图高亮当前节点（并行实例会同时高亮多个节点）。
          请先选定流程定义再查询。
        </p>
      </div>
      <div class="bpm-instances__actions">
        <el-button
          size="small"
          :loading="definitionsLoading"
          @click="loadDefinitions"
        >
          重载定义
        </el-button>
        <el-button size="small" :loading="instanceLoading" @click="refresh">
          刷新实例
        </el-button>
        <el-switch
          v-model="autoRefresh"
          active-text="每 15s 自动刷新"
          size="small"
        />
      </div>
    </header>

    <div v-if="definitionError" class="bpm-instances__alert" role="alert">
      <span>流程定义加载失败：{{ definitionError }}</span>
      <el-button size="small" @click="loadDefinitions">重试</el-button>
    </div>

    <div class="bpm-instances__toolbar">
      <span class="bpm-instances__label">流程定义</span>
      <el-select
        v-model="selectedVersionId"
        filterable
        clearable
        placeholder="选择一个流程定义"
        class="bpm-instances__select"
      >
        <el-option
          v-for="row in definitions"
          :key="row.versionId"
          :label="definitionLabel(row)"
          :value="row.versionId"
        />
      </el-select>
      <span v-if="selectedDefinition" class="bpm-instances__meta">
        运行中实例 {{ total }} 个
      </span>
    </div>

    <div class="bpm-instances__filters">
      <el-select v-model="filters.status" class="bpm-instances__status">
        <el-option label="运行中" value="running" />
        <el-option label="已结束" value="finished" />
        <el-option label="全部" value="all" />
      </el-select>
      <el-input
        v-model="filters.startUserId"
        placeholder="发起人"
        clearable
        class="bpm-instances__starter"
        @keyup.enter="onFilterChange"
      />
      <el-date-picker
        v-model="filters.startFrom"
        type="date"
        placeholder="起始日"
        value-format="YYYY-MM-DD"
        class="bpm-instances__date"
      />
      <el-date-picker
        v-model="filters.startTo"
        type="date"
        placeholder="截止日"
        value-format="YYYY-MM-DD"
        class="bpm-instances__date"
      />
      <el-button :loading="instanceLoading" @click="onFilterChange">
        查询
      </el-button>
    </div>

    <div class="bpm-instances__layout">
      <aside class="bpm-instances__list">
        <p v-if="!selectedVersionId" class="bpm-instances__hint">
          先在上方选择一个流程定义。
        </p>
        <template v-else>
          <L3State
            :view="instanceView"
            min-height="260px"
            @retry="loadInstances()"
          >
            <el-table
              class="l3-table"
              :data="instances"
              size="small"
              highlight-current-row
              :current-row-key="selectedInstance?.processInstanceId"
              row-key="processInstanceId"
              @row-click="selectInstance"
            >
              <el-table-column label="实例">
                <template #default="{ row }">
                  <div class="bpm-instances__name">
                    {{ row.processInstanceId }}
                  </div>
                  <div class="bpm-instances__sub">
                    {{ row.processName || row.procDefId || "—" }}
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="当前节点" width="120">
                <template #default="{ row }">
                  {{ currentIds(row).map(actLabel).join(" / ") || "—" }}
                </template>
              </el-table-column>
              <el-table-column label="待办" width="110">
                <template #default="{ row }">
                  {{ taskSummary(row) }}
                </template>
              </el-table-column>
              <el-table-column label="开始时间" width="140">
                <template #default="{ row }">
                  {{ row.startTime || "—" }}
                </template>
              </el-table-column>
              <el-table-column label="发起人" width="100">
                <template #default="{ row }">
                  {{ row.startUserId || "—" }}
                </template>
              </el-table-column>
              <el-table-column label="操作" width="116">
                <template #default="{ row }">
                  <el-button size="small" text @click.stop="openDetail(row)">
                    详情
                  </el-button>
                  <el-button
                    v-if="!row.endTime"
                    size="small"
                    text
                    type="danger"
                    :loading="actionBusy === row.processInstanceId"
                    @click.stop="terminateInstance(row.processInstanceId)"
                  >
                    终止
                  </el-button>
                </template>
              </el-table-column>
            </el-table>
          </L3State>

          <PagerBar
            :page-no="page.pageNo"
            :page-size="page.pageSize"
            :total="total"
            layout="prev, pager, next, total"
            @current-change="handlePageChange"
          />
        </template>
      </aside>

      <main class="bpm-instances__viewer">
        <div v-if="selectedInstance" class="bpm-instances__legend">
          <div class="bpm-instances__legend-row">
            <span class="bpm-instances__label">当前节点</span>
            <StatusTag
              v-for="id in currentActIds"
              :key="id"
              :domain="FLOW_LABEL_DOMAIN"
              value="当前节点"
              :label="actLabel(id)"
            />
            <span v-if="currentActIds.length === 0" class="bpm-instances__hint">
              无运行中节点（实例可能正在结束）
            </span>
          </div>
          <div class="bpm-instances__legend-row">
            <span class="bpm-instances__label">待办</span>
            <template v-if="selectedTasks.length > 0">
              <StatusTag
                v-for="task in selectedTasks"
                :key="task.taskId || task.taskName"
                :domain="FLOW_LABEL_DOMAIN"
                value="待办任务"
                :label="
                  (task.taskName || task.taskId) +
                  (task.assignee ? ' · ' + task.assignee : '')
                "
              />
            </template>
            <span v-else class="bpm-instances__hint">无</span>
          </div>
          <p v-if="missingActIds.length > 0" class="bpm-instances__warn">
            图里找不到这些当前节点：{{ missingActIds.join("、") }}
            （可能是定义已变更，或节点位于并行父执行上）。
          </p>
        </div>
        <p v-else class="bpm-instances__hint bpm-instances__legend">
          选中一个实例后在图上一键定位当前节点。
        </p>

        <div class="bpm-instances__stage">
          <div ref="viewerEl" class="bpm-instances__canvas" />
          <div v-if="!selectedVersionId" class="bpm-instances__mask">
            选择流程定义后加载流程图
          </div>
          <div v-else-if="xmlError" class="bpm-instances__mask is-error">
            <span>{{ xmlError }}</span>
            <el-button size="small" @click="importXml(selectedVersionId)">
              重试
            </el-button>
          </div>
          <div v-else-if="xmlLoading" class="bpm-instances__mask">
            正在加载流程图…
          </div>
          <div
            v-else-if="!selectedInstance"
            class="bpm-instances__mask is-soft"
          >
            从左侧选择实例以高亮当前节点
          </div>
        </div>
      </main>
    </div>

    <el-drawer v-model="detailVisible" title="实例详情" size="560px">
      <div v-if="detailLoading" class="bpm-instances__detail-loading">
        正在加载实例…
      </div>
      <template v-else-if="detail">
        <div class="bpm-instances__detail-head">
          <strong>{{ detail.processName || detail.processInstanceId }}</strong>
          <div class="bpm-instances__detail-tags">
            <StatusTag
              v-if="detail.ended"
              :domain="FLOW_LABEL_DOMAIN"
              value="已结束"
            />
            <StatusTag
              v-else-if="detail.suspended"
              :domain="FLOW_LABEL_DOMAIN"
              value="已挂起"
            />
            <StatusTag v-else :domain="FLOW_LABEL_DOMAIN" value="运行中" />
          </div>
        </div>

        <el-descriptions :column="2" size="small" border>
          <el-descriptions-item label="实例 ID">
            {{ detail.processInstanceId }}
          </el-descriptions-item>
          <el-descriptions-item label="业务键">
            {{ detail.businessKey || "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="发起人">
            {{ detail.startUserId || "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="开始时间">
            {{ detail.startTime || "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="结束时间">
            {{ detail.endTime || "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="终止原因">
            {{ detail.deleteReason || "—" }}
          </el-descriptions-item>
        </el-descriptions>

        <div v-if="!detail.ended" class="bpm-instances__detail-actions">
          <el-button
            size="small"
            :loading="actionBusy === detail.processInstanceId"
            @click="toggleSuspend"
          >
            {{ detail.suspended ? "恢复实例" : "挂起实例" }}
          </el-button>
          <el-button
            size="small"
            type="danger"
            plain
            :loading="actionBusy === detail.processInstanceId"
            @click="terminateInstance(detail.processInstanceId)"
          >
            终止实例
          </el-button>
        </div>

        <h4>活动轨迹</h4>
        <el-timeline>
          <el-timeline-item
            v-for="(act, index) in detail.activities"
            :key="`${act.actId}-${index}`"
            :timestamp="act.startTime || ''"
            :type="act.endTime ? 'primary' : 'success'"
          >
            {{ act.actName || act.actId }}
            <span class="bpm-instances__detail-sub">
              {{ act.actType }} · {{ act.endTime ? "已完成" : "进行中" }}
            </span>
          </el-timeline-item>
        </el-timeline>

        <h4>任务历史</h4>
        <el-table class="l3-table" :data="detail.tasks" size="small" border>
          <el-table-column label="任务" min-width="140">
            <template #default="{ row }">
              {{ row.taskName || row.taskDefKey }}
            </template>
          </el-table-column>
          <el-table-column label="办理人" width="110">
            <template #default="{ row }">
              {{ row.assignee || "未指派" }}
            </template>
          </el-table-column>
          <el-table-column label="开始" width="140">
            <template #default="{ row }">
              {{ row.startTime || "—" }}
            </template>
          </el-table-column>
          <el-table-column label="结束" width="140">
            <template #default="{ row }">
              {{ row.endTime || "—" }}
            </template>
          </el-table-column>
        </el-table>

        <h4>流程变量</h4>
        <p v-if="!detail.variables.length" class="bpm-instances__hint">
          运行中实例才保留变量；已结束实例的历史变量暂未落库。
        </p>
        <el-table
          v-else
          class="l3-table"
          :data="detail.variables"
          size="small"
          border
        >
          <el-table-column label="变量" prop="name" width="160" />
          <el-table-column label="值" prop="value" />
        </el-table>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
.bpm-instances {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 640px;

  &__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  &__status {
    width: 104px;
  }

  &__starter {
    width: 140px;
  }

  &__date {
    width: 150px;
  }

  &__detail-loading {
    padding: 24px 0;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  &__detail-head {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  &__detail-actions {
    display: flex;
    gap: 8px;
    margin: 14px 0 4px;
  }

  &__detail-sub {
    margin-left: 8px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  h4 {
    margin: 18px 0 8px;
    font-size: 13px;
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
      max-width: 900px;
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

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  &__alert {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    color: var(--el-color-danger);
    background: var(--el-color-danger-light-9);
    border-radius: 4px;
    font-size: 13px;
  }

  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  &__select {
    width: 360px;
    max-width: 100%;
  }

  &__meta {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &__label {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &__layout {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 12px;
    min-height: 0;
    flex: 1;
  }

  &__list,
  &__viewer {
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

  &__viewer {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__legend {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    font-size: 12px;
  }

  &__legend-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }

  &__warn {
    margin: 0;
    color: var(--el-color-warning-dark-2);
    font-size: 12px;
    line-height: 1.5;
  }

  &__hint {
    margin: 0;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  &__name {
    font-family: monospace;
    font-size: 12px;
    line-height: 1.4;
    word-break: break-all;
  }

  &__sub {
    color: var(--el-text-color-secondary);
    font-size: 11px;
    line-height: 1.4;
  }

  &__stage {
    position: relative;
    flex: 1;
    min-height: 420px;
    background:
      linear-gradient(90deg, var(--l3-canvas-grid) 1px, transparent 1px),
      linear-gradient(var(--l3-canvas-grid) 1px, transparent 1px);
    background-size: 20px 20px;
  }

  &__canvas {
    position: absolute;
    inset: 0;
  }

  &__mask {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: center;
    justify-content: center;
    padding: 16px;
    color: var(--el-text-color-secondary);
    text-align: center;
    background: var(--el-bg-color);
    opacity: 0.92;

    &.is-error {
      color: var(--el-color-danger);
    }

    &.is-soft {
      background: transparent;
      opacity: 1;
      pointer-events: none;
    }
  }

  :deep(.bpm-instance-current) {
    .djs-visual > :nth-child(1) {
      stroke: var(--el-color-success) !important;
      stroke-width: 2.5px !important;
      fill: var(--el-color-success-light-8) !important;
    }

    .djs-visual > :nth-child(2) {
      stroke: var(--el-color-success) !important;
    }
  }
}

@media (max-width: 1100px) {
  .bpm-instances__layout {
    grid-template-columns: 1fr;
  }

  .bpm-instances__stage {
    min-height: 360px;
  }
}
</style>
