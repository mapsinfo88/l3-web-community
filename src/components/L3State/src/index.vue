<script setup lang="ts">
import { computed } from "vue";
import type { StateView } from "@/api/adapters/uiState";
defineOptions({ name: "L3State" });
const props = withDefaults(
  defineProps<{
    view: StateView;
    minHeight?: string;
    showSlotOnEmpty?: boolean;
  }>(),
  { minHeight: "240px", showSlotOnEmpty: false }
);
const emit = defineEmits<{
  retry: [];
}>();
defineSlots<{
  default?: () => any;
}>();
const silent = computed(() => props.view.state === "canceled");
const isReady = computed(
  () =>
    props.view.state === "ready" ||
    silent.value ||
    (props.view.state === "empty" && props.showSlotOnEmpty)
);
const showRetry = computed(() => props.view.retryable);
const panelRole = computed(() =>
  props.view.state === "error" ||
  props.view.state === "denied" ||
  props.view.state === "auth"
    ? "alert"
    : "status"
);
</script>

<template>
  <div v-if="isReady" class="l3-state__content">
    <slot />
  </div>
  <div
    v-else
    class="l3-state"
    :class="`is-${view.state}`"
    :style="{ minHeight }"
    :role="panelRole"
    :aria-busy="view.state === 'loading' ? 'true' : undefined"
  >
    <template v-if="view.state === 'loading'">
      <div class="l3-state__spinner" aria-hidden="true">
        <span /><span /><span />
      </div>
      <p class="l3-state__text">加载中…</p>
    </template>
    <template v-else>
      <p class="l3-state__text">{{ view.message }}</p>
      <el-button v-if="showRetry" type="primary" plain @click="emit('retry')">
        重试
      </el-button>
    </template>
  </div>
</template>

<style scoped lang="scss">
.l3-state {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  text-align: center;

  &__text {
    max-width: 48ch;
    margin: 0;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  &.is-error .l3-state__text,
  &.is-denied .l3-state__text,
  &.is-auth .l3-state__text {
    font-weight: 600;
  }

  &__spinner {
    display: flex;
    gap: 6px;

    span {
      width: 10px;
      height: 10px;
      background: var(--el-color-primary);
      border-radius: 50%;
      animation: l3-state-bounce 1.2s infinite ease-in-out;

      &:nth-child(2) {
        animation-delay: 0.16s;
      }

      &:nth-child(3) {
        animation-delay: 0.32s;
      }
    }
  }
}

@keyframes l3-state-bounce {
  0%,
  80%,
  100% {
    opacity: 0.3;
    transform: scale(0.7);
  }

  40% {
    opacity: 1;
    transform: scale(1);
  }
}

@media (width <= 640px) {
  .l3-state {
    padding: 16px 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .l3-state__spinner span {
    animation: none;
  }
}
</style>
