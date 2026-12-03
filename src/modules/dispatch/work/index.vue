<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch
} from "vue";
import { useRoute } from "vue-router";
import IconRefreshLeft from "~icons/ep/refresh-left";
import IconSearch from "~icons/ep/search";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  rowPrimaryKey,
  workDetail,
  workDomainKeys,
  workListPage,
  type WorkDomainKey,
  type WorkPage,
  type WorkRow
} from "@/api/workQuery";
import {
  ACTION_META,
  DISPATCH_TASK_DOMAIN,
  availableActions,
  canClose,
  closeBlockedReason,
  statusLabel,
  type WorkActionKey
} from "../workflow";
import {
  detailLabels,
  taskStatusOptions,
  taskStatusParam,
  workCellText,
  workDomainView
} from "../config";
import {
  dispatchWorkAction,
  isWorkActionOk,
  workActionMessage,
  type WorkFlowAction
} from "@/api/dispatchWork";
import { usePermissionStoreHook } from "@/store/modules/permission";
import FlowSteps from "../FlowSteps.vue";
import WorkEquipSheet from "../WorkEquipSheet.vue";
import ActionBar from "@/shared/workbench/ActionBar.vue";
import DetailDrawer from "@/shared/workbench/DetailDrawer.vue";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import RowDescriptions from "@/shared/workbench/RowDescriptions.vue";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
defineOptions({ name: "DispatchWorkbench" });
const route = useRoute();
const permissionStore = usePermissionStoreHook();
const initialDomain = workDomainKeys.includes(
  route.query.domain as WorkDomainKey
)
  ? (route.query.domain as WorkDomainKey)
  : "leak";
const activeKey = ref<WorkDomainKey>(initialDomain);
const view = computed(() => workDomainView(activeKey.value));
const visibleColumns = computed(() => {
  const columns = view.value.columns.filter(col => !col.hidden);
  const status = columns.find(col => col.kind === "status");
  if (!status) return columns;
  return [...columns.filter(col => col.kind !== "status"), status];
});
const rows = ref<WorkRow[]>([]);
const page = reactive<WorkPage>({
  dataList: [],
  pageNo: 1,
  pageSize: 20,
  total: 0,
  pages: 0
});
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const filters = reactive({
  status: [] as string[],
  range: null as [string, string] | null,
  keyword: ""
});
let listCtl: AbortController | null = null;
let listSeq = 0;
let detailCtl: AbortController | null = null;
const activeRow = ref<WorkRow | null>(null);
const selection = ref<WorkRow[]>([]);
const detailVisible = ref(false);
const detailView = ref<StateView>(loadingView());
const detailRow = ref<WorkRow | null>(null);
const detailTarget = reactive<{
  domain: WorkDomainKey;
  id: string;
}>({
  domain: "leak",
  id: ""
});
const acting = ref(false);
const detailTitle = ref("");
const detailTab = ref("basic");
function onRowClick(row: WorkRow) {
  activeRow.value = row;
}
function onSelectionChange(value: WorkRow[]) {
  selection.value = value;
}
const ACTION_KEYS: WorkActionKey[] = ["close", "detail"];
const currentState = computed(() => activeRow.value?.Task_State ?? "");
function currentQuery() {
  return {
    pageNo: page.pageNo,
    pageSize: page.pageSize,
    taskStatus: taskStatusParam(filters.status),
    startTime: filters.range?.[0] ?? "",
    endTime: filters.range?.[1] ?? "",
    keyword: filters.keyword.trim()
  };
}
async function loadList() {
  const seq = ++listSeq;
  const domain = activeKey.value;
  listCtl?.abort();
  listCtl = new AbortController();
  loading.value = true;
  listView.value = loadingView();
  const outcome = await workListPage(domain, currentQuery(), listCtl.signal);
  if (seq !== listSeq) return;
  loading.value = false;
  if (domain !== activeKey.value) return;
  if (isFailure(outcome)) {
    rows.value = [];
    page.total = 0;
    page.pages = 0;
    listView.value = toStateView(outcome);
    return;
  }
  const data = outcome.data;
  const list = Array.isArray(data?.dataList) ? data.dataList : [];
  rows.value = list;
  page.dataList = list;
  page.pageNo = Number(data?.pageNo) || page.pageNo;
  page.pageSize = Number(data?.pageSize) || page.pageSize;
  page.total = Number(data?.total) || 0;
  page.pages = Number(data?.pages) || 0;
  listView.value = toStateView(outcome, list.length === 0);
  activeRow.value = null;
  selection.value = [];
}
function search() {
  page.pageNo = 1;
  void loadList();
}
function resetFilters() {
  filters.status = [];
  filters.range = null;
  filters.keyword = "";
  search();
}
function onPageChange(value: number) {
  page.pageNo = value;
  void loadList();
}
function onSizeChange(value: number) {
  page.pageSize = value;
  page.pageNo = 1;
  void loadList();
}
watch(activeKey, () => {
  page.pageNo = 1;
  void loadList();
});
async function loadDetail(domain: WorkDomainKey, id: string) {
  detailView.value = loadingView();
  detailCtl?.abort();
  detailCtl = new AbortController();
  const outcome = await workDetail(domain, id, detailCtl.signal);
  if (isFailure(outcome)) {
    detailView.value = toStateView(outcome);
    return;
  }
  detailRow.value = outcome.data;
  detailView.value = toStateView(outcome, outcome.data === null);
}
function openDetail(row: WorkRow) {
  const id = rowPrimaryKey(activeKey.value, row);
  if (!id) {
    ElMessage.warning("该行缺少编号，无法查看详情");
    return;
  }
  activeRow.value = row;
  detailTarget.domain = activeKey.value;
  detailTarget.id = id;
  detailTitle.value = `${view.value.tab}｜${id}`;
  detailRow.value = null;
  detailTab.value = activeKey.value === "equip" ? "sheet" : "basic";
  detailVisible.value = true;
  void loadDetail(detailTarget.domain, detailTarget.id);
}
function retryDetail() {
  if (detailTarget.id) void loadDetail(detailTarget.domain, detailTarget.id);
}
function dispatchTopVisible(): boolean {
  const menus = (permissionStore.wholeMenus ?? []) as Array<{
    path?: string;
  }>;
  if (!menus.length) return true;
  return menus.some(node => node?.path === "/dispatch");
}
function actionDisabled(key: WorkActionKey): boolean {
  if (key !== "detail" && !dispatchTopVisible()) return true;
  if (!activeRow.value) return true;
  return !availableActions(currentState.value).includes(key);
}
function actionHint(key: WorkActionKey): string {
  if (key !== "detail" && !dispatchTopVisible()) {
    return "当前账号没有调度管理的操作权限";
  }
  if (!activeRow.value) return "请先选中一条任务单";
  if (key === "close" && !canClose(currentState.value)) {
    return closeBlockedReason(currentState.value);
  }
  return actionDisabled(key)
    ? `当前状态「${statusLabel(currentState.value)}」不可执行该操作`
    : ACTION_META[key].hint;
}
async function runAction(key: WorkActionKey) {
  if (actionDisabled(key)) {
    ElMessage.warning(actionHint(key));
    return;
  }
  if (key === "detail") {
    if (activeRow.value) openDetail(activeRow.value);
    return;
  }
  if (key === "close" && !canClose(currentState.value)) {
    ElMessage.warning(closeBlockedReason(currentState.value));
    return;
  }
  const row = activeRow.value;
  if (!row) return;
  const id = rowPrimaryKey(activeKey.value, row);
  if (!id) {
    ElMessage.warning("该行缺少编号，无法执行操作");
    return;
  }
  const meta = ACTION_META[key];
  try {
    await ElMessageBox.confirm(
      `${meta.label}｜工单 ${id}\n${meta.hint}\n\n写操作不自动重试，结果未知请先查询业务状态。`,
      `${meta.label}确认`,
      {
        type: key === "close" ? "warning" : "info",
        confirmButtonText: "确认",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  acting.value = true;
  const outcome = await dispatchWorkAction(
    activeKey.value,
    key as WorkFlowAction,
    {
      id
    }
  );
  acting.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || `${meta.label}请求未能完成`);
    return;
  }
  if (!isWorkActionOk(outcome.data)) {
    ElMessage.error(workActionMessage(outcome.data, `${meta.label}失败`));
    return;
  }
  ElMessage.success(workActionMessage(outcome.data, `${meta.label}成功`));
  if (detailVisible.value && detailTarget.id) {
    void loadDetail(detailTarget.domain, detailTarget.id);
  }
  void loadList();
}
onMounted(loadList);
onBeforeUnmount(() => {
  listSeq += 1;
  listCtl?.abort();
  detailCtl?.abort();
});
</script>

<template>
  <div class="wb-page">
    <WorkbenchHead
      title="任务工作台"
      :counts="`${view.tab} · 本页 ${rows.length} 条 / 共 ${page.total} 条 `"
    />

    <nav class="wb-pills" aria-label="按任务域切换">
      <button
        v-for="key in workDomainKeys"
        :key="key"
        class="wb-pill"
        :class="{ 'is-active': key === activeKey }"
        type="button"
        @click="activeKey = key"
      >
        <span class="wb-pill__label">{{ workDomainView(key).tab }}</span>
        <span v-if="key === activeKey" class="wb-pill__count">{{
          page.total
        }}</span>
      </button>
    </nav>

    <FilterBar>
      <label class="wb-filters__field">
        <span>任务状态</span>
        <el-select
          v-model="filters.status"
          clearable
          collapse-tags
          multiple
          placeholder="全部"
          style="width: 220px"
        >
          <el-option
            v-for="opt in taskStatusOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </label>
      <label class="wb-filters__field">
        <span>派单时间</span>
        <el-date-picker
          v-model="filters.range"
          end-placeholder="结束"
          range-separator="至"
          start-placeholder="开始"
          type="daterange"
          value-format="YYYY-MM-DD"
        />
      </label>
      <label class="wb-filters__field wb-filters__field--grow">
        <span>单号 / 地址</span>
        <el-input
          v-model="filters.keyword"
          clearable
          :placeholder="`模糊匹配（${view.keywordColumns}）`"
          @keyup.enter="search"
        />
      </label>
      <template #ops>
        <el-button
          :icon="IconSearch"
          :loading="loading"
          type="primary"
          @click="search"
        >
          查询
        </el-button>
        <el-button :icon="IconRefreshLeft" @click="resetFilters"
          >重置</el-button
        >
      </template>
    </FilterBar>

    <FlowSteps :state="currentState" />

    <ActionBar>
      <el-button
        v-for="key in ACTION_KEYS"
        :key="key"
        :disabled="actionDisabled(key) || acting"
        :title="actionHint(key)"
        :type="key === 'close' ? 'primary' : undefined"
        @click="runAction(key)"
      >
        {{ ACTION_META[key].label }}
      </el-button>
      <span v-if="!activeRow" class="wb-muted">请先选中一条任务单</span>
      <span v-else class="wb-muted">
        当前：{{ statusLabel(currentState) }} · {{ actionHint("close") }}
      </span>
    </ActionBar>

    <ActionBar v-if="selection.length">
      <el-tag size="small" type="primary"
        >已选 {{ selection.length }} 条</el-tag
      >
      <span class="wb-muted">
        批量写操作未开放（流程动作按单条归属判定），请逐条处理；状态流转入口统一在上方动作条。
      </span>
    </ActionBar>

    <L3State
      :view="listView"
      min-height="220px"
      show-slot-on-empty
      @retry="loadList"
    >
      <el-table
        :data="rows"
        border
        class="wb-table"
        size="small"
        :row-key="view.columns[0].key"
        highlight-current-row
        @row-click="onRowClick"
        @selection-change="onSelectionChange"
      >
        <el-table-column type="selection" width="46" />
        <el-table-column
          v-for="col in visibleColumns"
          :key="col.key"
          :align="col.kind === 'status' ? 'center' : 'left'"
          :label="col.label"
          :prop="col.key"
          :min-width="col.width ?? 140"
          :width="col.width"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <StatusTag
              v-if="col.kind === 'status'"
              :domain="DISPATCH_TASK_DOMAIN"
              :value="row[col.key]"
            />
            <code v-else-if="col.kind === 'code'">{{
              workCellText(row[col.key])
            }}</code>
            <span v-else>{{ workCellText(row[col.key], col.unit) }}</span>
          </template>
        </el-table-column>
        <el-table-column align="right" label="操作" width="90">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="openDetail(row)"
              >查看</el-button
            >
          </template>
        </el-table-column>
      </el-table>
      <PagerBar
        layout="total, sizes, prev, pager, next"
        :page-no="page.pageNo"
        :page-size="page.pageSize"
        :total="page.total"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </L3State>

    <DetailDrawer
      v-model="detailVisible"
      :title="detailTitle"
      :view="detailView"
      @retry="retryDetail"
    >
      <template #extra>
        <FlowSteps :state="currentState" />
        <ActionBar>
          <el-button
            v-for="key in ACTION_KEYS"
            :key="key"
            :disabled="actionDisabled(key) || acting"
            :title="actionHint(key)"
            :type="key === 'close' ? 'primary' : undefined"
            @click="runAction(key)"
          >
            {{ ACTION_META[key].label }}
          </el-button>
        </ActionBar>
      </template>

      <WorkEquipSheet
        v-if="detailTarget.domain === 'equip'"
        v-show="detailRow"
        :row="detailRow ?? {}"
      />
      <el-tabs v-else v-model="detailTab">
        <el-tab-pane label="基本信息" name="basic">
          <RowDescriptions
            v-if="detailRow"
            :labels="detailLabels"
            :row="detailRow"
            :status-domain="DISPATCH_TASK_DOMAIN"
            status-key="Task_State"
          />
        </el-tab-pane>

        <el-tab-pane label="流程轨迹" name="timeline">
          <el-empty description="暂无轨迹" />
        </el-tab-pane>
        <el-tab-pane label="附件" name="attachment">
          <el-empty description="附件能力在事件工作台接入" />
        </el-tab-pane>
        <el-tab-pane label="子单" name="children">
          <el-empty description="暂无子单" />
        </el-tab-pane>
        <el-tab-pane label="状态进度" name="progress">
          <FlowSteps :state="currentState" />
        </el-tab-pane>
      </el-tabs>
    </DetailDrawer>
  </div>
</template>
