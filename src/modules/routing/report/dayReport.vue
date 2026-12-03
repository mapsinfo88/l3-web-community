<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import L3State from "@/components/L3State";
import {
  pointLabels,
  routingDayReport,
  type RoutingDayRow,
  type RoutingReportEvent
} from "@/api/routingReport";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  dayColumns,
  loadInspectors,
  show,
  todayDate,
  type InspectorOption
} from "./config";
import RoutingEventTable from "./RoutingEventTable.vue";
defineOptions({ name: "RoutingDayReport" });
const filters = reactive({ routingMan: "", date: todayDate() });
const inspectors = ref<InspectorOption[]>([]);
const rows = ref<RoutingDayRow[]>([]);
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
  const outcome = await routingDayReport(
    {
      routingMan: filters.routingMan || undefined,
      date: filters.date || undefined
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
  <div class="routing-day-report l3-page l3-controls">
    <div class="routing-day-report__bar">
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
        v-model="filters.date"
        placeholder="巡检日期"
        type="date"
        value-format="YYYY-MM-DD"
      />
      <el-button :loading="loading" type="primary" @click="load"
        >查询</el-button
      >
    </div>

    <L3State
      :view="listView"
      min-height="200px"
      show-slot-on-empty
      @retry="load"
    >
      <el-table class="l3-table" :data="rows" border size="small">
        <el-table-column
          v-for="column in dayColumns"
          :key="column.key"
          :label="column.label"
          :prop="column.key"
          :width="column.width"
        >
          <template #default="{ row }">{{ show(row[column.key]) }}</template>
        </el-table-column>
        <el-table-column label="巡检线路" min-width="220">
          <template #default="{ row }">
            <template v-if="row.points && row.points.length">
              <span class="routing-day-report__unchecked">
                未检：{{ pointLabels(row.points).unchecked || "—" }}
              </span>
              <span class="routing-day-report__checked">
                已检：{{ pointLabels(row.points).checked || "—" }}
              </span>
            </template>
            <template v-else>—</template>
          </template>
        </el-table-column>
      </el-table>
    </L3State>

    <RoutingEventTable :events="events" />
  </div>
</template>

<style scoped lang="scss">
.routing-day-report {
  padding: 12px 16px;
}

.routing-day-report__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.routing-day-report__checked {
  color: var(--el-color-success);
  display: block;
}

.routing-day-report__unchecked {
  color: var(--el-color-danger);
  display: block;
}
</style>
