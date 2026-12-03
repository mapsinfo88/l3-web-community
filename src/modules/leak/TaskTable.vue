<script setup lang="ts">
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import type { StateView } from "@/api/adapters/uiState";
import { LEAK_TASK_SEND_DOMAIN } from "./status";
import type { LeakTaskItem } from "./types";
const props = defineProps<{
  tasks: LeakTaskItem[];
  view: StateView;
  selectedTaskId?: string;
  emptyText?: string;
}>();
const emit = defineEmits<{
  select: [task: LeakTaskItem];
}>();
const show = (value: unknown): string =>
  value === null || value === undefined || value === "" ? "—" : String(value);
</script>

<template>
  <L3State :view="view" min-height="120px" show-slot-on-empty>
    <el-table
      class="wb-table l3-table"
      :data="tasks"
      :empty-text="emptyText || '暂无数据'"
      border
      highlight-current-row
      row-key="leakTaskId"
      size="small"
      :current-row-key="props.selectedTaskId || undefined"
      @row-click="row => emit('select', row)"
    >
      <el-table-column
        label="任务单号"
        min-width="230"
        prop="leakTaskId"
        show-overflow-tooltip
      />
      <el-table-column label="执行人" min-width="140">
        <template #default="{ row }">
          {{ show(row.leakManName) }}
          <span v-if="row.leakManId" class="task-table__id">{{
            row.leakManId
          }}</span>
        </template>
      </el-table-column>
      <el-table-column label="派工" min-width="80">
        <template #default="{ row }">
          <StatusTag :domain="LEAK_TASK_SEND_DOMAIN" :value="row.isSend" />
        </template>
      </el-table-column>
      <el-table-column label="任务状态" min-width="90" prop="taskStatus">
        <template #default="{ row }">{{ show(row.taskStatus) }}</template>
      </el-table-column>
      <el-table-column label="完成率" min-width="80" prop="finishRatie">
        <template #default="{ row }">{{ show(row.finishRatie) }}</template>
      </el-table-column>
      <el-table-column label="未完成率" min-width="90" prop="notFinishRatie">
        <template #default="{ row }">{{ show(row.notFinishRatie) }}</template>
      </el-table-column>
      <el-table-column label="创建" min-width="160" prop="createTime">
        <template #default="{ row }">{{ show(row.createTime) }}</template>
      </el-table-column>
      <el-table-column label="派工时间" min-width="160" prop="allotTime">
        <template #default="{ row }">{{ show(row.allotTime) }}</template>
      </el-table-column>
      <el-table-column label="完成时间" min-width="160" prop="finishTime">
        <template #default="{ row }">{{ show(row.finishTime) }}</template>
      </el-table-column>
    </el-table>
    <p class="task-table__note">
      任务状态取自字典显示名：未分配、未执行、已执行、已完成、已确认。
    </p>
  </L3State>
</template>

<style scoped lang="scss">
.task-table {
  &__id {
    display: block;
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  &__note {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>
