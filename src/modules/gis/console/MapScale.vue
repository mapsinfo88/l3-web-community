<script setup lang="ts">
defineProps<{
  scale: {
    text: string;
    width: number;
  };
}>();
</script>

<template>
  <div class="gis-scale" aria-label="比例尺">
    <span class="gis-scale__bar" :style="{ width: `${scale.width}px` }" />
    <span class="gis-scale__text">{{ scale.text }}</span>
  </div>
</template>

<style scoped lang="scss">
.gis-scale {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  backdrop-filter: blur(6px);
  font-size: 11px;
  color: var(--muted);

  &__bar {
    position: relative;
    height: 0;
    border-bottom: 2px solid var(--ink);
    flex: none;

    &::before,
    &::after {
      content: "";
      position: absolute;
      bottom: 0;
      width: 1px;
      height: 6px;
      background: var(--ink);
    }

    &::before {
      left: 0;
    }

    &::after {
      right: 0;
    }
  }

  &__text {
    white-space: nowrap;
  }
}
</style>
