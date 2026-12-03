<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import Print from "@/utils/print";
import L3State from "@/components/L3State";
import {
  formatKpiRate,
  isMonthText,
  kpiReport,
  type KpiReportKey,
  type KpiReportRow
} from "@/api/kpi";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  currentMonth,
  kpiTabFor,
  kpiTabForPath,
  kpiTabs,
  type KpiColumn
} from "./config";
defineOptions({ name: "KpiReport" });
const route = useRoute();
const router = useRouter();
const activeKey = ref<KpiReportKey>(
  (kpiTabForPath(route.path)?.key ?? kpiTabs[0].key) as KpiReportKey
);
const activeTab = computed(() => kpiTabFor(activeKey.value));
const filters = reactive({
  monthStart: currentMonth(),
  monthEnd: currentMonth()
});
const rows = ref<KpiReportRow[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const previewVisible = ref(false);
const previewSheet = ref<HTMLElement | null>(null);
let seq = 0;
let ctl: AbortController | null = null;
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const cell = (row: KpiReportRow, key: string): unknown =>
  (row as Record<string, unknown>)[key];
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
function cellText(row: KpiReportRow, column: KpiColumn): string {
  const value = (row as Record<string, unknown>)[column.key];
  if (column.kind === "rate") return formatKpiRate(value);
  return show(value);
}
function rateCellClass(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value))
    return "kpi-rate--none";
  if (value >= 0.9) return "kpi-rate--high";
  if (value >= 0.6) return "kpi-rate--mid";
  return "kpi-rate--low";
}
function printTable() {
  if (!rows.value.length) {
    ElMessage.warning("当前没有可打印的数据");
    return;
  }
  previewVisible.value = true;
}
function confirmPrint() {
  if (!previewSheet.value) return;
  Print(previewSheet.value, {
    styleStr:
      "@page{size:A4;margin:0}" +
      ".kpi-print-sheet{box-shadow:none!important;margin:0!important;width:auto!important;min-height:0!important;border-radius:0!important;padding:18mm!important;background:var(--l3-print-paper)!important}" +
      ".kpi-print-preview__title{font-weight:700;font-size:15px;margin-bottom:10px;text-align:center}" +
      ".kpi-print-preview__table{border-collapse:collapse;width:100%}" +
      ".kpi-print-preview__table td,.kpi-print-preview__table th{border:1px solid var(--l3-print-border-strong);padding:4px 8px;font-size:12px;text-align:center}" +
      ".kpi-print-preview__table th{background:var(--l3-print-header-bg)}"
  });
}
function exportExcel() {
  if (!rows.value.length) {
    ElMessage.warning("当前没有可导出的数据");
    return;
  }
  const tab = activeTab.value;
  const headers = [
    "序号",
    "账期",
    tab.personLabel,
    ...tab.columns.map(c => c.label),
    "考核类型"
  ];
  const body = rows.value
    .map((row, index) => {
      const cells = [
        String(index + 1),
        show(row.month),
        show(row.personName),
        ...tab.columns.map(c => cellText(row, c)),
        show(row.checkType)
      ];
      return (
        "<tr>" + cells.map(c => `<td>${escapeHtml(c)}</td>`).join("") + "</tr>"
      );
    })
    .join("");
  const html =
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" ` +
    `xmlns:x="urn:schemas-microsoft-com:office:excel" ` +
    `xmlns="http://www.w3.org/TR/REC-html40"><head>` +
    `<meta charset="utf-8"></head><body>` +
    `<table border="1" cellspacing="0" cellpadding="4">` +
    `<tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr>` +
    `${body}</table></body></html>`;
  const blob = new Blob(["﻿" + html], {
    type: "application/vnd.ms-excel;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const range =
    filters.monthStart === filters.monthEnd
      ? filters.monthStart
      : `${filters.monthStart}-${filters.monthEnd}`;
  link.href = url;
  link.download = `${tab.title}_${range}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
function validate(): string {
  if (!isMonthText(filters.monthStart)) return "起始账期应为 yyyyMM 六位数字";
  if (!isMonthText(filters.monthEnd)) return "结束账期应为 yyyyMM 六位数字";
  if (filters.monthEnd < filters.monthStart) return "结束账期不能早于起始账期";
  return "";
}
async function load() {
  const invalid = validate();
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await kpiReport(
    activeKey.value,
    {
      monthStart: filters.monthStart,
      monthEnd:
        filters.monthEnd === filters.monthStart ? undefined : filters.monthEnd
    },
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data;
  listView.value = toStateView(outcome, rows.value.length === 0);
}
function selectTab(name: string | number) {
  const tab = kpiTabs.find(item => item.key === name);
  if (!tab) return;
  if (route.path !== tab.path) void router.push(tab.path);
}
watch(
  () => route.path,
  path => {
    const tab = kpiTabForPath(path);
    if (!tab || tab.key === activeKey.value) return;
    activeKey.value = tab.key;
    void load();
  }
);
onMounted(load);
</script>

<template>
  <div class="kpi-report l3-page l3-controls">
    <div class="kpi-report__bar l3-actions">
      <el-date-picker
        v-model="filters.monthStart"
        placeholder="起始账期"
        type="month"
        value-format="YYYYMM"
      />
      <span class="kpi-report__dash">至</span>
      <el-date-picker
        v-model="filters.monthEnd"
        placeholder="结束账期"
        type="month"
        value-format="YYYYMM"
      />
      <el-button :loading="loading" type="primary" @click="load"
        >查询</el-button
      >
      <el-button
        :disabled="!rows.length || loading"
        :loading="loading"
        @click="printTable"
        >打印</el-button
      >
      <el-button
        :disabled="!rows.length || loading"
        type="success"
        @click="exportExcel"
        >导出 Excel</el-button
      >
      <span class="kpi-report__hint"> 账期格式 yyyyMM，起止相同＝单月 </span>
    </div>

    <el-tabs v-model="activeKey" @tab-change="selectTab">
      <el-tab-pane
        v-for="tab in kpiTabs"
        :key="tab.key"
        :label="tab.title"
        :name="tab.key"
      />
    </el-tabs>

    <L3State
      :view="listView"
      min-height="220px"
      show-slot-on-empty
      @retry="load"
    >
      <el-table
        :data="rows"
        border
        stripe
        size="small"
        class="kpi-report__table l3-table"
      >
        <el-table-column
          label="排序"
          width="60"
          align="center"
          header-align="center"
        >
          <template #default="{ $index }">{{ $index + 1 }}</template>
        </el-table-column>
        <el-table-column
          label="账期"
          width="96"
          align="center"
          header-align="center"
        >
          <template #default="{ row }">{{ show(row.month) }}</template>
        </el-table-column>
        <el-table-column
          :label="activeTab.personLabel"
          min-width="120"
          prop="personName"
          align="left"
          header-align="center"
        >
          <template #default="{ row }">{{ show(row.personName) }}</template>
        </el-table-column>
        <el-table-column
          v-for="column in activeTab.columns"
          :key="column.key"
          :label="column.label"
          :width="column.width"
          min-width="110"
          header-align="center"
          :align="column.kind === 'rate' ? 'center' : 'right'"
        >
          <template #default="{ row }">
            <span
              v-if="column.kind === 'rate'"
              :class="[
                'kpi-report__rate',
                rateCellClass(cell(row, column.key))
              ]"
            >
              {{ formatKpiRate(cell(row, column.key)) }}
            </span>
            <span v-else>{{ show(cell(row, column.key)) }}</span>
          </template>
        </el-table-column>
        <el-table-column
          label="考核类型"
          width="120"
          align="center"
          header-align="center"
        >
          <template #default="{ row }">{{ show(row.checkType) }}</template>
        </el-table-column>
      </el-table>
      <p class="kpi-report__hint">
        「—」表示分母为 0，和 0%（分子为 0）不是一回事。
      </p>
      <p class="kpi-report__hint">{{ activeTab.note }}</p>
      <p class="kpi-report__hint">
        「账期」区分同一人在不同月份的多条记录；考核类型仅展示，不参与筛选。
      </p>
    </L3State>

    <el-dialog
      v-model="previewVisible"
      title="打印预览"
      width="92%"
      top="5vh"
      append-to-body
      destroy-on-close
      class="l3-dialog"
    >
      <div class="kpi-print-stage">
        <div ref="previewSheet" class="kpi-print-sheet">
          <div class="kpi-print-preview">
            <div class="kpi-print-preview__title">
              {{ activeTab.title }}（账期 {{ filters.monthStart }} 至
              {{ filters.monthEnd || filters.monthStart }}）
            </div>
            <table class="kpi-print-preview__table">
              <thead>
                <tr>
                  <th>序号</th>
                  <th>账期</th>
                  <th>{{ activeTab.personLabel }}</th>
                  <th v-for="column in activeTab.columns" :key="column.key">
                    {{ column.label }}
                  </th>
                  <th>考核类型</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in rows" :key="index">
                  <td>{{ index + 1 }}</td>
                  <td>{{ show(row.month) }}</td>
                  <td>{{ show(row.personName) }}</td>
                  <td v-for="column in activeTab.columns" :key="column.key">
                    {{ cellText(row, column) }}
                  </td>
                  <td>{{ show(row.checkType) }}</td>
                </tr>
                <tr v-if="!rows.length">
                  <td :colspan="3 + activeTab.columns.length">暂无数据</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <template #footer>
        <span class="kpi-print-meta">A4 纵向 · 页边距约 18mm · 所见即打印</span>
        <el-button @click="previewVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmPrint">打印</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.kpi-report {
  padding: 12px 16px;
}

.kpi-report__legacy,
.kpi-report__hint {
  color: var(--l3-color-text-secondary);
  font-size: 12px;
  margin: 4px 0;
}

.kpi-report__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.kpi-report__dash {
  color: var(--l3-color-text-secondary);
}

.kpi-report__table {
  :deep(.el-table__header th.el-table__cell .cell) {
    white-space: nowrap;
  }

  :deep(.el-table__body td.el-table__cell) {
    padding: 7px 0;
  }

  :deep(.el-table .cell) {
    font-variant-numeric: tabular-nums;
  }
}

.kpi-report__rate {
  display: inline-block;
  min-width: 64px;
  padding: 1px 10px;
  border-radius: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.kpi-rate--high {
  color: var(--l3-kpi-rate-high);
  background: var(--l3-kpi-rate-high-bg);
}

.kpi-rate--mid {
  color: var(--l3-kpi-rate-mid);
  background: var(--l3-kpi-rate-mid-bg);
}

.kpi-rate--low {
  color: var(--l3-kpi-rate-low);
  background: var(--l3-kpi-rate-low-bg);
}

.kpi-rate--none {
  color: var(--el-text-color-tertiary);
  background: transparent;
}
</style>
