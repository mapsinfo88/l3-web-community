<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import { menuNotice } from "@/router/menu/source";

const visible = computed(() => menuNotice.visible && !!menuNotice.text);
const wrap = ref<HTMLElement | null>(null);
let observer: ResizeObserver | null = null;

function syncHeight() {
  const height = visible.value ? (wrap.value?.offsetHeight ?? 0) : 0;
  document.documentElement.style.setProperty("--menu-notice-h", `${height}px`);
}

onMounted(() => {
  syncHeight();
  observer = new ResizeObserver(syncHeight);
  if (wrap.value) observer.observe(wrap.value);
});
watch(visible, () => nextTick(syncHeight));
onBeforeUnmount(() => {
  observer?.disconnect();
  document.documentElement.style.setProperty("--menu-notice-h", "0px");
});
</script>

<template>
  <div v-if="visible" ref="wrap" class="menu-notice-wrap">
    <el-alert
      class="menu-notice"
      :type="menuNotice.level"
      :closable="false"
      show-icon
    >
      <template #title>{{ menuNotice.text }}</template>
    </el-alert>
  </div>
</template>

<style lang="scss" scoped>
.menu-notice {
  border-radius: 0;
}
</style>
