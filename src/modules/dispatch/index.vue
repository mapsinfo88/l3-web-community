<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  workDomainKeys,
  workListPage,
  type WorkDomainKey,
  type WorkRow
} from "@/api/workQuery";
import { eventListPage } from "@/api/dispatchEvent";
import { asTaskState, stageOf, statusLabel } from "./workflow";
import { workDomainView } from "./config";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
defineOptions({ name: "DispatchDashboard" });
const router = useRouter();
const view = ref<StateView>(loadingView());
const loading = ref(false);
const helpVisible = ref(false);
const controllers: AbortController[] = [];
let loadSeq = 0;
const pendingEvents = ref<number | null>(null);
let eventCtl: AbortController | null = null;
interface DomainSummary {
  key: WorkDomainKey;
  tab: string;
  total: number;
  waiting: number;
  running: number;
  closing: number;
  closed: number;
  unfinished: number;
  state1: number;
  state2: number;
  state3: number;
  error: boolean;
}
const summaries = ref<DomainSummary[]>([]);
const totals = computed(() =>
  summaries.value.reduce(
    (acc, row) => ({
      total: acc.total + row.total,
      waiting: acc.waiting + row.waiting,
      running: acc.running + row.running,
      closing: acc.closing + row.closing,
      closed: acc.closed + row.closed,
      unfinished: acc.unfinished + row.unfinished,
      state1: acc.state1 + row.state1,
      state2: acc.state2 + row.state2,
      state3: acc.state3 + row.state3
    }),
    {
      total: 0,
      waiting: 0,
      running: 0,
      closing: 0,
      closed: 0,
      unfinished: 0,
      state1: 0,
      state2: 0,
      state3: 0
    }
  )
);
const countsLine = computed(
  () =>
    `六类任务单 ${totals.value.total} 条 · 待开工 ${totals.value.waiting} · 执行中 ${totals.value.running} · 待关机 ${totals.value.closing} · 已关机 ${totals.value.closed}`
);
function emptySummary(key: WorkDomainKey, error: boolean): DomainSummary {
  return {
    key,
    tab: workDomainView(key).tab,
    total: 0,
    waiting: 0,
    running: 0,
    closing: 0,
    closed: 0,
    unfinished: 0,
    state1: 0,
    state2: 0,
    state3: 0,
    error
  };
}
function summarize(
  key: WorkDomainKey,
  rows: WorkRow[],
  total: number
): DomainSummary {
  const out = emptySummary(key, false);
  out.total = total;
  for (const row of rows) {
    const code = asTaskState(row.Task_State);
    if (code === "1") out.state1 += 1;
    else if (code === "2") out.state2 += 1;
    else if (code === "3") out.state3 += 1;
    if (code === "-4") out.unfinished += 1;
    if (code === "5") out.closed += 1;
    else if (stageOf(code) === "assigned") out.waiting += 1;
    else if (stageOf(code) === "executing") out.running += 1;
    else if (stageOf(code) === "siteDone") out.closing += 1;
  }
  return out;
}
async function load() {
  const seq = ++loadSeq;
  controllers.forEach(c => c.abort());
  controllers.length = 0;
  loading.value = true;
  view.value = loadingView();
  let firstFailure: ReturnType<typeof toStateView> | null = null;
  let successSeen = false;
  const results = await Promise.all(
    workDomainKeys.map(async key => {
      const ctl = new AbortController();
      controllers.push(ctl);
      const outcome = await workListPage(
        key,
        { pageNo: 1, pageSize: 200 },
        ctl.signal
      );
      if (isFailure(outcome)) {
        if (!firstFailure) firstFailure = toStateView(outcome);
        return emptySummary(key, true);
      }
      successSeen = true;
      const list = Array.isArray(outcome.data?.dataList)
        ? outcome.data.dataList
        : [];
      const total = Number(outcome.data?.total) || 0;
      return summarize(key, list, total);
    })
  );
  if (seq !== loadSeq) return;
  loading.value = false;
  summaries.value = results;
  view.value = successSeen
    ? { state: "ready", message: "", retryable: false }
    : (firstFailure ?? {
        state: "error",
        message: "六域取数均失败",
        retryable: true
      });
  const failedNames = results.filter(r => r.error).map(r => r.tab);
  if (failedNames.length) {
    ElMessage.warning(
      `${failedNames.length} 个任务域取数失败（${failedNames.join("、")}），其余仍按实显示`
    );
  }
}
async function loadEventCounts() {
  eventCtl?.abort();
  const ctl = new AbortController();
  eventCtl = ctl;
  const outcome = await eventListPage(
    { page: 1, pageSize: 1, isReg: 0 },
    ctl.signal
  );
  if (ctl.signal.aborted) return;
  if (isFailure(outcome)) {
    pendingEvents.value = null;
    ElMessage.warning("待受理事件数取数失败，KPI 显示为「—」");
    return;
  }
  pendingEvents.value = Number(outcome.data?.total) || 0;
}
const kpis = computed(() => [
  {
    label: "待受理事件",
    value: pendingEvents.value === null ? "—" : String(pendingEvents.value),
    hint: "未受理的报警事件数"
  },
  {
    label: "待接单",
    value: String(totals.value.state1),
    hint: "各任务域待接单合计"
  },
  {
    label: "执行中",
    value: String(totals.value.state2 + totals.value.state3),
    hint: "各任务域执行中合计"
  },
  {
    label: "超时预警",
    value: "暂无限时数据",
    hint: "暂未接入限时数据"
  }
]);
const todoRows = computed(() => [
  {
    label: `状态 1 · ${statusLabel("1")}（待接单）`,
    count: `${totals.value.state1} 条`,
    note: "按任务状态汇总，不按人拆分"
  },
  {
    label: `状态 2 · ${statusLabel("2")}`,
    count: `${totals.value.state2} 条`,
    note: "按任务状态汇总，不按人拆分"
  },
  {
    label: `状态 3 · ${statusLabel("3")}`,
    count: `${totals.value.state3} 条`,
    note: "按任务状态汇总，不按人拆分"
  }
]);
function openWork(key?: WorkDomainKey) {
  void router.push({
    path: "/dispatch/work",
    query: key ? { domain: key } : {}
  });
}
function openEvents() {
  void router.push("/dispatch/events");
}
function refresh() {
  void load();
  void loadEventCounts();
}
onMounted(refresh);
onBeforeUnmount(() => {
  loadSeq += 1;
  controllers.forEach(c => c.abort());
  controllers.length = 0;
  eventCtl?.abort();
});
</script>

<template>
  <div class="wb-page">
    <WorkbenchHead title="调度管理" :counts="countsLine">
      <template #ops>
        <el-button type="primary" @click="openEvents">事件工作台</el-button>
        <el-button type="primary" @click="openWork()">任务工作台</el-button>
        <el-button @click="helpVisible = true">帮助</el-button>
        <el-button :loading="loading" @click="refresh">刷新</el-button>
      </template>
    </WorkbenchHead>

    <div class="wb-badges">
      <div
        v-for="kpi in kpis"
        :key="kpi.label"
        class="wb-kpi"
        :title="kpi.hint"
      >
        <span class="wb-kpi__label">{{ kpi.label }}</span>
        <strong class="wb-kpi__value">{{ kpi.value }}</strong>
      </div>
      <el-tag size="small" type="warning">待开工 {{ totals.waiting }}</el-tag>
      <el-tag size="small" type="primary">执行中 {{ totals.running }}</el-tag>
      <el-tag size="small" type="success">待关机 {{ totals.closing }}</el-tag>
      <el-tag size="small" type="info">已关机 {{ totals.closed }}</el-tag>
      <el-tag v-if="totals.unfinished" size="small" type="danger">
        未完成 {{ totals.unfinished }}
      </el-tag>
      <span class="wb-muted">
        总数按各任务域合计；状态分布按当前页统计；终态为「{{
          statusLabel("4")
        }}」「{{ statusLabel("5") }}」。
      </span>
    </div>

    <L3State :view="view" min-height="220px" show-slot-on-empty @retry="load">
      <el-table :data="summaries" border class="wb-table" size="small">
        <el-table-column label="任务域" min-width="130" prop="tab" />
        <el-table-column align="center" label="总数" prop="total" width="150" />
        <el-table-column
          align="center"
          label="待开工"
          prop="waiting"
          width="100"
        />
        <el-table-column
          align="center"
          label="执行中"
          prop="running"
          width="100"
        />
        <el-table-column
          align="center"
          label="待关机"
          prop="closing"
          width="100"
        />
        <el-table-column
          align="center"
          label="已关机"
          prop="closed"
          width="100"
        />
        <el-table-column
          align="center"
          label="未完成"
          prop="unfinished"
          width="100"
        />
        <el-table-column align="center" label="取数" width="90">
          <template #default="{ row }">
            <el-tag :type="row.error ? 'danger' : 'success'" size="small">
              {{ row.error ? "失败" : "正常" }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column align="right" label="操作" width="110">
          <template #default="{ row }">
            <el-button link type="primary" @click="openWork(row.key)"
              >进入</el-button
            >
          </template>
        </el-table-column>
      </el-table>
    </L3State>

    <section class="wb-todo">
      <h4>待办清单（按六域状态聚合，只读）</h4>
      <ul class="wb-todo__list">
        <li v-for="item in todoRows" :key="item.label">
          <span class="wb-todo__label">{{ item.label }}</span>
          <strong class="wb-todo__count">{{ item.count }}</strong>
          <span class="wb-muted">{{ item.note }}</span>
        </li>
      </ul>
      <p class="wb-note">按任务状态汇总；暂不按人员或报警来源拆分。</p>
    </section>

    <el-drawer v-model="helpVisible" size="520px" title="调度工作台说明">
      <p class="wb-note">
        流程为「派单 → 手机端接单 → 提交 → 现场完结 → 调度中心完工」，
        未现场完结的任务不能结单。
      </p>
      <p class="wb-note">
        任务工作台只保留调度中心的动作入口；进度条为只读展示。
      </p>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
.wb-kpi {
  align-items: center;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 108px;
  padding: 4px 10px;

  &__label {
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &__value {
    color: var(--el-color-primary);
    font-size: 16px;
  }
}

.wb-todo {
  margin-top: 12px;

  h4 {
    font-size: 14px;
    margin: 0 0 8px;
  }

  &__list {
    list-style: none;
    margin: 0 0 6px;
    padding: 0;

    li {
      align-items: center;
      border-bottom: 1px solid var(--el-border-color-lighter);
      display: flex;
      gap: 12px;
      padding: 6px 2px;
    }
  }

  &__label {
    min-width: 220px;
  }

  &__count {
    color: var(--el-color-primary);
    min-width: 60px;
  }
}
</style>
