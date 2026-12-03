<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import L3State from "@/components/L3State";
import {
  routingMonthReport,
  type RoutingMonthRow,
  type RoutingReportEvent
} from "@/api/routingReport";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  currentMonth,
  loadInspectors,
  monthColumns,
  show,
  type InspectorOption
} from "./config";
import RoutingEventTable from "./RoutingEventTable.vue";
defineOptions({ name: "RoutingMonthReport" });
const filters = reactive({ routingMan: "", month: currentMonth() });
const inspectors = ref<InspectorOption[]>([]);
const rows = ref<RoutingMonthRow[]>([]);
const events = ref<RoutingReportEvent[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
let seq = 0;
let ctl: AbortController | null = null;
async function load() {
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await routingMonthReport(
    {
      routingMan: filters.routingMan || undefined,
      month: filters.month || undefined
    },
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    events.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data.rows;
  events.value = outcome.data.events;
  listView.value = toStateView(outcome, rows.value.length === 0);
}
onMounted(async () => {
  inspectors.value = (await loadInspectors()).options;
  void load();
});
</script>

<template>
  <div class="routing-month-report l3-page l3-controls">
    <div class="routing-month-report__bar">
      <el-select
        v-model="filters.routingMan"
        clearable
        filterable
        placeholder="全部人员"
        style="width: 180px"
      >
        <el-option
          v-for="item in inspectors"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-date-picker
        v-model="filters.month"
        placeholder="统计月份"
        type="month"
        value-format="YYYYMM"
      />
      <el-button :loading="loading" type="primary" @click="load">
        查询
      </el-button>
    </div>

    <L3State
      :view="listView"
      min-height="200px"
      show-slot-on-empty
      @retry="load"
    >
      <el-table class="l3-table" :data="rows" border size="small">
        <el-table-column
          v-for="column in monthColumns"
          :key="column.key"
          :label="column.label"
          :prop="column.key"
          :width="column.width"
        >
          <template #default="{ row }">{{ show(row[column.key]) }}</template>
        </el-table-column>
      </el-table>
    </L3State>

    <RoutingEventTable :events="events" />
  </div>
</template>

<style scoped lang="scss">
.routing-month-report {
  padding: 12px 16px;
}

.routing-month-report__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
</style>
