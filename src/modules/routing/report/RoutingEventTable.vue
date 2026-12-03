<script setup lang="ts">
import type { RoutingReportEvent } from "@/api/routingReport";
import { eventColumns, show } from "./config";
defineOptions({ name: "RoutingEventTable" });
defineProps<{
  events: RoutingReportEvent[];
}>();
</script>

<template>
  <section class="routing-events">
    <el-table
      class="l3-table"
      :data="events"
      border
      empty-text="当日/当月无上报事件"
      size="small"
    >
      <el-table-column
        v-for="column in eventColumns"
        :key="column.key"
        :label="column.label"
        :prop="column.key"
        :width="column.width"
      >
        <template #default="{ row }">{{ show(row[column.key]) }}</template>
      </el-table-column>
    </el-table>
  </section>
</template>

<style scoped lang="scss">
.routing-events {
  border-top: 1px solid var(--el-border-color-lighter);
  margin-top: 16px;
  padding-top: 12px;
}
</style>
