<script setup lang="ts">
import { computed } from "vue";
import { statusMetaOf } from "./status-registry";
const props = defineProps<{
  domain: string;
  value: unknown;
  label?: string;
}>();
const meta = computed(() => statusMetaOf(props.domain, props.value));
const text = computed(() => props.label ?? meta.value.label);
</script>

<template>
  <el-tag :type="meta.tone" effect="light" size="small">{{ text }}</el-tag>
</template>
