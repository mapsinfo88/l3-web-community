<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import {
  foldOpenInitially,
  foldOpenOnCountChange
} from "@/modules/query/shared/fold";
const props = withDefaults(
  defineProps<{
    count?: number | null;
    label?: string;
    unit?: string;
    summary?: string;
    idle?: string;
    empty?: string;
  }>(),
  {
    count: null,
    label: "查询结果",
    unit: "",
    summary: "",
    idle: "",
    empty: ""
  }
);
const open = ref(foldOpenInitially(props.count));
watch(
  () => props.count,
  (next, prev) => {
    open.value = foldOpenOnCountChange(open.value, prev, next);
  }
);
const root = ref<HTMLElement | null>(null);
const bodyMax = ref(0);
function measure(): void {
  const el = root.value;
  if (!el) return;
  const head = el.querySelector<HTMLElement>(".query-fold__head");
  const top = el.getBoundingClientRect().top;
  const available = window.innerHeight - top - 46 - (head?.offsetHeight ?? 0);
  bodyMax.value = Math.max(120, Math.floor(available));
}
function remeasure(): void {
  void nextTick(measure);
}
watch(open, remeasure);
onMounted(() => {
  measure();
  window.addEventListener("resize", measure);
});
onBeforeUnmount(() => window.removeEventListener("resize", measure));
const note = computed(() => {
  if (props.count === null) return props.idle;
  if (props.count === 0) return props.empty || "没有匹配的结果";
  return props.summary;
});
const shown = computed(() =>
  typeof props.count === "number" ? props.count.toLocaleString("zh-CN") : ""
);
const toggleText = computed(() => {
  if (props.count === null) return "";
  return open.value ? "收起" : "展开";
});
</script>

<template>
  <section ref="root" class="query-fold" :class="{ 'is-open': open }">
    <button
      type="button"
      class="query-fold__head"
      :aria-expanded="open"
      :title="note || label"
      @click="open = !open"
    >
      <i class="query-fold__caret" aria-hidden="true" />
      <span class="query-fold__label">{{ label }}</span>
      <span v-if="count !== null" class="query-fold__count">
        {{ shown }}<em v-if="unit">{{ unit }}</em>
      </span>
      <span class="query-fold__note">{{ note }}</span>
      <span v-if="toggleText" class="query-fold__sign">{{ toggleText }}</span>
    </button>

    <div
      v-if="open"
      class="query-fold__body"
      :style="bodyMax ? { maxHeight: `${bodyMax}px` } : undefined"
    >
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
.query-fold {
  display: flex;
  flex: 0 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;

  &:not(.is-open) {
    flex: none;
  }

  &__head {
    display: flex;
    flex: none;
    gap: 6px;
    align-items: center;
    width: 100%;
    padding: 8px 12px;
    color: var(--ink);
    font-size: var(--fs-body);
    text-align: left;
    background: rgb(255 255 255 / 3%);
    border: 0;
    border-bottom: 1px solid var(--line);
    cursor: pointer;

    &:hover {
      background: rgb(77 127 255 / 12%);
    }
  }

  &__caret {
    flex: none;
    width: 0;
    height: 0;
    border-top: 4px solid transparent;
    border-bottom: 4px solid transparent;
    border-left: 5px solid var(--muted);
    transition: transform 0.16s ease;
  }

  &.is-open &__caret {
    transform: rotate(90deg);
  }

  &__label {
    flex: none;
    font-weight: 600;
  }

  &__count {
    flex: none;
    padding: 0 5px;
    font-size: var(--fs-text);
    color: #f0917f;
    background: rgb(214 93 71 / 14%);
    border-radius: 4px;

    em {
      margin-left: 1px;
      font-style: normal;
      font-size: var(--fs-code);
      color: var(--muted);
    }
  }

  &__note {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--muted);
    font-size: var(--fs-meta);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__sign {
    flex: none;
    color: var(--muted);
    font-size: var(--fs-meta);
  }

  &__body {
    flex: 0 1 auto;
    min-height: 0;
    padding: 10px 12px 14px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
  }
}
</style>
