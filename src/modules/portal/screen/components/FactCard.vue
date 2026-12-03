<script setup lang="ts">
import { computed } from "vue";
import type { FactTarget } from "../types";
defineOptions({ name: "FactCard" });
const props = defineProps<{
  fact: FactTarget | null;
  pos?: {
    x: number;
    y: number;
  } | null;
}>();
const emit = defineEmits<{
  (e: "close"): void;
}>();
const posStyle = computed(() =>
  props.pos ? { left: `${props.pos.x}px`, top: `${props.pos.y}px` } : undefined
);
</script>

<template>
  <aside
    v-if="fact"
    class="ov-card"
    role="region"
    :aria-label="fact.title"
    :style="posStyle"
  >
    <button
      class="x"
      type="button"
      aria-label="关闭事实卡"
      @click="emit('close')"
    >
      ✕
    </button>
    <h5>{{ fact.title }}</h5>
    <p v-if="fact.subtitle" class="sub">{{ fact.subtitle }}</p>
    <table>
      <tbody>
        <tr v-for="(row, index) in fact.rows" :key="`${row.label}-${index}`">
          <td>{{ row.label }}</td>
          <td>
            <b>{{ row.value }}</b>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="fact.warning" class="warn">{{ fact.warning }}</p>
  </aside>
</template>
