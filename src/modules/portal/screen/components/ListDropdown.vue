<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { ListRow } from "../types";
defineOptions({ name: "ListDropdown" });
const props = defineProps<{
  title: string;
  note: string;
  rows: readonly ListRow[];
  searchable?: boolean;
  x: number;
  y: number;
  maxHeight: number;
  countText?: string;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "select", row: ListRow): void;
}>();
const keyword = ref("");
watch(
  () => props.title,
  () => {
    keyword.value = "";
  }
);
const visible = computed(() => {
  const key = keyword.value.trim().toLowerCase();
  if (!key) return props.rows;
  return props.rows.filter(row =>
    `${row.label} ${row.value} ${row.note}`.toLowerCase().includes(key)
  );
});
</script>

<template>
  <div
    class="ov-drop"
    role="dialog"
    :aria-label="title"
    :style="{
      left: `${x}px`,
      top: `${y}px`,
      maxHeight: `${maxHeight}px`
    }"
  >
    <h4>
      {{ title }}
      <span class="sp" />
      <span class="n">{{ countText || `${rows.length} 条` }}</span>
      <button
        class="x"
        type="button"
        aria-label="关闭清单"
        @click="emit('close')"
      >
        ✕
      </button>
    </h4>

    <input
      v-if="searchable"
      v-model="keyword"
      class="search"
      type="search"
      placeholder="按名称 / code / 时刻搜索"
      aria-label="搜索清单"
    />

    <div v-if="visible.length === 0" class="none">没有匹配的行。</div>

    <button
      v-for="row in visible"
      :key="row.key"
      class="li"
      type="button"
      @click="emit('select', row)"
    >
      <span class="a" :title="row.label">{{ row.label }}</span>
      <span class="b" :class="row.tone">{{ row.value }}</span>
      <span v-if="row.stale" class="pill">陈旧</span>
      <span class="c" :title="row.note">{{ row.note }}</span>
    </button>

    <p v-if="note" class="note">{{ note }}</p>
  </div>
</template>
