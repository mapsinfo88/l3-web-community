<script setup lang="ts">
import type { MeasureReadout } from "./measureSession";
const props = defineProps<{
  readout: MeasureReadout | null;
}>();
const emit = defineEmits<{
  (e: "close"): void;
}>();
</script>

<template>
  <div
    v-if="readout"
    class="gis-measure-card"
    data-measure-card
    role="status"
    aria-label="量测读数"
  >
    <div class="gis-measure-card__head">
      <strong :title="readout.title">{{ readout.title }}</strong>
      <button
        type="button"
        class="gis-measure-card__close"
        aria-label="结束量测并关闭读数"
        @click="emit('close')"
      >
        ×
      </button>
    </div>

    <dl class="gis-measure-card__lines">
      <div
        v-for="row in readout.lines"
        :key="row.label"
        class="gis-measure-card__row"
        :class="`is-${row.level}`"
      >
        <dt>{{ row.label }}</dt>
        <dd>{{ row.value }}</dd>
      </div>
    </dl>

    <p v-if="readout.pending" class="gis-measure-card__pending">
      {{ readout.pending }}
    </p>

    <p class="gis-measure-card__note">{{ readout.note }}</p>
  </div>
</template>

<style scoped lang="scss">
.gis-measure-card {
  position: absolute;
  bottom: 96px;
  left: 12px;
  z-index: 6;
  width: 300px;
  max-height: min(360px, calc(100vh - 160px));
  overflow-y: auto;
  padding: 8px 10px 10px;
  color: var(--ink);
  font-size: var(--fs-label);
  background: rgb(15 20 32 / 78%);
  border: 1px solid rgb(77 127 255 / 42%);
  border-radius: 12px;
  box-shadow: 0 14px 32px rgb(0 0 0 / 48%);
  backdrop-filter: blur(10px);
  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;

  &__head {
    display: flex;
    align-items: center;
    gap: 7px;
    padding-bottom: 7px;
    border-bottom: 1px solid var(--line);

    strong {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      font-size: var(--fs-body);
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  &__close {
    flex: none;
    width: 20px;
    height: 20px;
    padding: 0;
    color: var(--muted);
    font-size: 15px;
    line-height: 1;
    background: transparent;
    border: 0;
    border-radius: 5px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 16%);
    }

    &:focus-visible {
      outline: 1px solid var(--accent);
      outline-offset: 1px;
    }
  }

  &__lines {
    margin: 7px 2px 0;
  }

  &__row {
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 2px 0;

    dt {
      flex: none;
      width: 92px;
      color: var(--muted);
      font-size: var(--fs-meta);
    }

    dd {
      flex: 1;
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }

    &.is-warn dd {
      color: #e6c07a;
    }

    &.is-muted dd {
      color: var(--muted);
    }
  }

  &__pending {
    margin: 7px 2px 0;
    padding: 3px 0 3px 8px;
    color: #cfe0ff;
    font-size: var(--fs-meta);
    border-left: 2px solid var(--accent);
  }

  &__note {
    margin: 8px 2px 0;
    padding-top: 7px;
    color: var(--muted);
    font-size: var(--fs-meta);
    line-height: 1.5;
    border-top: 1px solid var(--line);
  }
}
</style>
