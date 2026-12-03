<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import QueryResultFold from "./QueryResultFold.vue";
const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    code?: string;
    meta?: string;
    variant?: string;
    width?: number;
    resultCount?: number | null;
    resultLabel?: string;
    resultUnit?: string;
    resultSummary?: string;
    resultIdle?: string;
    resultEmpty?: string;
  }>(),
  {
    code: "",
    meta: "",
    variant: "query-drawer",
    width: 540,
    resultCount: null,
    resultLabel: "查询结果",
    resultUnit: "",
    resultSummary: "",
    resultIdle: "",
    resultEmpty: ""
  }
);
const emit = defineEmits<{
  (e: "update:open", next: boolean): void;
}>();
function close(): void {
  emit("update:open", false);
}
function onKeydown(event: KeyboardEvent): void {
  if (!props.open || event.key !== "Escape") return;
  event.stopPropagation();
  close();
}
onMounted(() => document.addEventListener("keydown", onKeydown, true));
onBeforeUnmount(() => document.removeEventListener("keydown", onKeydown, true));
</script>

<template>
  <Transition name="query-drawer">
    <aside
      v-if="open"
      class="query-drawer"
      :class="variant"
      :style="{ width: `${width}px` }"
      role="dialog"
      aria-modal="false"
      :aria-label="title"
    >
      <header class="query-drawer__head">
        <span v-if="code" class="query-drawer__code">{{ code }}</span>
        <h2>{{ title }}</h2>
        <span class="query-drawer__meta">{{ meta }}</span>
        <button
          type="button"
          class="query-drawer__close"
          title="关闭（Esc）"
          aria-label="关闭"
          @click="close"
        >
          ✕
        </button>
      </header>

      <div class="query-drawer__form">
        <slot name="form" />
      </div>

      <div class="query-drawer__result">
        <QueryResultFold
          :count="resultCount"
          :label="resultLabel"
          :unit="resultUnit"
          :summary="resultSummary"
          :idle="resultIdle"
          :empty="resultEmpty"
        >
          <slot />
        </QueryResultFold>
      </div>
    </aside>
  </Transition>
</template>

<style scoped lang="scss">
.query-drawer {
  position: absolute;
  top: 56px;
  bottom: auto;
  left: 0;
  z-index: 6;
  display: flex;
  flex-direction: column;
  height: auto;
  max-height: calc(100% - 102px);
  max-width: calc(100vw - var(--dock) - 40px);
  overflow: hidden;
  color: var(--ink);
  background: var(--panel);
  border-right: 1px solid var(--line);
  border-radius: 0 12px 12px 0;
  box-shadow: 12px 0 32px rgb(0 0 0 / 38%);
  backdrop-filter: blur(8px);

  &__head {
    display: flex;
    flex: none;
    gap: 8px;
    align-items: center;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);

    h2 {
      margin: 0;
      font-size: var(--fs-title);
      font-weight: 600;
      white-space: nowrap;
    }
  }

  &__code {
    flex: none;
    padding: 1px 5px;
    font-size: var(--fs-code);
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 4px;
  }

  &__meta {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: var(--fs-meta);
    color: var(--muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__close {
    flex: none;
    width: 24px;
    height: 24px;
    color: var(--muted);
    font-size: var(--fs-body);
    line-height: 1;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 16%);
      border-color: var(--line);
    }
  }

  &__form {
    flex: none;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
  }

  &__result {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }
}

.query-drawer-enter-active,
.query-drawer-leave-active {
  transition:
    transform 0.18s ease,
    opacity 0.18s ease;
}

.query-drawer-enter-from,
.query-drawer-leave-to {
  opacity: 0;
  transform: translateX(-16px);
}
</style>
