<script setup lang="ts">
import L3State from "@/components/L3State";
import { showValue } from "@/shared/workbench/display";
import type { StateView } from "@/api/adapters/uiState";
defineProps<{
  view: StateView;
  timeline: {
    processId: string | null;
    nodes: Record<string, unknown>[];
  };
}>();
</script>

<template>
  <p class="wb-note">未进入流程的计划没有办理记录。</p>
  <L3State :view="view" min-height="120px">
    <el-table :data="timeline.nodes" border size="small">
      <el-table-column label="节点" min-width="130" prop="name">
        <template #default="{ row }">{{ showValue(row.name) }}</template>
      </el-table-column>
      <el-table-column label="定义键" min-width="130" prop="taskDefKey">
        <template #default="{ row }">{{ showValue(row.taskDefKey) }}</template>
      </el-table-column>
      <el-table-column label="办理人" min-width="110" prop="assignee">
        <template #default="{ row }">{{ showValue(row.assignee) }}</template>
      </el-table-column>
      <el-table-column label="开始" min-width="160" prop="startTime">
        <template #default="{ row }">{{ showValue(row.startTime) }}</template>
      </el-table-column>
      <el-table-column label="结束" min-width="160" prop="endTime">
        <template #default="{ row }">{{ showValue(row.endTime) }}</template>
      </el-table-column>
    </el-table>
  </L3State>
</template>
