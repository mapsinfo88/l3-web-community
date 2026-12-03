<script setup lang="ts">
import { computed } from "vue";
import {
  STAGE_META,
  STAGE_ORDER,
  canClose,
  closeBlockedReason,
  stageProgress,
  stageState,
  type StageState
} from "./workflow";
const props = withDefaults(
  defineProps<{
    state: unknown;
    showGuard?: boolean;
  }>(),
  { showGuard: true }
);
const STEP_TEXT: Record<StageState, string> = {
  done: "已完成",
  active: "进行中",
  pending: "待进入",
  blocked: "已阻塞"
};
const steps = computed(() =>
  STAGE_ORDER.map(stage => ({
    key: stage,
    label: STAGE_META[stage].label,
    status: stageState(props.state, stage)
  }))
);
const guardText = computed(() => {
  const progress = stageProgress(props.state);
  if (progress < 0 || progress >= STAGE_ORDER.length || canClose(props.state))
    return "";
  return closeBlockedReason(props.state);
});
</script>

<template>
  <div class="wb-flow" role="list" aria-label="工单状态流转">
    <span class="wb-flow__label">工单进度</span>
    <template v-for="(step, index) in steps" :key="step.key">
      <span
        class="wb-flow__step"
        :class="`is-${step.status}`"
        role="listitem"
        :data-stage="step.key"
      >
        {{ step.label }} · {{ STEP_TEXT[step.status] }}
      </span>
      <span v-if="index < steps.length - 1" class="wb-flow__arrow">›</span>
    </template>
    <span
      v-if="showGuard && guardText"
      class="wb-guard"
      data-role="close-guard"
    >
      {{ guardText }}
    </span>
  </div>
</template>
