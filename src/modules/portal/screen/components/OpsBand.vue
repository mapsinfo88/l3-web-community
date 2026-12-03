<script setup lang="ts">
import { computed, ref } from "vue";
import type { RawYunYing } from "@/api/monitor";
import {
  YUNYING_PAIRS,
  YUNYING_SINGLES,
  YUNYING_STRUCTURAL_NULL_KEYS,
  formatYunyingValue,
  type YunyingKey
} from "../../yunyingMetrics";
import type { BlockView } from "../useOverviewData";
defineOptions({ name: "OpsBand" });
const props = defineProps<{
  row: RawYunYing | null;
  block: BlockView;
  asOfOps: string | null;
  refreshError: string;
}>();
const emit = defineEmits<{
  (e: "detail"): void;
  (e: "toggle"): void;
}>();
const expanded = ref(true);
function toggleExpanded() {
  expanded.value = !expanded.value;
  emit("toggle");
}
interface Row {
  key: YunyingKey;
  label: string;
  structural: boolean;
  text: string;
  hasValue: boolean;
}
const rows = computed<Row[]>(() => {
  const raw = (props.row ?? {}) as RawYunYing;
  const columns: Array<{
    key: YunyingKey;
    label: string;
  }> = [
    ...YUNYING_SINGLES.map(column => ({
      key: column.key,
      label: column.label
    })),
    ...YUNYING_PAIRS.flatMap(group =>
      group.columns.map(column => ({
        key: column.key,
        label: `${group.label}·${column.label}`
      }))
    )
  ];
  const structuralKeys = new Set<YunyingKey>(YUNYING_STRUCTURAL_NULL_KEYS);
  return columns.map(column => {
    const structural = structuralKeys.has(column.key);
    const value = raw[column.key];
    const hasValue =
      !structural &&
      value !== null &&
      value !== undefined &&
      Number.isFinite(value);
    return {
      ...column,
      structural,
      hasValue,
      text: structural
        ? "未接入"
        : formatYunyingValue(value as number | null | undefined)
    };
  });
});
const singles = computed(() => rows.value.slice(0, 3));
const liveCount = computed(() => rows.value.filter(row => row.hasValue).length);
const errorText = computed(() =>
  !props.row && props.block.state === "error"
    ? props.block.message || "运营指标不可用"
    : ""
);
function cellClass(row: Row): string {
  return row.structural ? "v res" : row.hasValue ? "v" : "v na";
}
</script>

<template>
  <aside class="ov-ops" aria-label="水厂运营状态">
    <button
      class="hd"
      type="button"
      :aria-expanded="expanded"
      :aria-label="expanded ? '收起水厂运营状态' : '展开水厂运营状态'"
      @click="toggleExpanded"
    >
      <span class="t">水厂运营状态</span>
      <span class="n">{{ liveCount }} 有值 / {{ rows.length }} 格</span>
      <i>{{ expanded ? "▴" : "▾" }}</i>
    </button>

    <div v-if="errorText" class="bd">
      <p class="err">{{ errorText }}</p>
    </div>

    <div v-else class="bd">
      <div class="op3">
        <div v-for="row in singles" :key="row.key">
          <span :title="row.label">{{ row.label }}</span>
          <b v-if="row.structural" class="none">未接入</b>
          <b v-else :class="{ none: !row.hasValue }">{{ row.text }}</b>
        </div>
      </div>

      <dl v-if="expanded" class="opgrid">
        <div v-for="row in rows" :key="row.key" class="opr">
          <dt class="l" :title="row.label">{{ row.label }}</dt>
          <dd :class="cellClass(row)">
            {{ row.text }}
          </dd>
        </div>
      </dl>
    </div>

    <div class="asof">
      运营指标 as-of {{ asOfOps || "—" }} · 刷新 125 s
      <button
        type="button"
        style="color: var(--ov-cy); font-size: 9.5px; margin-left: 6px"
        @click="emit('detail')"
      >
        逐格状态
      </button>
      <div v-if="refreshError" class="err">{{ refreshError }}</div>
    </div>
  </aside>
</template>
