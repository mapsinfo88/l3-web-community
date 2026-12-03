<script setup lang="ts">
import { showValue } from "./display";
import StatusTag from "./StatusTag.vue";
defineProps<{
  row: Record<string, unknown>;
  labels?: Record<string, string>;
  statusKey?: string;
  statusDomain?: string;
}>();
</script>

<template>
  <el-descriptions :column="1" border size="small">
    <el-descriptions-item
      v-for="(value, key) in row"
      :key="key"
      :label="labels?.[String(key)] ?? String(key)"
    >
      <StatusTag
        v-if="statusKey && String(key) === statusKey"
        :domain="statusDomain ?? ''"
        :value="value"
      />
      <span v-else>{{ showValue(value) }}</span>
    </el-descriptions-item>
  </el-descriptions>
</template>
