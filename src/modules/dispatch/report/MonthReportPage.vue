<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import { saveBlob } from "@/api/adapters/binary";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  currentMonth,
  monthWindow,
  repairMonthDownload,
  repairMonthReport,
  reportUsers,
  stopWaterMonthDownload,
  stopWaterMonthReport,
  type MonthReportData,
  type MonthReportQuery,
  type ReportUser
} from "@/api/dispatchReport";
import {
  countKeysFor,
  groupsFor,
  monthReportMeta,
  summaryItems,
  type MonthReportDomain
} from "./config";
const props = defineProps<{
  domain: MonthReportDomain;
}>();
defineOptions({ name: "DispatchMonthReport" });
const meta = computed(() => monthReportMeta[props.domain]);
const groups = computed(() => groupsFor(props.domain));
const summary = computed(() => summaryItems[props.domain]);
const filters = reactive<{
  months: [string, string] | null;
  userId: string;
}>({ months: [currentMonth(), currentMonth()], userId: "" });
const users = ref<ReportUser[]>([]);
const userError = ref("");
const data = ref<MonthReportData | null>(null);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const downloading = ref(false);
const applied = ref<{
  startTime?: string;
  endTime?: string;
}>({});
let seq = 0;
let ctl: AbortController | null = null;
const selectedUser = computed(() =>
  users.value.find(user => user.id === filters.userId)
);
function buildQuery(): MonthReportQuery {
  return {
    ...monthWindow(filters.months),
    userId: filters.userId || undefined,
    userName: filters.userId ? selectedUser.value?.realName : undefined
  };
}
const periodLabel = computed(() => {
  const { startTime, endTime } = applied.value;
  if (!startTime || !endTime) return "全部数据（未限定周期）";
  return `${startTime} 0 点之后 至 ${endTime} 0 点之前`;
});
const counts = computed(() => data.value?.counts ?? {});
function countOf(key: string): number {
  return counts.value[key] ?? 0;
}
async function load() {
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  view.value = loadingView();
  const query = buildQuery();
  const outcome =
    props.domain === "repair"
      ? await repairMonthReport(query, ctl.signal)
      : await stopWaterMonthReport(query, ctl.signal);
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    data.value = null;
    view.value = toStateView(outcome);
    return;
  }
  data.value = outcome.data;
  applied.value = { startTime: query.startTime, endTime: query.endTime };
  view.value = toStateView(outcome);
}
function search() {
  void load();
}
async function exportXls() {
  if (downloading.value) return;
  downloading.value = true;
  const query = buildQuery();
  const outcome =
    props.domain === "repair"
      ? await repairMonthDownload(query)
      : await stopWaterMonthDownload(query);
  downloading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  saveBlob(outcome.data.blob, outcome.data.filename);
  ElMessage.success(`已导出 ${outcome.data.filename}`);
}
onMounted(async () => {
  const outcome = await reportUsers();
  if (isFailure(outcome)) userError.value = outcome.message;
  else users.value = outcome.data;
  void load();
});
defineExpose({ countKeys: () => countKeysFor(props.domain) });
</script>

<template>
  <div class="month-report">
    <el-alert :closable="false" class="month-report__caveat" type="info">
      <template #title> {{ meta.title }}｜{{ meta.subtitle }} </template>
      <p class="month-report__legacy">
        三个筛选可任意组合，都不选则统计全部。表中「报告人」显示查询时填的值，
        导出文件里是真实姓名。
      </p>
    </el-alert>

    <div class="month-report__bar">
      <el-date-picker
        v-model="filters.months"
        end-placeholder="结束月"
        range-separator="至"
        start-placeholder="开始月"
        type="monthrange"
        value-format="YYYY-MM"
        style="width: 260px"
      />
      <el-select
        v-model="filters.userId"
        clearable
        filterable
        placeholder="全部人员（不按报告人筛选）"
        style="width: 220px"
      >
        <el-option
          v-for="item in users"
          :key="item.id"
          :label="item.realName || item.id"
          :value="item.id"
        />
      </el-select>
      <el-button :loading="loading" type="primary" @click="search"
        >查询</el-button
      >
      <el-button :loading="downloading" @click="exportXls">导出 xls</el-button>
      <span class="month-report__hint">
        {{
          userError
            ? `人员下拉取不到（${userError}），可留空查全部人员`
            : "月份区间按整月算：起始月 01 日至结束月次月 01 日（右端不含）"
        }}
      </span>
    </div>

    <L3State :view="view" min-height="260px" @retry="load">
      <div class="month-report__sheet">
        <header class="month-report__head">
          <h3>{{ meta.title }}</h3>
          <div class="month-report__meta">
            <span>报告周期：{{ periodLabel }}</span>
            <span>报告人：{{ data?.reportUser || "全部人员" }}</span>
            <span>报告日期：{{ data?.reportDate || "—" }}</span>
          </div>
        </header>

        <section class="month-report__summary">
          <div
            v-for="item in summary"
            :key="item.key"
            class="month-report__summary-item"
          >
            <span class="month-report__label">{{ item.label }}</span>
            <strong class="month-report__total">{{ countOf(item.key) }}</strong>
          </div>
        </section>

        <section
          v-for="group in groups"
          :key="group.title"
          class="month-report__group"
        >
          <h4>
            {{ group.title }}
            <small v-if="group.hint">{{ group.hint }}</small>
          </h4>
          <div class="month-report__grid">
            <div
              v-for="item in group.items"
              :key="item.key"
              class="month-report__cell"
            >
              <span class="month-report__label">{{ item.label }}</span>
              <strong class="month-report__value">{{
                countOf(item.key)
              }}</strong>
            </div>
          </div>
        </section>

        <p class="month-report__hint">
          一张单可能同时含多个管径或管材，按「包含该档」计数，所以各档之和可能大于总单数。
          导出与查询结果一致。
        </p>
      </div>
    </L3State>
  </div>
</template>

<style scoped lang="scss">
.month-report {
  padding: 12px 16px;
}

.month-report__caveat {
  margin-bottom: 12px;
}

.month-report__legacy,
.month-report__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin: 4px 0;
}

.month-report__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.month-report__sheet {
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 16px 18px;
}

.month-report__head {
  border-bottom: 1px solid var(--el-border-color-lighter);
  margin-bottom: 14px;
  padding-bottom: 10px;

  h3 {
    margin: 0 0 8px;
    text-align: center;
  }
}

.month-report__meta {
  color: var(--el-text-color-regular);
  display: flex;
  flex-wrap: wrap;
  font-size: 13px;
  gap: 24px;
}

.month-report__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.month-report__summary-item {
  background: var(--el-fill-color-light);
  border-radius: 4px;
  display: flex;
  flex: 1 1 180px;
  flex-direction: column;
  gap: 6px;
  padding: 10px 14px;
}

.month-report__group {
  margin-bottom: 16px;

  h4 {
    font-size: 14px;
    margin: 0 0 8px;

    small {
      color: var(--el-text-color-secondary);
      font-weight: 400;
      margin-left: 8px;
    }
  }
}

.month-report__grid {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
}

.month-report__cell {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px;
}

.month-report__label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.month-report__value {
  color: var(--el-color-primary);
  font-size: 16px;
}

.month-report__total {
  color: var(--el-color-danger);
  font-size: 22px;
}
</style>
