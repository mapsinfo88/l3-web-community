<script setup lang="ts">
import { computed, ref } from "vue";
import IconLocation from "~icons/ep/location";
import AreaMapDialog from "./AreaMapDialog.vue";
import { areaDisplay, scopeThumb, type ScopeLabels } from "./scope";
const props = defineProps<{
  area?: string | null;
  line?: string | null;
  mapScope?: string | null;
  labels: ScopeLabels;
}>();
const display = computed(() =>
  areaDisplay({
    area: props.area,
    line: props.line,
    mapScope: props.mapScope
  })
);
const thumb = computed(() => scopeThumb(props.mapScope));
const popRef = ref<{
  hide: () => void;
} | null>(null);
const setPopRef = (inst: unknown): void => {
  if (
    inst &&
    typeof (
      inst as {
        hide?: unknown;
      }
    ).hide === "function"
  ) {
    popRef.value = inst as {
      hide: () => void;
    };
  }
};
const mapVisible = ref(false);
function openMap() {
  popRef.value?.hide();
  mapVisible.value = true;
}
</script>

<template>
  <span class="plan-area__cell">
    <el-popover
      v-if="display.hasContent"
      :ref="setPopRef"
      :width="320"
      placement="left"
      popper-class="plan-area__popper"
      trigger="click"
    >
      <template #reference>
        <button
          class="plan-area__btn"
          :title="`点击查看${labels.column}（只读）`"
          type="button"
        >
          <el-icon class="plan-area__icon"><IconLocation /></el-icon>
          <span>{{ display.text }}</span>
        </button>
      </template>
      <div class="plan-area__pop">
        <svg
          v-if="thumb"
          class="plan-area__thumb"
          :width="thumb.width"
          :height="thumb.height"
          :viewBox="`0 0 ${thumb.width} ${thumb.height}`"
          role="img"
          :aria-label="labels.thumbAria"
        >
          <polygon
            v-if="thumb.polygon"
            :points="thumb.polygon"
            fill="var(--el-color-primary-light-8)"
            stroke="var(--el-color-primary)"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <polyline
            v-if="thumb.polyline"
            :points="thumb.polyline"
            fill="none"
            stroke="var(--el-color-warning)"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
          <circle
            v-for="(p, i) in thumb.lineEnds"
            :key="i"
            :cx="p.x"
            :cy="p.y"
            r="2.6"
            fill="var(--el-color-warning)"
            stroke="#fff"
            stroke-width="1"
          />
        </svg>
        <p>
          <span class="plan-area__k">{{ labels.areaKey }}</span>
          <span>{{ display.area || "—" }}</span>
        </p>
        <p>
          <span class="plan-area__k">{{ labels.lineKey }}</span>
          <span>{{ display.line || "—" }}</span>
        </p>
        <p>
          <span class="plan-area__k">地图范围</span>
          <span>{{ display.scopeSummary }}</span>
        </p>
        <el-button
          v-if="display.hasGeometry"
          class="plan-area__map-btn"
          plain
          size="small"
          type="primary"
          @click="openMap"
        >
          查看地图
        </el-button>
      </div>
    </el-popover>
    <span v-else class="plan-area__empty" :title="`未设置${labels.column}`">
      <el-icon><IconLocation /></el-icon>
    </span>

    <AreaMapDialog
      v-model:visible="mapVisible"
      readonly
      :labels="labels"
      :initial-area="area ?? ''"
      :initial-line="line ?? ''"
      :initial-scope="mapScope ?? ''"
    />
  </span>
</template>

<style lang="scss">
.plan-area__cell {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  max-width: 100%;
}

.plan-area__btn {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  max-width: 100%;
  padding: 0;
  font: inherit;
  color: var(--el-color-primary);
  cursor: pointer;
  background: none;
  border: 0;
  border-bottom: 1px dashed transparent;

  &:hover {
    border-bottom-color: var(--el-color-primary);
  }

  .plan-area__icon {
    flex: none;
    font-size: 14px;
  }

  > span:not(.plan-area__icon) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.plan-area__empty {
  display: inline-flex;
  color: var(--el-text-color-placeholder);
}

.plan-area__thumb {
  display: block;
  margin-bottom: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.plan-area__popper .plan-area__pop {
  p {
    display: flex;
    gap: 8px;
    margin: 0 0 6px;
    font-size: 12px;
    line-height: 1.6;
  }

  .plan-area__k {
    flex: 0 0 60px;
    color: var(--el-text-color-secondary);
  }

  .plan-area__map-btn {
    margin-top: 2px;
  }
}
</style>
