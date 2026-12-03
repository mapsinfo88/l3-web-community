<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from "vue";
import type { ElementSummary } from "./summary";
const props = defineProps<{
  summary: ElementSummary | null;
  title: string;
  x: number;
  y: number;
  bounds: {
    width: number;
    height: number;
  };
}>();
const emit = defineEmits<{
  (e: "close"): void;
}>();
const root = ref<HTMLElement | null>(null);
const pos = ref({ left: 0, top: 0 });
const GAP = 14;
const EDGE = 8;
function place(): void {
  const el = root.value;
  if (!el) return;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const maxW = props.bounds.width || window.innerWidth;
  const maxH = props.bounds.height || window.innerHeight;
  let left = props.x + GAP;
  let top = props.y + GAP;
  if (left + w > maxW - EDGE) left = props.x - w - GAP;
  if (top + h > maxH - EDGE) top = maxH - h - EDGE;
  pos.value = {
    left: Math.max(EDGE, left),
    top: Math.max(EDGE, top)
  };
}
watch(
  () => [
    props.summary,
    props.x,
    props.y,
    props.bounds.width,
    props.bounds.height
  ],
  () => void nextTick(place),
  { immediate: true }
);
onMounted(place);
</script>

<template>
  <div
    v-if="summary"
    ref="root"
    class="gis-summary-card"
    data-summary-card
    role="dialog"
    aria-label="要素摘要"
    :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
  >
    <div class="gis-summary-card__head">
      <span class="gis-summary-card__kind">{{ summary.kind }}</span>
      <strong :title="summary.kind + ' ' + title">{{ title }}</strong>
      <button
        type="button"
        class="gis-summary-card__close"
        aria-label="关闭摘要卡片"
        @click="emit('close')"
      >
        ×
      </button>
    </div>

    <p class="gis-summary-card__headline">{{ summary.headline }}</p>

    <dl class="gis-summary-card__fields">
      <div
        v-for="field in summary.fields"
        :key="field.label"
        class="gis-summary-card__row"
      >
        <dt>{{ field.label }}</dt>
        <dd>{{ field.value }}</dd>
      </div>
    </dl>

    <ul v-if="summary.badges.length" class="gis-summary-card__badges">
      <li
        v-for="badge in summary.badges"
        :key="badge.text"
        :class="`is-${badge.level}`"
      >
        {{ badge.text }}
      </li>
    </ul>
    <p v-else class="gis-summary-card__clean">无缺采与可信度告警</p>

    <p class="gis-summary-card__foot">Esc 或点空白关闭 · 点 × 收起</p>
  </div>
</template>

<style scoped lang="scss">
.gis-summary-card {
  position: absolute;
  z-index: 6;
  width: 286px;
  max-height: min(330px, calc(100vh - 120px));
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

  &__kind {
    flex: none;
    padding: 1px 6px;
    color: var(--accent);
    font-size: var(--fs-code);
    border: 1px solid rgb(77 127 255 / 45%);
    border-radius: 999px;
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

  &__headline {
    margin: 8px 2px;
    color: #cfe0ff;
    font-size: var(--fs-body);
    font-weight: 600;
    line-height: 1.45;
  }

  &__fields {
    margin: 0 2px;
  }

  &__row {
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 2px 0;

    dt {
      flex: none;
      width: 76px;
      color: var(--muted);
      font-size: var(--fs-meta);
    }

    dd {
      flex: 1;
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }
  }

  &__badges {
    margin: 8px 2px 0;
    padding: 0;
    list-style: none;

    li {
      padding: 3px 0 3px 8px;
      font-size: var(--fs-meta);
      line-height: 1.5;
      border-left: 2px solid var(--line);

      &.is-warn {
        color: #e6c07a;
        border-left-color: #d9a441;
      }

      &.is-muted {
        color: var(--muted);
      }
    }
  }

  &__clean {
    margin: 8px 2px 0;
    color: var(--muted);
    font-size: var(--fs-meta);
  }

  &__foot {
    margin: 8px 2px 0;
    padding-top: 7px;
    color: var(--muted);
    font-size: var(--fs-meta);
    border-top: 1px solid var(--line);
  }
}
</style>
