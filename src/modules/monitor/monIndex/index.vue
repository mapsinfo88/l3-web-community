<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch
} from "vue";
import { useRoute } from "vue-router";
import { ElMessage, ElTree } from "element-plus";
import dayjs from "dayjs";
import { useDocumentVisibility, useIntervalFn, useStorage } from "@vueuse/core";
import L3State from "@/components/L3State";
import type { Component } from "vue";
import {
  selectAreaChildren,
  selectAreaDevices,
  selectDevicesByLevel,
  selectDevicesByParent,
  selectSubDevices,
  type RawDevice
} from "@/api/monitor";
import { isFailure } from "@/api/adapters/envelope";
import {
  DEFAULT_REFRESH_MS,
  REFRESH_STEPS,
  shouldAutoRefresh,
  toRefreshMs
} from "../config/refresh";
import { CODE_SUFFIX_KINDS, treeIconOf } from "../config/treeIcons";
import { plantLayout } from "../config/processLayouts";
import { toAreaDeviceView, toBigUserNodeView, toDeviceView } from "../types";
import {
  buildMonitorTree,
  isPanelKind,
  PANEL_NODES,
  toBigUserTreeNodes,
  type MonitorTreeNode
} from "../tree";
import {
  findDeviceNode,
  parseMonitorFocusQuery,
  type DeviceNodeMatch
} from "../focus";
import PlantOverviewPanel from "../panels/PlantOverviewPanel.vue";
import PumpRoomPanel from "../panels/PumpRoomPanel.vue";
import ChlorinePanel from "../panels/ChlorinePanel.vue";
import PressureStationPanel from "../panels/PressureStationPanel.vue";
import WaterCellPanel from "../panels/WaterCellPanel.vue";
import PressPointPanel from "../panels/PressPointPanel.vue";
import BigUserPanel from "../panels/BigUserPanel.vue";
import HistoryPanel from "../panels/HistoryPanel.vue";
import type { DiagramHistory } from "../panels/diagramTypes";
import TopNav from "@/modules/gis/console/TopNav.vue";
import AccountMenu from "@/components/AccountMenu.vue";
import "../panels.scss";
import "../monitorBar.scss";
defineOptions({ name: "MonitorIndex" });
type PanelKind =
  | "panorama"
  | "pumpRoom"
  | "chlorine"
  | "pressureStation"
  | "well"
  | "pressPoint"
  | "bigUser";
interface Selection {
  kind: PanelKind;
  code: string;
  name: string;
  deviceType: string;
  plantName: string;
  extendAttr?: string;
}
const panelComponents: Record<PanelKind, Component> = {
  panorama: PlantOverviewPanel,
  pumpRoom: PumpRoomPanel,
  chlorine: ChlorinePanel,
  pressureStation: PressureStationPanel,
  well: WaterCellPanel,
  pressPoint: PressPointPanel,
  bigUser: BigUserPanel
};
const route = useRoute();
const treeRef = ref<InstanceType<typeof ElTree> | null>(null);
const treeData = ref<MonitorTreeNode[]>([]);
const treeLoading = ref(true);
const treeError = ref("");
const treeWarnings = ref<string[]>([]);
const treeUngrouped = ref<MonitorTreeNode[]>([]);
const treeKey = ref(0);
const plantCount = ref(0);
const keyword = ref("");
const selection = ref<Selection | null>(null);
const tab = ref<"live" | "history">("live");
const historyPick = ref<DiagramHistory | null>(null);
const refreshToken = ref(0);
const autoRefresh = ref(true);
const refreshMs = useStorage("l3:monitor:refresh-ms", DEFAULT_REFRESH_MS);
const refreshedAt = ref("");
const treeDrawerOpen = ref(false);
const areaCache = new Map<string, MonitorTreeNode[]>();
const nodeByCode = new Map<string, MonitorTreeNode>();
let treeController: AbortController | null = null;
let treePromise: Promise<void> | null = null;
const pageActive = ref(true);
const visibility = useDocumentVisibility();
const activePanel = computed(() =>
  selection.value ? panelComponents[selection.value.kind] : null
);
function findPlant(code: string) {
  return (
    treeData.value.find(node => node.kind === "plant" && node.code === code) ??
    null
  );
}
function plantOf(node: MonitorTreeNode): MonitorTreeNode | null {
  if (node.kind === "plant") return node;
  let cursor = treeRef.value?.getNode(node.id) ?? null;
  while (cursor && cursor.level > 0) {
    const data = cursor.data as MonitorTreeNode | undefined;
    if (data?.kind === "plant") return data;
    cursor = cursor.parent;
  }
  let current = nodeByCode.get(node.parentCode) ?? null;
  for (let hop = 0; current && hop < 16; hop++) {
    if (current.kind === "plant") return current;
    current = nodeByCode.get(current.parentCode) ?? null;
  }
  return null;
}
function indexTree(nodes: MonitorTreeNode[]) {
  const queue = [...nodes];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const node = queue[cursor];
    if (node.code && !nodeByCode.has(node.code))
      nodeByCode.set(node.code, node);
    if (node.children?.length) queue.push(...node.children);
  }
}
function selectionFor(node: MonitorTreeNode): Selection | null {
  if (node.kind === "plant" || isPanelKind(node.kind)) {
    const plant = findPlant(node.code);
    return {
      kind: node.kind === "plant" ? "panorama" : node.kind,
      code: node.code,
      name: node.kind === "plant" ? PANEL_NODES[0].name : node.name,
      deviceType: plant?.deviceType || "水厂",
      plantName: plant?.name ?? ""
    };
  }
  if (
    node.kind === "well" ||
    node.kind === "pressPoint" ||
    node.kind === "bigUser"
  ) {
    return {
      kind: node.kind,
      code: node.code,
      name: node.name,
      deviceType: node.deviceType,
      plantName: plantOf(node)?.name ?? "",
      extendAttr: node.extendAttr
    };
  }
  return null;
}
function firstSelectable(nodes: MonitorTreeNode[]): MonitorTreeNode | null {
  for (const node of nodes) {
    if (
      node.kind === "plant" ||
      node.kind === "well" ||
      node.kind === "pressPoint" ||
      node.kind === "bigUser"
    )
      return node;
    if (node.children?.length) {
      const found = firstSelectable(node.children);
      if (found) return found;
    }
  }
  return null;
}
async function loadTree() {
  treeController?.abort();
  const ctl = new AbortController();
  treeController = ctl;
  treeLoading.value = true;
  treeError.value = "";
  treeWarnings.value = [];
  treeUngrouped.value = [];
  const [plantsOutcome, devicesOutcome, areasOutcome] = await Promise.all([
    selectDevicesByLevel(1, ctl.signal),
    selectSubDevices(ctl.signal),
    selectAreaChildren(ctl.signal)
  ]);
  if (ctl.signal.aborted) return;
  if (isFailure(plantsOutcome)) {
    treeData.value = [];
    plantCount.value = 0;
    treeError.value = plantsOutcome.message || "水厂列表加载失败";
    treeLoading.value = false;
    return;
  }
  const warnings: string[] = [];
  const plants = (plantsOutcome.data ?? [])
    .map(toDeviceView)
    .filter(plant => plant.code);
  let devices: ReturnType<typeof toDeviceView>[] = [];
  if (isFailure(devicesOutcome) || !Array.isArray(devicesOutcome.data)) {
    warnings.push("水源井/监测点");
  } else {
    devices = devicesOutcome.data
      .map(toDeviceView)
      .filter(
        device =>
          device.code &&
          (device.deviceType === "水源井" || device.deviceType === "监测点")
      );
  }
  let areas: ReturnType<typeof toAreaDeviceView>[] = [];
  if (isFailure(areasOutcome) || !Array.isArray(areasOutcome.data)) {
    warnings.push("大用户区域");
  } else {
    areas = areasOutcome.data.map(toAreaDeviceView).filter(area => area.code);
  }
  const checks = await Promise.all(
    plants.map(plant => selectDevicesByParent("加压站", plant.code, ctl.signal))
  );
  if (ctl.signal.aborted) return;
  const pressurePlantCodes = plants
    .filter((_, index) => {
      const result = checks[index];
      return (
        !isFailure(result) &&
        Array.isArray(result.data) &&
        result.data.some((item: RawDevice) => item.deviceType === "加压站")
      );
    })
    .filter(plant => Boolean(plantLayout(plant.code)?.station))
    .map(plant => plant.code);
  plantCount.value = plants.length;
  treeWarnings.value = warnings;
  const tree = buildMonitorTree({ plants, devices, areas, pressurePlantCodes });
  treeUngrouped.value = tree.ungrouped;
  treeData.value = tree.nodes;
  nodeByCode.clear();
  indexTree(tree.nodes);
  treeLoading.value = false;
  if (!selection.value) {
    const target = firstSelectable(treeData.value);
    if (target) selection.value = selectionFor(target);
  }
}
function loadTreeNode(
  node: {
    level: number;
    data: unknown;
  },
  resolve: (data: MonitorTreeNode[]) => void
) {
  if (node.level === 0) {
    treePromise ??= loadTree();
    void treePromise.then(async () => {
      resolve(treeData.value);
      await nextTick();
      expandDefaultPlant();
      await consumeFocusQuery();
    });
    return;
  }
  const data = node.data as MonitorTreeNode | undefined;
  if (!data) {
    resolve([]);
    return;
  }
  if (data.kind === "area") {
    void loadAreaChildren(data).then(resolve);
    return;
  }
  resolve(data.children ?? []);
}
function expandDefaultPlant() {
  const plant = treeData.value.find(node => node.kind === "plant");
  if (!plant) return;
  treeRef.value?.getNode(plant.id)?.expand();
}
async function loadAreaChildren(area: MonitorTreeNode) {
  const cached = areaCache.get(area.code);
  if (cached) return cached;
  const outcome = await selectAreaDevices(area.code, treeController?.signal);
  const children =
    isFailure(outcome) || !Array.isArray(outcome.data)
      ? []
      : toBigUserTreeNodes(outcome.data.map(toBigUserNodeView));
  if (isFailure(outcome) && outcome.kind !== "canceled") {
    ElMessage.warning(`区域「${area.name}」下的大用户加载失败`);
  }
  areaCache.set(area.code, children);
  return children;
}
function onNodeClick(data: MonitorTreeNode) {
  const isBranch =
    data.kind === "plant" ||
    data.kind === "category" ||
    data.kind === "ungrouped" ||
    data.kind === "bigUserGroup" ||
    data.kind === "area";
  if (isBranch) {
    treeRef.value?.getNode(data.id)?.expand();
    applyNode(data);
    return;
  }
  if (applyNode(data)) treeDrawerOpen.value = false;
}
function applyNode(data: MonitorTreeNode): boolean {
  const next = selectionFor(data);
  if (!next) return false;
  selection.value = next;
  tab.value = "live";
  historyPick.value = null;
  return true;
}
async function consumeFocusQuery(): Promise<void> {
  const target = parseMonitorFocusQuery(route.query);
  if (target.kind === "none") return;
  if (treeLoading.value) return;
  if (target.kind === "unsupportedBy") {
    clearFocusQuery();
    ElMessage.warning(
      `监测页只按设备编号定位，不认识 by=${target.by}（那是主图的口径）`
    );
    return;
  }
  if (treeError.value) {
    treeDrawerOpen.value = true;
    ElMessage.warning(
      `监测树没加载成功，暂时定位不了「${target.code}」；修好后点顶栏「监测对象」抽屉里的「重试」会接着定位`
    );
    return;
  }
  clearFocusQuery();
  const match = findDeviceNode(treeData.value, target.code);
  if (!match) {
    ElMessage.warning(
      `监测树里没有编号「${target.code}」的水源井或监测点，可能是刚增删的设备或台账父子不同步，请点顶栏「监测对象」手选`
    );
    return;
  }
  treeDrawerOpen.value = true;
  await revealNode(match);
  applyNode(match.node);
}
async function revealNode(match: DeviceNodeMatch): Promise<void> {
  await nextTick();
  for (const ancestorId of match.ancestorIds) {
    treeRef.value?.getNode(ancestorId)?.expand();
    await nextTick();
  }
  await nextTick();
  treeRef.value?.setCurrentKey(match.node.id);
  await nextTick();
  document
    .querySelector(".monitor-tree .el-tree-node.is-current")
    ?.scrollIntoView({ block: "center" });
}
function clearFocusQuery(): void {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(route.query)) {
    if (key === "focus" || key === "by") continue;
    for (const item of [value].flat())
      if (item !== null) params.append(key, item);
  }
  const query = params.toString();
  history.replaceState(
    history.state,
    "",
    `#${route.path}${query ? `?${query}` : ""}`
  );
}
function openHistory(pick: DiagramHistory) {
  historyPick.value = pick;
  tab.value = "history";
}
function filterNode(value: string, data: MonitorTreeNode) {
  const text = value.trim().toLowerCase();
  if (!text) return true;
  return `${data.name} ${data.code} ${data.deviceType}`
    .toLowerCase()
    .includes(text);
}
watch(keyword, value => {
  treeRef.value?.filter(value);
});
watch(
  () => route.query.focus,
  () => void consumeFocusQuery()
);
watch(
  () => route.path,
  path => {
    pageActive.value = path === "/monitor/index";
  },
  { immediate: true }
);
function reloadTree() {
  treeController?.abort();
  treePromise = null;
  treeLoading.value = true;
  areaCache.clear();
  treeError.value = "";
  treeKey.value += 1;
}
function bumpRefresh() {
  refreshToken.value += 1;
  refreshedAt.value = dayjs().format("HH:mm:ss");
}
if (toRefreshMs(refreshMs.value) !== refreshMs.value) {
  refreshMs.value = DEFAULT_REFRESH_MS;
}
const { pause, resume } = useIntervalFn(bumpRefresh, refreshMs, {
  immediate: false
});
watch(
  () =>
    shouldAutoRefresh({
      enabled: autoRefresh.value,
      tab: tab.value,
      pageActive: pageActive.value,
      documentVisible: visibility.value === "visible"
    }),
  (running, wasRunning) => {
    if (!running) return pause();
    resume();
    if (wasRunning === false) bumpRefresh();
  },
  { immediate: true }
);
onActivated(() => {
  pageActive.value = true;
});
onDeactivated(() => {
  pageActive.value = false;
});
function onDrawerKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && treeDrawerOpen.value)
    treeDrawerOpen.value = false;
}
onMounted(() => {
  document.addEventListener("keydown", onDrawerKeydown);
});
onBeforeUnmount(() => {
  treeController?.abort();
  document.removeEventListener("keydown", onDrawerKeydown);
});
</script>

<template>
  <div class="monitor-page mon-screen">
    <header class="mon-bar">
      <TopNav current="/monitor" brand="在线监测" brand-note="图形监测" />
      <button
        type="button"
        class="tb-btn"
        :class="{ 'is-active': treeDrawerOpen }"
        :aria-expanded="treeDrawerOpen"
        title="展开/收起监测对象树"
        @click="treeDrawerOpen = !treeDrawerOpen"
      >
        ▤ 监测对象
      </button>
      <span v-if="selection" class="mon-bar__chip">
        <b>{{ selection.name }}</b>
        <span>
          <template v-if="selection.plantName"
            >{{ selection.plantName }} /
          </template>
          {{ selection.deviceType }} · {{ selection.code }}
        </span>
      </span>
      <span class="mon-bar__spacer" />
      <span v-if="refreshedAt" class="mon-bar__time monitor-head__time"
        >刷新于 {{ refreshedAt }}</span
      >
      <span class="tb-sep" aria-hidden="true" />
      <AccountMenu />
    </header>

    <div class="mon-toolbar">
      <div class="mon-toolbar__tabs">
        <button
          type="button"
          class="tb-btn"
          :class="{ 'is-active': tab === 'live' }"
          :aria-pressed="tab === 'live'"
          @click="tab = 'live'"
        >
          系统监测
        </button>
        <button
          type="button"
          class="tb-btn"
          :class="{ 'is-active': tab === 'history' }"
          :aria-pressed="tab === 'history'"
          @click="tab = 'history'"
        >
          历史记录
        </button>
      </div>
      <div class="monitor-head monitor-head--toolbar">
        <el-switch
          v-model="autoRefresh"
          size="small"
          active-text="自动刷新"
          aria-label="自动刷新"
        />
        <el-select
          v-model="refreshMs"
          size="small"
          class="monitor-head__interval"
          aria-label="自动刷新间隔"
          :disabled="!autoRefresh"
        >
          <el-option
            v-for="step in REFRESH_STEPS"
            :key="step.ms"
            :label="step.label"
            :value="step.ms"
          />
        </el-select>
        <el-button @click="bumpRefresh">刷新</el-button>
      </div>
      <span class="mon-toolbar__spacer" />
      <span class="mon-toolbar__status">
        {{ plantCount }} 个水厂
        <template v-if="treeWarnings.length">
          · {{ treeWarnings.join("、") }}未加载</template
        >
      </span>

      <div class="mon-toolbar__object monitor-head__title">
        <h2 class="mon-panel-title">
          <template v-if="selection?.plantName"
            >{{ selection.plantName }} · </template
          >{{ selection?.name ?? "在线监测" }}
        </h2>
        <p v-if="selection" class="mon-panel-meta">
          {{ selection.deviceType }} · {{ selection.code }}
        </p>
      </div>
    </div>

    <main class="mon-stage">
      <div
        v-if="treeDrawerOpen"
        class="mon-drawer-mask"
        aria-hidden="true"
        @click="treeDrawerOpen = false"
      />
      <div v-show="treeDrawerOpen" class="mon-tree-drawer">
        <aside class="monitor-tree">
          <div class="monitor-tree__head">
            <span>监测对象</span>
            <span class="monitor-tree__count">{{ plantCount }} 个水厂</span>
          </div>
          <el-input
            v-model="keyword"
            size="small"
            clearable
            placeholder="搜索设备名称或编号"
            aria-label="搜索监测设备"
          />
          <el-alert
            v-if="treeWarnings.length"
            :title="`${treeWarnings.join('、')}未加载，设备树可能不完整`"
            type="warning"
            :closable="false"
          />
          <el-alert
            v-if="treeUngrouped.length"
            :title="`${treeUngrouped.length} 行设备挂不到水厂下，已收进「未分组」`"
            type="warning"
            :closable="false"
          />
          <div v-if="treeError" class="monitor-tree__error">
            <p>{{ treeError }}</p>
            <el-button size="small" type="primary" plain @click="reloadTree">
              重试
            </el-button>
          </div>
          <el-tree
            v-else
            :key="treeKey"
            ref="treeRef"
            v-loading="treeLoading"
            class="monitor-tree__body"
            lazy
            :load="loadTreeNode"
            :props="{ label: 'name', isLeaf: 'isLeaf', children: 'children' }"
            node-key="id"
            highlight-current
            :expand-on-click-node="false"
            :filter-node-method="filterNode"
            @node-click="onNodeClick"
          >
            <template #default="{ data }">
              <span
                class="tree-node"
                :class="`tree-node--${treeIconOf(data.kind).tone}`"
              >
                <IconifyIconOffline
                  :icon="treeIconOf(data.kind).icon"
                  class="tree-node__icon"
                />
                <span class="tree-node__name">{{ data.name }}</span>
                <span
                  v-if="CODE_SUFFIX_KINDS.has(data.kind)"
                  class="tree-node__code"
                >
                  {{ data.code }}
                </span>
                <span
                  v-if="data.kind === 'bigUserGroup'"
                  class="tree-node__tag"
                >
                  区域
                </span>
                <span
                  v-else-if="data.kind === 'category'"
                  class="tree-node__tag"
                >
                  {{ data.children?.length ?? 0 }}
                </span>
              </span>
            </template>
          </el-tree>
          <el-button
            class="monitor-tree__reload"
            size="small"
            text
            @click="reloadTree"
          >
            刷新设备树
          </el-button>
        </aside>
      </div>

      <div class="mon-columns">
        <div class="mon-columns__main monitor-main">
          <template v-if="tab === 'live'">
            <component
              :is="activePanel"
              v-if="selection && activePanel"
              :key="`${selection.kind}:${selection.code}`"
              :code="selection.code"
              :refresh-token="refreshToken"
              v-bind="
                selection.kind === 'well'
                  ? { extendAttr: selection.extendAttr }
                  : {}
              "
              @history="openHistory"
            />
            <L3State
              v-else
              :view="{
                state: 'empty',
                message: '请点顶栏「监测对象」选择水厂或设备。',
                retryable: false
              }"
              min-height="240px"
            />
          </template>
          <template v-else>
            <HistoryPanel
              v-if="selection"
              :kind="selection.kind"
              :code="selection.code"
              :initial-field="historyPick?.field"
              :initial-target-code="historyPick?.targetCode"
            />
            <L3State
              v-else
              :view="{
                state: 'empty',
                message: '请点顶栏「监测对象」选择设备后查看历史记录。',
                retryable: false
              }"
              min-height="240px"
            />
          </template>
        </div>

        <div class="mon-columns__side" />
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
.monitor-tree {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 4px 6px;
  overflow: hidden;

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    font-size: 14px;
    font-weight: 600;
  }

  &__count {
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }

  &__body {
    flex: 1;
    min-height: 160px;
    overflow: auto;
    :deep(.el-tree-node__content) {
      height: 30px;
      border-radius: 6px;
    }

    :deep(.el-tree-node.is-current > .el-tree-node__content) {
      background: var(--el-color-primary-light-9);
    }
  }

  &__error {
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }

  &__reload {
    align-self: flex-start;
  }
}

.tree-node {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-width: 0;

  &__icon {
    flex: none;
    font-size: 15px;
    color: var(--tree-icon-color, var(--el-text-color-secondary));
  }

  &__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__code {
    flex: none;
    padding: 0 4px;
    font-family: var(--el-font-family-mono, monospace);
    font-size: 11px;
    color: var(--el-text-color-placeholder);
    background: var(--el-fill-color-light);
    border-radius: 4px;
  }

  &__tag {
    padding: 0 4px;
    font-size: 11px;
    color: var(--el-text-color-secondary);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
  }

  &--plant {
    --tree-icon-color: var(--el-color-primary);

    .tree-node__name {
      font-weight: 600;
    }
  }

  &--panel {
    --tree-icon-color: var(--el-color-success);
  }

  &--group {
    --tree-icon-color: var(--el-text-color-placeholder);
  }

  &--device {
    --tree-icon-color: var(--el-color-warning);
  }

  &--warn {
    --tree-icon-color: var(--el-color-danger);
  }
}

.monitor-head--toolbar .monitor-head__interval,
.monitor-head__interval {
  width: 92px;
}
</style>
