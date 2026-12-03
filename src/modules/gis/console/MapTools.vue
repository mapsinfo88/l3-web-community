<script setup lang="ts">
import type { CursorMode, MeasureKind } from "@/modules/gis/workspace/modes";
import { MEASURE_ITEMS } from "@/modules/gis/workspace/modes";
const props = defineProps<{
  measure: MeasureKind | null;
  cursor: CursorMode;
  canClear: boolean;
}>();
const emit = defineEmits<{
  (e: "fit"): void;
  (e: "zoom", delta: number): void;
  (e: "cursor", next: CursorMode): void;
  (e: "measure", kind: MeasureKind): void;
  (e: "leave"): void;
  (e: "clear"): void;
}>();
const CURSOR_TOOLS = [
  {
    id: "pan" as CursorMode,
    label: "平移",
    hint: "平移：拖动地图浏览，点图不改变选中要素"
  },
  {
    id: "select" as CursorMode,
    label: "选择",
    hint: "选择：点图查看要素，退出量测与分析"
  }
] as const;
const VIEW_TOOLS = [
  { id: "fit", label: "全区", hint: "缩放到行政区全域" },
  { id: "zoom-in", label: "放大", hint: "放大一级" },
  { id: "zoom-out", label: "缩小", hint: "缩小一级" }
] as const;
const TOOL_ICONS: Record<string, string> = {
  fit:
    `<path d="M9.2 4.1H5.9A1.8 1.8 0 0 0 4.1 5.9v3.3"/>` +
    `<path d="M14.8 4.1h3.3a1.8 1.8 0 0 1 1.8 1.8v3.3"/>` +
    `<path d="M19.9 14.8v3.3a1.8 1.8 0 0 1-1.8 1.8h-3.3"/>` +
    `<path d="M9.2 19.9H5.9a1.8 1.8 0 0 1-1.8-1.8v-3.3"/>` +
    `<rect x="8.4" y="8.4" width="7.2" height="7.2" rx="1.2" stroke-dasharray="2 1.7" opacity="0.5"/>`,
  "zoom-in":
    `<circle cx="10.8" cy="10.8" r="6.4"/>` +
    `<path d="M15.6 15.6 20 20" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M7.9 10.8h5.8M10.8 7.9v5.8" stroke-width="1.5" stroke-linecap="round"/>`,
  "zoom-out":
    `<circle cx="10.8" cy="10.8" r="6.4"/>` +
    `<path d="M15.6 15.6 20 20" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M7.9 10.8h5.8" stroke-width="1.5" stroke-linecap="round"/>`,
  distance:
    `<circle cx="5.3" cy="18.3" r="2.1" fill="currentColor" stroke="none"/>` +
    `<circle cx="18.7" cy="5.7" r="2.1" fill="currentColor" stroke="none"/>` +
    `<path d="M6.9 16.7 17.1 7.3" stroke-dasharray="2.4 2.2"/>`,
  area:
    `<path d="M12 4.4 19.4 9.4l-2.7 9.2H7.3L4.6 9.4Z" fill="currentColor" opacity="0.2" stroke="none"/>` +
    `<path d="M12 4.4 19.4 9.4l-2.7 9.2H7.3L4.6 9.4Z"/>`,
  clearance:
    `<path d="M3.7 7.4h16.6" stroke-linecap="round"/>` +
    `<path d="M3.7 16.6h16.6" stroke-linecap="round" opacity="0.55"/>` +
    `<path d="M12 9.4v5.2" stroke-width="1.4"/>` +
    `<path d="M10.3 11 12 9.3l1.7 1.7M10.3 13 12 14.7l1.7-1.7" stroke-width="1.4"/>`,
  depth:
    `<path d="M12 3.3v9.9" stroke-linecap="round"/>` +
    `<path d="M8.5 9.7 12 13.2l3.5-3.5" stroke-linecap="round"/>` +
    `<path d="M4.7 16.7h14.6" opacity="0.55"/>` +
    `<path d="M7.5 20h9" opacity="0.3"/>`,
  pan:
    `<path d="M9.2 11.8V7.6a1.3 1.3 0 0 1 2.6 0v4.2"/>` +
    `<path d="M11.8 11.2V6a1.3 1.3 0 0 1 2.6 0v5.2"/>` +
    `<path d="M14.4 11.9V7.9a1.3 1.3 0 0 1 2.6 0v4"/>` +
    `<path d="M9.2 11.8v-0.9a1.2 1.2 0 0 0-2.4 0v5.3c0 3.1 2.2 5.2 5.3 5.2h1.5c2.6 0 4.5-2 4.5-4.8"/>`,
  clear:
    `<g transform="rotate(-45 12 12)">` +
    `<rect x="5.3" y="8.5" width="13.4" height="7" rx="2.1"/>` +
    `<path d="M11.3 8.5v7" opacity="0.65"/>` +
    `</g>`,
  select:
    `<path d="M6.2 3.6 18.6 12l-5.4 1.3-1.9 5.3Z" stroke-linejoin="round"/>` +
    `<path d="M12.4 13.6 17.2 19" stroke-width="1.5" stroke-linecap="round"/>`
};
function iconSvg(id: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" ` +
    `fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">` +
    `${TOOL_ICONS[id] ?? ""}</svg>`
  );
}
function runView(id: (typeof VIEW_TOOLS)[number]["id"]): void {
  if (id === "fit") emit("fit");
  else emit("zoom", id === "zoom-in" ? 1 : -1);
}
function toggleMeasure(kind: MeasureKind): void {
  if (props.measure === kind) emit("leave");
  else emit("measure", kind);
}
</script>

<template>
  <div class="gis-tools">
    <div class="gis-tools__bar" role="toolbar" aria-label="地图操作">
      <button
        v-for="tool in CURSOR_TOOLS"
        :key="tool.id"
        type="button"
        class="gis-tools__btn"
        :class="{ 'is-active': cursor === tool.id }"
        :data-label="tool.label"
        :aria-label="tool.hint"
        :aria-pressed="cursor === tool.id"
        @click="emit('cursor', tool.id)"
      >
        <span class="gis-tools__glyph" v-html="iconSvg(tool.id)" />
      </button>

      <span class="gis-tools__sep" aria-hidden="true" />

      <button
        v-for="tool in VIEW_TOOLS"
        :key="tool.id"
        type="button"
        class="gis-tools__btn"
        :data-label="tool.label"
        :aria-label="tool.hint"
        @click="runView(tool.id)"
      >
        <span class="gis-tools__glyph" v-html="iconSvg(tool.id)" />
      </button>

      <span class="gis-tools__sep" aria-hidden="true" />

      <button
        v-for="item in MEASURE_ITEMS"
        :key="item.kind"
        type="button"
        class="gis-tools__btn"
        :class="{ 'is-active': measure === item.kind }"
        :data-label="item.label"
        :aria-label="`${item.label}：${item.hint}`"
        :aria-pressed="measure === item.kind"
        :disabled="!item.delivered"
        @click="toggleMeasure(item.kind)"
      >
        <span class="gis-tools__glyph" v-html="iconSvg(item.kind)" />
      </button>

      <span class="gis-tools__sep" aria-hidden="true" />

      <button
        type="button"
        class="gis-tools__btn is-clear"
        data-label="清屏"
        aria-label="清屏：撤掉模式、量测读数、分析结果与选中高亮"
        :disabled="!canClear"
        @click="emit('clear')"
      >
        <span class="gis-tools__glyph" v-html="iconSvg('clear')" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.gis-tools {
  position: absolute;
  left: 12px;
  bottom: 44px;
  z-index: 2;
  pointer-events: none;

  &__bar {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    box-shadow: 0 10px 24px rgb(0 0 0 / 34%);
    backdrop-filter: blur(6px);
    pointer-events: auto;
  }

  &__btn {
    position: relative;
    width: 36px;
    height: 30px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    transition:
      color 0.15s ease,
      background 0.15s ease;

    &:hover:not(:disabled) {
      color: var(--ink);
      background: rgb(77 127 255 / 14%);
    }

    &:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    &.is-active {
      color: #fff;
      background: var(--accent);
    }

    &.is-active::before {
      content: "";
      position: absolute;
      inset: -1px;
      border-radius: inherit;
      box-shadow: 0 0 0 1px rgb(77 127 255 / 55%);
    }

    &::after {
      content: attr(data-label);
      position: absolute;
      bottom: calc(100% + 7px);
      left: 50%;
      transform: translateX(-50%) translateY(2px);
      padding: 3px 7px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: rgb(10 15 26 / 96%);
      color: var(--ink);
      font-size: 11px;
      line-height: 1.4;
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transition:
        opacity 0.14s ease,
        transform 0.14s ease;
    }

    &:hover::after,
    &:focus-visible::after {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
  }

  &__glyph {
    display: inline-flex;

    :deep(svg) {
      width: 18px;
      height: 18px;
      display: block;
    }
  }

  &__sep {
    width: 1px;
    height: 16px;
    margin: 0 3px;
    background: var(--line);
  }
}
</style>
