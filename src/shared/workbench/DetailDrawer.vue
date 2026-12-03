<script setup lang="ts">
import type { StateView } from "@/api/adapters/uiState";
import L3State from "@/components/L3State";
withDefaults(
  defineProps<{
    modelValue: boolean;
    title: string;
    size?: string;
    view?: StateView;
    minHeight?: string;
  }>(),
  { size: "560px", view: undefined, minHeight: "140px" }
);
defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "retry"): void;
}>();
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    destroy-on-close
    :size="size"
    :title="title"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <slot name="extra" />
    <L3State
      v-if="view"
      :view="view"
      :min-height="minHeight"
      @retry="$emit('retry')"
    >
      <slot />
    </L3State>
    <slot v-else />
    <template v-if="$slots.footer" #footer>
      <div class="wb-drawer__foot">
        <slot name="footer" />
      </div>
    </template>
  </el-drawer>
</template>
