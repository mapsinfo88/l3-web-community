<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import Print from "@/utils/print";
import L3State from "@/components/L3State";
import {
  lineDetailText,
  lineStats,
  monthLabel,
  planReport,
  planReportEvents,
  planReportExport,
  planReportMeta,
  type PlanReportDomain,
  type PlanReportEvent,
  type PlanReportRow
} from "@/api/planReport";
import { isFailure } from "@/api/adapters/envelope";
import { stateDomainMeta } from "@/modules/flow/state/config";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  LEAK_LINE_LABEL,
  loadDeptOptions,
  loadReportUsers,
  monthOptions,
  planReportColumns,
  rateText,
  reportColumnLabel,
  show,
  type OptionItem
} from "./config";
import IconClose from "~icons/ep/close";
import IconDownload from "~icons/ep/download";
import IconPrinter from "~icons/ep/printer";
import IconSearch from "~icons/ep/search";
import IconZoomIn from "~icons/ep/zoom-in";
import IconZoomOut from "~icons/ep/zoom-out";
const props = defineProps<{
  domain: PlanReportDomain;
}>();
defineOptions({ name: "PlanReportPage" });
const meta = computed(() => planReportMeta[props.domain]);
const groupMeta = computed(() => stateDomainMeta[props.domain]);
const filters = reactive<{
  deptId: string;
  userId: string;
  planMonth: number | "";
}>({ deptId: "", userId: "", planMonth: "" });
const deptOptions = ref<OptionItem[]>([]);
const deptError = ref("");
const userOptions = ref<OptionItem[]>([]);
const userError = ref("");
const rows = ref<PlanReportRow[]>([]);
const total = ref(0);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const paging = reactive({ page: 1, pageSize: 20 });
let seq = 0;
let ctl: AbortController | null = null;
const lineHint = computed(() =>
  props.domain === "leak"
    ? "「已检测 / 未检测」按点位是否签到计数。"
    : "「已维护 / 未维护」按点位是否签到计数。"
);
function taskSummary(row: PlanReportRow) {
  const stats = lineStats(row);
  const tasks = Number(row.totalTasks ?? 0);
  const finished = Number(row.finishedTasks ?? 0);
  const unfinished = Number(row.unfinishedTasks ?? 0);
  return {
    lines: stats.lines,
    text: `共 ${stats.lines} 条线路｜任务：已完成 ${finished} / 未完成 ${unfinished}（合计 ${tasks}）`
  };
}
async function load() {
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await planReport(
    {
      domain: props.domain,
      deptId: filters.deptId || undefined,
      userId: filters.userId || undefined,
      planMonth:
        typeof filters.planMonth === "number" ? filters.planMonth : undefined,
      pageNo: paging.page,
      pageSize: paging.pageSize
    },
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data.dataList;
  total.value = outcome.data.total;
  listView.value = toStateView(outcome, rows.value.length === 0);
}
function search() {
  paging.page = 1;
  eventPaging.page = 1;
  void load();
  void loadEvents();
}
function onPageChange(page: number) {
  paging.page = page;
  void load();
}
function onSizeChange(size: number) {
  paging.pageSize = size;
  paging.page = 1;
  void load();
}
const eventRows = ref<PlanReportEvent[]>([]);
const eventTotal = ref(0);
const eventView = ref<StateView>(loadingView());
const eventLoading = ref(false);
const eventPaging = reactive({ page: 1, pageSize: 10 });
let eventSeq = 0;
let eventCtl: AbortController | null = null;
async function loadEvents() {
  eventCtl?.abort();
  eventCtl = new AbortController();
  const current = ++eventSeq;
  eventLoading.value = true;
  eventView.value = loadingView();
  const outcome = await planReportEvents(
    {
      domain: props.domain,
      userId: filters.userId || undefined,
      planMonth:
        typeof filters.planMonth === "number" ? filters.planMonth : undefined,
      pageNo: eventPaging.page,
      pageSize: eventPaging.pageSize
    },
    eventCtl.signal
  );
  if (current !== eventSeq) return;
  eventLoading.value = false;
  if (isFailure(outcome)) {
    eventRows.value = [];
    eventTotal.value = 0;
    eventView.value = toStateView(outcome);
    return;
  }
  eventRows.value = outcome.data.dataList;
  eventTotal.value = outcome.data.total;
  eventView.value = toStateView(outcome, eventRows.value.length === 0);
}
function onEventPageChange(page: number) {
  eventPaging.page = page;
  void loadEvents();
}
function onEventSizeChange(size: number) {
  eventPaging.pageSize = size;
  eventPaging.page = 1;
  void loadEvents();
}
function cellText(row: PlanReportRow, key: string): string {
  if (key === "planMonth") return monthLabel(row.planMonth);
  if (key === "planFinishRate") return rateText(row.planFinishRate);
  return show(row[key as keyof PlanReportRow]);
}
const previewVisible = ref(false);
const previewSheet = ref<HTMLElement | null>(null);
const printZoom = ref(1);
const printStamp = ref("");
const PRINT_ROWS_PER_PAGE = 20;
const PRINT_COL_WIDTHS: Record<string, string> = {
  realName: "24mm",
  userName: "24mm",
  deptName: "30mm",
  mobile: "26mm",
  planMonth: "16mm",
  planFinishRate: "18mm"
};
const printHeaders = computed(() => [
  "序号",
  ...planReportColumns.map(column => column.label),
  meta.value.lineLabel
]);
const printPages = computed(() => {
  const pages: {
    start: number;
    rows: PlanReportRow[];
  }[] = [];
  for (let i = 0; i < rows.value.length; i += PRINT_ROWS_PER_PAGE) {
    pages.push({
      start: i,
      rows: rows.value.slice(i, i + PRINT_ROWS_PER_PAGE)
    });
  }
  return pages.length ? pages : [{ start: 0, rows: [] as PlanReportRow[] }];
});
function optionLabel(options: OptionItem[], value: string): string {
  return options.find(item => item.value === value)?.label ?? value;
}
const printSubtitle = computed(() => {
  const dept = filters.deptId
    ? optionLabel(deptOptions.value, filters.deptId)
    : "全部部门";
  const user = filters.userId
    ? optionLabel(userOptions.value, filters.userId)
    : "全部人员";
  const month =
    typeof filters.planMonth === "number"
      ? `${filters.planMonth} 月`
      : "全部月份";
  const from = (paging.page - 1) * paging.pageSize + 1;
  const to = from + rows.value.length - 1;
  const scope = rows.value.length
    ? `本页第 ${from}-${to} 条 / 查询共 ${total.value} 条`
    : "本页无数据";
  return `${dept} · ${user} · ${month} ｜ ${scope}`;
});
function openPrint() {
  if (!rows.value.length) {
    ElMessage.warning("当前没有可打印的数据");
    return;
  }
  printStamp.value = new Date().toLocaleString("zh-CN", { hour12: false });
  printZoom.value = 1;
  previewVisible.value = true;
}
function zoomBy(delta: number) {
  const next = Math.round((printZoom.value + delta) * 10) / 10;
  printZoom.value = Math.min(1.5, Math.max(0.5, next));
}
function confirmPrint() {
  if (!previewSheet.value) return;
  Print(previewSheet.value, {
    styleStr: [
      "@page{size:A4;margin:0}",
      ".print-preview__doc{transform:none!important;gap:0!important;padding:0!important}",
      ".print-page{box-shadow:none!important;margin:0!important;border-radius:0!important;break-after:page;page-break-after:always}",
      ".print-page:last-child{break-after:auto;page-break-after:auto}",
      ".print-page__table th{background:#f2f3f5!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}"
    ].join("")
  });
}
const exporting = ref(false);
async function exportExcel() {
  if (!rows.value.length) {
    ElMessage.warning("当前没有可导出的数据");
    return;
  }
  exporting.value = true;
  const outcome = await planReportExport({
    domain: props.domain,
    deptId: filters.deptId || undefined,
    userId: filters.userId || undefined,
    planMonth:
      typeof filters.planMonth === "number" ? filters.planMonth : undefined
  });
  exporting.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(`导出失败：${outcome.message}`);
    return;
  }
  ElMessage.success(
    `已导出 ${outcome.data.filename}（${Math.max(1, Math.round(outcome.data.size / 1024))} KB）`
  );
}
onMounted(async () => {
  const [depts, users] = await Promise.all([
    loadDeptOptions(),
    loadReportUsers(props.domain)
  ]);
  deptOptions.value = depts.options;
  deptError.value = depts.error ?? "";
  userOptions.value = users.options;
  userError.value = users.error ?? "";
  void load();
  void loadEvents();
});
</script>

<template>
  <div class="plan-report">
    <el-alert :closable="false" class="plan-report__caveat" type="info">
      <template #title
        >{{ meta.title }}｜{{
          domain === "leak" ? "测漏管理" : "设施维护"
        }}</template
      >
      <p>
        本表按<strong>执行人 × 计划月份</strong
        >汇总，一行是某位执行人某个月的计划执行情况， 不是一单任务一行。
      </p>
      <p class="plan-report__legacy">
        表中显示登录名、不显示员工编号；部门关联不上时显示「—」；线路条数与任务完成数分别统计，两者不相等。
      </p>
    </el-alert>

    <div class="plan-report__bar">
      <el-select
        v-model="filters.userId"
        clearable
        filterable
        placeholder="全部人员"
        style="width: 160px"
      >
        <el-option
          v-for="item in userOptions"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-select
        v-model="filters.planMonth"
        clearable
        placeholder="检查月份"
        style="width: 130px"
      >
        <el-option
          v-for="item in monthOptions"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-button
        :icon="IconSearch"
        :loading="loading"
        type="primary"
        @click="search"
        >查询</el-button
      >
      <el-button
        :disabled="loading"
        :icon="IconDownload"
        :loading="exporting"
        type="success"
        @click="exportExcel"
        >导出</el-button
      >
      <span class="plan-report__hint">
        {{
          userError
            ? `人员下拉取不到（${userError}），可留空查全部人员`
            : userOptions.length === 0
              ? `${groupMeta.groupLabel}下没有成员，可留空查全部人员`
              : `人员下拉为${groupMeta.groupLabel}的全部组员`
        }}
      </span>
    </div>

    <L3State
      :view="listView"
      min-height="240px"
      show-slot-on-empty
      @retry="load"
    >
      <el-table :data="rows" border size="small">
        <el-table-column
          v-for="column in planReportColumns"
          :key="column.key"
          :label="reportColumnLabel(domain, column)"
          :prop="column.key"
          :width="column.width"
        >
          <template #default="{ row }">
            <template v-if="column.key === 'planMonth'">
              {{ monthLabel(row.planMonth) }}
            </template>
            <template v-else-if="column.key === 'planFinishRate'">
              {{ rateText(row.planFinishRate) }}
            </template>
            <template v-else>{{ show(row[column.key]) }}</template>
          </template>
        </el-table-column>
        <el-table-column
          :label="domain === 'leak' ? LEAK_LINE_LABEL : meta.lineLabel"
          min-width="320"
        >
          <template #default="{ row }">
            <div class="plan-report__line-summary">
              {{ taskSummary(row).text }}
            </div>
            <div
              v-for="(line, index) in row.lines ?? []"
              :key="index"
              class="plan-report__line-item"
            >
              {{ lineDetailText(line, domain) }}
            </div>
            <div
              v-if="!row.lines || row.lines.length === 0"
              class="plan-report__line-summary"
            >
              该月没有线路明细
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="plan-report__pager">
        <el-pagination
          :current-page="paging.page"
          :page-size="paging.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
      <p class="plan-report__hint">
        线路列：{{
          lineHint
        }}计划完成率按任务完成情况计算，不按线路算。单次最多查看 200 条。
      </p>
    </L3State>

    <el-card class="plan-report__events" shadow="never">
      <template #header>
        <div class="plan-report__events-head">
          <span>上报事件</span>
          <span class="plan-report__hint">
            共
            {{ eventTotal }}
            条｜人员与月份筛选与上方一致；本表不含部门筛选
          </span>
        </div>
      </template>
      <L3State
        :view="eventView"
        min-height="160px"
        show-slot-on-empty
        @retry="loadEvents"
      >
        <el-table :data="eventRows" border size="small">
          <el-table-column label="上报时间" prop="eventTime" width="180">
            <template #default="{ row }">{{ show(row.eventTime) }}</template>
          </el-table-column>
          <el-table-column label="事件地址" prop="eventAddr" min-width="220">
            <template #default="{ row }">{{ show(row.eventAddr) }}</template>
          </el-table-column>
          <el-table-column label="事件描述" prop="eventDes" min-width="200">
            <template #default="{ row }">{{ show(row.eventDes) }}</template>
          </el-table-column>
        </el-table>
        <div class="plan-report__pager">
          <el-pagination
            :current-page="eventPaging.page"
            :page-size="eventPaging.pageSize"
            :page-sizes="[10, 20, 50, 100]"
            :total="eventTotal"
            layout="total, sizes, prev, pager, next"
            @current-change="onEventPageChange"
            @size-change="onEventSizeChange"
          />
        </div>
        <p class="plan-report__hint">
          事件按创建时间或上报时间归入月份，两者任一为空都不会漏行。
          「关联计划」暂不显示：事件与计划之间没有可靠的关联依据，按人名匹配会产生误判。
        </p>
      </L3State>
    </el-card>

    <teleport to="body">
      <div v-if="previewVisible" class="print-preview">
        <header class="print-preview__bar">
          <div class="print-preview__head">
            <el-icon class="print-preview__head-icon"><IconPrinter /></el-icon>
            <span class="print-preview__head-title">打印预览</span>
            <span class="print-preview__head-sub">{{ meta.title }}</span>
          </div>
          <div class="print-preview__tools">
            <span class="print-preview__count">
              A4 纵向 · {{ printPages.length }} 页 · 每页
              {{ PRINT_ROWS_PER_PAGE }} 行
            </span>
            <el-button-group>
              <el-button
                :icon="IconZoomOut"
                size="small"
                title="缩小"
                @click="zoomBy(-0.1)"
              />
              <el-button size="small" title="恢复 100%" @click="printZoom = 1">
                {{ Math.round(printZoom * 100) }}%
              </el-button>
              <el-button
                :icon="IconZoomIn"
                size="small"
                title="放大"
                @click="zoomBy(0.1)"
              />
            </el-button-group>
            <el-button
              :icon="IconClose"
              size="small"
              @click="previewVisible = false"
              >关闭</el-button
            >
            <el-button
              :icon="IconPrinter"
              size="small"
              type="primary"
              @click="confirmPrint"
              >打印</el-button
            >
          </div>
        </header>

        <div class="print-preview__stage">
          <div
            ref="previewSheet"
            class="print-preview__doc"
            :style="{ transform: `scale(${printZoom})` }"
          >
            <section
              v-for="(page, pageIndex) in printPages"
              :key="pageIndex"
              class="print-page"
            >
              <header class="print-page__head">
                <h1 class="print-page__title">{{ meta.title }}｜完成率明细</h1>
                <p class="print-page__subtitle">{{ printSubtitle }}</p>
              </header>

              <table class="print-page__table">
                <colgroup>
                  <col style="width: 10mm" />
                  <col
                    v-for="c in planReportColumns"
                    :key="c.key"
                    :style="{ width: PRINT_COL_WIDTHS[c.key] ?? '20mm' }"
                  />
                  <col style="width: 38mm" />
                </colgroup>
                <thead>
                  <tr>
                    <th v-for="head in printHeaders" :key="head">
                      {{ head }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, rowIndex) in page.rows" :key="rowIndex">
                    <td class="is-center">{{ page.start + rowIndex + 1 }}</td>
                    <td v-for="c in planReportColumns" :key="c.key">
                      {{ cellText(row, c.key) }}
                    </td>
                    <td class="print-page__line">
                      <span>{{ taskSummary(row).lines }} 条线路</span>
                      <span>
                        任务 {{ row.finishedTasks ?? 0 }}/{{
                          row.totalTasks ?? 0
                        }}
                      </span>
                    </td>
                  </tr>
                  <tr v-if="page.rows.length === 0">
                    <td class="is-center" :colspan="printHeaders.length">
                      暂无数据
                    </td>
                  </tr>
                </tbody>
              </table>

              <footer class="print-page__foot">
                <span>
                  第 {{ pageIndex + 1 }} 页 / 共 {{ printPages.length }} 页
                </span>
                <span>打印时间 {{ printStamp }}</span>
              </footer>
            </section>
          </div>
        </div>
      </div>
    </teleport>
  </div>
</template>

<style scoped lang="scss">
.plan-report {
  padding: 12px 16px;
}

.plan-report__caveat {
  margin-bottom: 12px;
}

.plan-report__legacy,
.plan-report__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin: 4px 0;
}

.plan-report__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.plan-report__pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.plan-report__line-summary {
  color: var(--el-color-success);
  font-size: 12px;
}

.plan-report__line-item {
  color: var(--el-text-color-regular);
  font-size: 12px;
}

.plan-report__events {
  margin-top: 12px;
}

.plan-report__events-head {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-weight: 600;
}

.print-preview {
  background: #525659;
  display: flex;
  flex-direction: column;
  inset: 0;
  position: fixed;
  z-index: 3000;
}

.print-preview__bar {
  align-items: center;
  background: #2f3235;
  color: #fff;
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  justify-content: space-between;
  padding: 8px 16px;
}

.print-preview__head {
  align-items: center;
  display: flex;
  gap: 8px;
  min-width: 0;
}

.print-preview__head-icon {
  font-size: 18px;
}

.print-preview__head-title {
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
}

.print-preview__head-sub {
  color: rgb(255 255 255 / 65%);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.print-preview__tools {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}

.print-preview__count {
  color: rgb(255 255 255 / 65%);
  font-size: 12px;
  white-space: nowrap;
}

.print-preview__stage {
  flex: 1 1 auto;
  overflow: auto;
  padding: 24px 16px 56px;
}

.print-preview__doc {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin: 0 auto;
  transform-origin: top center;
  transition: transform 0.15s ease;
  width: fit-content;
}

.print-page {
  background: #fff;
  box-shadow: 0 2px 12px rgb(0 0 0 / 45%);
  box-sizing: border-box;
  color: #1f2329;
  display: flex;
  flex-direction: column;
  min-height: 297mm;
  padding: 12mm;
  width: 210mm;
}

.print-page__head {
  border-bottom: 1.5px solid #1f2329;
  margin-bottom: 3mm;
  padding-bottom: 2mm;
  text-align: center;
}

.print-page__title {
  font-size: 15pt;
  font-weight: 700;
  letter-spacing: 1px;
  margin: 0;
}

.print-page__subtitle {
  color: #5a6472;
  font-size: 8.5pt;
  margin: 1.5mm 0 0;
}

.print-page__table {
  border-collapse: collapse;
  flex: 0 0 auto;
  table-layout: fixed;
  width: 100%;

  th,
  td {
    border: 0.5pt solid #4a5568;
    font-size: 8.5pt;
    line-height: 1.35;
    padding: 1.6mm 1.2mm;
    text-align: left;
    vertical-align: middle;
    word-break: break-all;
  }

  th {
    background: #f2f3f5;
    font-weight: 600;
    text-align: center;
  }

  .is-center {
    text-align: center;
  }
}

.print-page__line {
  font-size: 8pt;

  span {
    display: block;

    &:first-child {
      color: #2f6f4e;
      font-weight: 600;
    }

    &:last-child {
      color: #5a6472;
    }
  }
}

.print-page__foot {
  border-top: 0.5pt solid #c9ced6;
  color: #5a6472;
  display: flex;
  font-size: 8pt;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 2mm;
}
</style>
