<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { routingJudgmentBatch } from "@/api/flow";
import type { ActionInputs } from "@/modules/flow/actions";
import {
  routingActionForm,
  routingFlowAction,
  routingPlanDetail,
  routingPlanTimeline,
  routingPlans
} from "@/modules/routing/plan/api";
import {
  APPROVE_DECISIONS,
  APPROVE_META,
  ROUTING_PLAN_DOMAIN,
  statusLabel,
  taskProgress
} from "@/modules/routing/plan/status";
import { ROUTING_LABEL_DOMAIN } from "../status";
import {
  normalizeDetail,
  routingTypeLabel,
  type RoutingPlanDetail,
  type RoutingPlanListItem,
  type RoutingPlanTimeline
} from "@/modules/routing/plan/types";
import IconCheck from "~icons/ri/check-line";
import IconClose from "~icons/ri/close-line";
import IconRefresh from "~icons/ri/refresh-line";
defineOptions({ name: "RoutingApproveWorkbench" });
const rows = ref<RoutingPlanListItem[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const checkedIds = ref<string[]>([]);
const selected = ref<RoutingPlanListItem | null>(null);
const detailView = ref<StateView>(loadingView());
const timelineView = ref<StateView>(loadingView());
const detail = ref<RoutingPlanDetail>(normalizeDetail(null, ""));
const timeline = ref<RoutingPlanTimeline>({
  routingPlanId: "",
  processId: null,
  nodes: []
});
const decision = ref<"3" | "4">("3");
const reason = ref("");
const busy = ref(false);
let listCtl: AbortController | null = null;
let timelineCtl: AbortController | null = null;
const pendingCount = computed(() => rows.value.length);
const checkedRows = computed(() =>
  rows.value.filter(r => checkedIds.value.includes(r.routingPlanId))
);
const canBatch = computed(() => checkedRows.value.length > 1);
const pendingNode = computed(
  () => timeline.value.nodes.find(n => !n.endTime) ?? null
);
const show = (value: unknown): string =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const shortId = (id: string): string =>
  id.length > 12 ? `${id.slice(0, 8)}…` : id;
async function loadList() {
  listCtl?.abort();
  listCtl = new AbortController();
  loading.value = true;
  listView.value = loadingView();
  const outcome = await routingPlans(
    { status: "pending", pageNo: 1, pageSize: 100 },
    listCtl.signal
  );
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = [...outcome.data.dataList].sort((a, b) =>
    String(a.createTime ?? "").localeCompare(String(b.createTime ?? ""))
  );
  checkedIds.value = checkedIds.value.filter(id =>
    rows.value.some(r => r.routingPlanId === id)
  );
  listView.value = toStateView(outcome, rows.value.length === 0);
  if (rows.value.length === 0) {
    selected.value = null;
    return;
  }
  const stillThere = rows.value.find(
    r => r.routingPlanId === selected.value?.routingPlanId
  );
  select(stillThere ?? rows.value.find(r => r.flowTaskId) ?? rows.value[0]);
}
async function select(row: RoutingPlanListItem) {
  selected.value = row;
  decision.value = "3";
  reason.value = "";
  detail.value = normalizeDetail(null, row.routingPlanId);
  timeline.value = {
    routingPlanId: row.routingPlanId,
    processId: null,
    nodes: []
  };
  detailView.value = loadingView();
  const outcome = await routingPlanDetail(row.routingPlanId);
  if (isFailure(outcome)) {
    detailView.value = toStateView(outcome);
  } else {
    detail.value = normalizeDetail(outcome.data, row.routingPlanId);
    detailView.value = toStateView(outcome, !outcome.data);
  }
  void loadTimeline(row.routingPlanId);
}
async function loadTimeline(id: string) {
  timelineCtl?.abort();
  timelineCtl = new AbortController();
  timelineView.value = loadingView();
  const outcome = await routingPlanTimeline(id, timelineCtl.signal);
  if (isFailure(outcome)) {
    timelineView.value = toStateView(outcome);
    return;
  }
  timeline.value = outcome.data;
  timelineView.value = toStateView(outcome, outcome.data.nodes.length === 0);
}
function toggleCheck(id: string, value: boolean) {
  if (value) {
    if (!checkedIds.value.includes(id)) checkedIds.value.push(id);
  } else {
    checkedIds.value = checkedIds.value.filter(x => x !== id);
  }
}
function inputsOf(row: RoutingPlanListItem, isSubmit: "3" | "4"): ActionInputs {
  return {
    planId: row.routingPlanId,
    taskRowId: "",
    flowTaskId: row.flowTaskId ?? "",
    man: "",
    approveReason: reason.value.trim(),
    isSubmit
  };
}
async function submitApproval(
  targets: RoutingPlanListItem[],
  isSubmit: "3" | "4"
) {
  if (targets.length === 0) return;
  if (isSubmit === "4" && !reason.value.trim()) {
    ElMessage.warning("驳回必须填写审批意见（说明理由，便于计划人整改）");
    return;
  }
  const missing = targets.filter(r => !r.flowTaskId);
  if (missing.length > 0) {
    ElMessage.error(
      `${missing.length} 条计划没有待办流程任务（可能已被他人审批），请刷新后重试`
    );
    await loadList();
    return;
  }
  const inputs = targets.map(r => inputsOf(r, isSubmit));
  const first = inputs[0];
  let preview = "";
  try {
    const { form } = routingActionForm(
      "approve",
      first,
      inputs.length > 1 ? inputs : undefined
    );
    preview = new URLSearchParams(form).toString();
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e));
    return;
  }
  const label = isSubmit === "3" ? "同意" : "驳回";
  try {
    await ElMessageBox.confirm(
      `这是写操作：将对 ${targets.length} 条计划执行「${label}」。\n\n` +
        `接口：${APPROVE_META.hint}\n\n将要 POST 的表单串：\n${preview}`,
      `确认${label}`,
      {
        type: "warning",
        confirmButtonText: `确认${label}`,
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  busy.value = true;
  try {
    const judged = await routingJudgmentBatch(
      targets.map(r => r.flowTaskId as string).join(",")
    );
    if (isFailure(judged)) {
      ElMessage.error(`归属判定失败：${judged.message}`);
      return;
    }
    if ((judged.data ?? "").trim() !== "1") {
      ElMessage.error(
        "归属判定未通过（-1）：有流程任务已不存在，可能已被其他人办理；已为你刷新列表"
      );
      await loadList();
      return;
    }
    const outcome = await routingFlowAction(
      "approve",
      first,
      inputs.length > 1 ? inputs : undefined
    );
    if (isFailure(outcome)) {
      ElMessage.error(`审批失败：${outcome.message}`);
      return;
    }
    const result = String(outcome.data?.result ?? "");
    const message = String(outcome.data?.message ?? "");
    if (result === "success") {
      ElMessage.success(message || `已${label} ${targets.length} 条`);
      checkedIds.value = [];
      await loadList();
    } else {
      ElMessage.error(message || "审批失败（服务未给出原因）");
    }
  } finally {
    busy.value = false;
  }
}
async function approveOne() {
  if (!selected.value) return;
  await submitApproval([selected.value], decision.value);
}
async function passOne() {
  decision.value = "3";
  await approveOne();
}
async function rejectOne() {
  decision.value = "4";
  await approveOne();
}
function retryDetail() {
  if (!selected.value) return;
  const id = selected.value.routingPlanId;
  void loadTimeline(id);
  const row = selected.value;
  void (async () => {
    detailView.value = loadingView();
    const outcome = await routingPlanDetail(id);
    if (isFailure(outcome)) {
      detailView.value = toStateView(outcome);
      return;
    }
    detail.value = normalizeDetail(outcome.data, row.routingPlanId);
    detailView.value = toStateView(outcome, !outcome.data);
  })();
}
async function approveBatch() {
  if (!canBatch.value) {
    ElMessage.info("勾选至少两条才能批量通过");
    return;
  }
  await submitApproval(checkedRows.value, "3");
}
onMounted(() => {
  void loadList();
});
watch(selected, () => {
  reason.value = "";
  decision.value = "3";
});
</script>

<template>
  <div class="routing-approve l3-page l3-controls">
    <header class="ra-head">
      <div>
        <h2 class="ra-head__title">巡检审批</h2>
        <p class="ra-head__counts">
          待审批 <strong>{{ pendingCount }}</strong> 项
          <span v-if="pendingCount > 0"
            >· 按创建时间升序（最早的在最上面）</span
          >
        </p>
      </div>
      <el-button :icon="IconRefresh" :loading="loading" @click="loadList">
        刷新
      </el-button>
    </header>

    <L3State :view="listView" min-height="420px" @retry="loadList">
      <div class="ra-body">
        <aside class="ra-list" aria-label="待审批计划">
          <div class="ra-list__head">
            <span>待审批 {{ pendingCount }} 项</span>
            <span v-if="checkedIds.length" class="ra-list__checked">
              已选 {{ checkedIds.length }}
            </span>
          </div>
          <ul class="ra-list__items">
            <li
              v-for="row in rows"
              :key="row.routingPlanId"
              class="ra-item"
              :class="{
                'is-active': selected?.routingPlanId === row.routingPlanId
              }"
              @click="select(row)"
            >
              <el-checkbox
                :model-value="checkedIds.includes(row.routingPlanId)"
                class="ra-item__check"
                @click.stop
                @update:model-value="v => toggleCheck(row.routingPlanId, !!v)"
              />
              <div class="ra-item__main">
                <div class="ra-item__id" :title="row.routingPlanId">
                  {{ shortId(row.routingPlanId) }}
                </div>
                <div class="ra-item__meta">
                  {{ show(row.routingMan) }} ·
                  {{ routingTypeLabel(row.routingType) }}
                </div>
                <div class="ra-item__meta">{{ show(row.routingArea) }}</div>
                <div class="ra-item__time">创建 {{ show(row.createTime) }}</div>
                <StatusTag
                  v-if="!row.flowTaskId"
                  class="ra-item__dead"
                  :domain="ROUTING_LABEL_DOMAIN"
                  value="无流程待办"
                />
              </div>
            </li>
          </ul>
        </aside>

        <section class="ra-detail">
          <template v-if="selected">
            <div class="ra-detail__head">
              <div>
                <strong>计划详情</strong>
                <span class="wb-muted">#{{ selected.routingPlanId }}</span>
              </div>
              <StatusTag
                :domain="ROUTING_PLAN_DOMAIN"
                :value="selected.status"
                :label="statusLabel(selected.status)"
              />
            </div>

            <L3State :view="detailView" min-height="160px" @retry="retryDetail">
              <dl class="ra-fields">
                <div>
                  <dt>巡检人</dt>
                  <dd>{{ show(detail.routingMan) }}</dd>
                </div>
                <div>
                  <dt>巡检类型</dt>
                  <dd>{{ routingTypeLabel(detail.routingType) }}</dd>
                </div>
                <div>
                  <dt>计划时间</dt>
                  <dd>
                    {{ show(detail.planBeginTimeString) }} ~
                    {{ show(detail.planEndTimeString) }}
                  </dd>
                </div>
                <div>
                  <dt>巡检区域</dt>
                  <dd>{{ show(detail.routingArea) }}</dd>
                </div>
                <div>
                  <dt>巡检线路</dt>
                  <dd>{{ show(detail.routingLine) }}</dd>
                </div>
                <div>
                  <dt>任务单</dt>
                  <dd>{{ taskProgress(selected) }}</dd>
                </div>
              </dl>
            </L3State>

            <div class="ra-block">
              <div class="ra-block__title">流程轨迹</div>
              <L3State :view="timelineView" min-height="140px">
                <p class="ra-note">
                  <span v-if="pendingNode">
                    当前待办：<strong>{{ pendingNode.name }}</strong>
                  </span>
                  <span v-else>没有待办节点（流程已结束，无法审批）</span>
                </p>
                <el-timeline class="ra-timeline">
                  <el-timeline-item
                    v-for="node in timeline.nodes"
                    :key="node.nodeId || node.name || ''"
                    :hollow="!!node.endTime"
                    :timestamp="
                      node.endTime ? `完成于 ${node.endTime}` : '进行中'
                    "
                    :type="node.endTime ? 'primary' : 'warning'"
                  >
                    <div class="ra-timeline__title">
                      {{ node.name || node.taskDefKey || "（节点名缺失）" }}
                      <StatusTag
                        v-if="!node.endTime"
                        :domain="ROUTING_LABEL_DOMAIN"
                        value="当前待办"
                      />
                    </div>
                    <div class="ra-timeline__meta">
                      开始 {{ show(node.startTime) }}
                    </div>
                  </el-timeline-item>
                </el-timeline>
              </L3State>
            </div>

            <div class="ra-block">
              <div class="ra-block__title">审批结论</div>
              <el-radio-group v-model="decision" class="ra-decisions">
                <el-radio
                  v-for="d in APPROVE_DECISIONS"
                  :key="d.value"
                  :value="d.value"
                >
                  {{ d.label }}（isSubmit={{ d.value }}）
                </el-radio>
              </el-radio-group>
              <el-input
                v-model="reason"
                :rows="2"
                :placeholder="
                  decision === '4'
                    ? '驳回必须填写理由（计划人会看到）'
                    : '审批意见（同意可留空）'
                "
                type="textarea"
              />
            </div>

            <div class="ra-actions">
              <el-button
                :disabled="busy || !selected.flowTaskId"
                :icon="IconClose"
                @click="rejectOne"
              >
                驳回
              </el-button>
              <el-button
                :disabled="busy || !selected.flowTaskId"
                :icon="IconCheck"
                type="primary"
                @click="passOne"
              >
                通过
              </el-button>
              <span class="ra-actions__spacer" />
              <el-button :disabled="busy || !canBatch" @click="approveBatch">
                批量通过{{
                  checkedIds.length > 1 ? `（${checkedIds.length}）` : ""
                }}
              </el-button>
            </div>
            <p v-if="!selected.flowTaskId" class="ra-note ra-note--warn">
              这条计划没有待办流程任务，无法审批（流程已结束或未推流程）。
            </p>
          </template>
          <div v-else class="ra-placeholder">左侧没有可审批的计划</div>
        </section>
      </div>
    </L3State>
  </div>
</template>

<style scoped lang="scss">
.routing-approve {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px 24px;
}

.ra-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;

  &__title {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }

  &__counts {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
  }
}

.ra-body {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.ra-list {
  max-height: calc(100vh - 220px);
  overflow: auto;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;

  &__head {
    display: flex;
    justify-content: space-between;
    padding: 10px 12px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  &__checked {
    color: var(--el-color-primary);
  }

  &__items {
    padding: 0;
    margin: 0;
    list-style: none;
  }
}

.ra-item {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-lighter);

  &:hover {
    background: var(--el-fill-color-light);
  }

  &.is-active {
    background: var(--el-color-primary-light-9);
    box-shadow: inset 3px 0 0 var(--el-color-primary);
  }

  &__check {
    margin-top: 2px;
  }

  &__id {
    font-family: var(--el-font-family-mono, monospace);
    font-size: 12px;
    font-weight: 600;
  }

  &__meta {
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  &__time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__dead {
    margin-top: 2px;
  }
}

.ra-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;

  &__head {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    justify-content: space-between;

    code {
      margin-left: 8px;
      font-size: 12px;
      color: var(--el-text-color-secondary);
    }
  }
}

.ra-fields {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px 20px;
  margin: 0;

  div {
    display: flex;
    gap: 8px;
    min-width: 0;
  }

  dt {
    flex: 0 0 88px;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
    font-size: 13px;
  }
}

.ra-block {
  padding-top: 10px;
  border-top: 1px dashed var(--el-border-color-lighter);

  &__title {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 600;
  }
}

.ra-decisions {
  display: flex;
  gap: 16px;
  margin-bottom: 8px;
}

.ra-timeline {
  padding-left: 4px;

  &__title {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 13px;
    font-weight: 600;
  }

  &__meta {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.ra-actions {
  display: flex;
  gap: 8px;
  align-items: center;

  &__spacer {
    flex: 1;
  }
}

.ra-note {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &--warn {
    color: var(--el-color-warning);
  }
}

.ra-placeholder {
  padding: 60px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

@media (width <= 1100px) {
  .ra-body {
    grid-template-columns: 1fr;
  }
}
</style>
