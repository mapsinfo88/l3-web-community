<script setup lang="ts">
import { computed } from "vue";
import type { GisLayerSpec } from "@/shared/gis/spec/layerManifest";
import type { BasemapGroup } from "@/shared/gis/layers/basemapProgress";
const props = defineProps<{
  layers: readonly GisLayerSpec[];
  visible: Record<string, boolean>;
  basemapNote: string;
  basemapBar: {
    group: BasemapGroup;
    ratio: number;
    text: string;
  } | null;
}>();
const emit = defineEmits<{
  (e: "toggle", layerId: string, next: boolean): void;
}>();
const groups = computed(() => {
  const order: GisLayerSpec["group"][] = ["底图", "管网", "监测"];
  return order
    .map(group => ({
      group,
      items: props.layers.filter(layer => layer.group === group)
    }))
    .filter(entry => entry.items.length > 0);
});
const GROUP_TONE: Record<GisLayerSpec["group"], string> = {
  底图: "#8098c0",
  管网: "#5b8dff",
  监测: "#b07bff"
};
const LAYER_ICONS: Record<string, string> = {
  district: `<path d="M3.8 8.2 9 4.4l6 2.9 5.2-2.1v12.6L15 20l-6-2.9-5.2 2.1Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-dasharray="3 2.1"/>`,
  pipes: `<path d="M4 15.8h5.1L13.3 8H20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
  points:
    `<circle cx="12" cy="12" r="3.4" fill="currentColor"/>` +
    `<circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.5"/>`,
  devices:
    `<circle cx="12" cy="13.8" r="2.3" fill="currentColor"/>` +
    `<path d="M8.5 9.8a5.2 5.2 0 0 1 7 0M5.9 7a9 9 0 0 1 12.2 0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.78"/>`,
  "basemap-district-scale":
    `<rect x="3.8" y="4.6" width="16.4" height="14.8" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/>` +
    `<path d="M9.3 4.6v14.8M14.7 4.6v14.8M3.8 9.6h16.4M3.8 14.4h16.4" stroke="currentColor" stroke-width="1" opacity="0.5"/>`,
  "basemap-pilot-tile":
    `<circle cx="10.8" cy="10.8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.7"/>` +
    `<path d="M15.4 15.4 20.2 20.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>` +
    `<path d="M8 10.8h5.6M10.8 8v5.6" stroke="currentColor" stroke-width="1.2" opacity="0.7"/>`
};
const FALLBACK_ICON = `<rect x="5" y="5" width="14" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
function layerIconSvg(id: string): string {
  const body = LAYER_ICONS[id] ?? FALLBACK_ICON;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16">${body}</svg>`;
}
function toneOf(group: GisLayerSpec["group"]): string {
  return GROUP_TONE[group];
}
function onToggle(layerId: string, current: boolean | undefined): void {
  emit("toggle", layerId, !current);
}
</script>

<template>
  <section id="gis-layer-body" class="gis-layer-panel" aria-label="图层控制">
    <div v-for="entry in groups" :key="entry.group" class="layergroup">
      <ul class="layers">
        <li v-for="layer in entry.items" :key="layer.id" class="layers__item">
          <button
            type="button"
            class="layers__btn"
            role="switch"
            :aria-checked="!!visible[layer.id]"
            :aria-label="layer.title"
            :title="layer.coverage"
            :disabled="!!layer.pending"
            :class="{ 'is-on': !!visible[layer.id] }"
            @click="onToggle(layer.id, visible[layer.id])"
          >
            <span
              class="layers__icon"
              aria-hidden="true"
              :style="{ color: toneOf(entry.group) }"
              v-html="layerIconSvg(layer.id)"
            />
            <span class="layers__label">{{ layer.title }}</span>
            <span class="layers__sw" aria-hidden="true"><i /></span>
          </button>

          <p v-if="layer.pending" class="layers__pending">
            未开放：{{ layer.pending.reason }}
          </p>
        </li>
      </ul>
    </div>

    <div
      v-if="basemapBar"
      class="basemap-progress"
      role="status"
      aria-live="polite"
    >
      <div class="basemap-progress__track">
        <div
          class="basemap-progress__fill"
          :style="{ width: `${Math.round(basemapBar.ratio * 100)}%` }"
        />
      </div>
      <span class="basemap-progress__text">{{ basemapBar.text }}</span>
    </div>
  </section>
</template>

<style scoped lang="scss">
.gis-layer-panel {
  padding: 2px 4px;
  font-size: 12px;
  color: var(--ink);

  scrollbar-width: thin;
  scrollbar-color: var(--line) transparent;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 2px;
    background: var(--line);
  }
}

.layergroup + .layergroup {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid rgb(38 54 92 / 70%);
}

.layergroup__title {
  margin: 0 0 4px 30px;
  color: var(--muted);
  font-size: 11px;
}

.layergroup__basemap {
  margin: 8px 0 0;
  padding: 0 6px;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.6;
}

.basemap-progress {
  margin: 6px 6px 2px;

  &__track {
    height: 4px;
    border-radius: 2px;
    background: #1c2740;
    overflow: hidden;
  }

  &__fill {
    height: 100%;
    background: #4d7fff;
    transition: width 0.2s ease;
  }

  &__text {
    display: block;
    margin-top: 4px;
    color: var(--muted);
    font-size: 11px;
  }
}

.layers {
  margin: 0;
  padding: 0;
  list-style: none;

  &__item + &__item {
    margin-top: 1px;
  }

  &__btn {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 7px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.15s ease;

    &:hover:not(:disabled) {
      background: rgb(77 127 255 / 10%);
    }

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  &__icon {
    width: 16px;
    height: 16px;
    flex: none;
    display: inline-flex;
    opacity: 0.9;

    :deep(svg) {
      width: 16px;
      height: 16px;
      display: block;
    }
  }

  &__label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 12px;
    line-height: 16px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__sw {
    position: relative;
    width: 26px;
    height: 14px;
    flex: none;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: #1c2740;
    transition:
      background 0.18s ease,
      border-color 0.18s ease;

    i {
      position: absolute;
      top: 1px;
      left: 1px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #66768f;
      transition:
        transform 0.18s ease,
        background 0.18s ease;
    }
  }

  &__btn.is-on &__sw {
    border-color: var(--accent);
    background: rgb(77 127 255 / 30%);

    i {
      transform: translateX(12px);
      background: #a8c4ff;
    }
  }

  &__note {
    margin: 2px 0 0 30px;
    font-size: 11px;
    line-height: 1.5;
    color: var(--muted);
  }

  &__pending {
    margin: 2px 0 0 30px;
    font-size: 11px;
    line-height: 1.5;
    color: #d9a441;
  }
}
</style>
