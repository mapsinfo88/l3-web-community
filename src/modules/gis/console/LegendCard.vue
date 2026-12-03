<script setup lang="ts">
import { ref } from "vue";
import { LEGEND } from "@/shared/gis/layers/classifyPaint";
import { pointIconSvg } from "@/shared/gis/layers/pointIcons";
const expanded = ref(true);
const props = withDefaults(
  defineProps<{
    queryHits?: number;
  }>(),
  {
    queryHits: 0
  }
);
const pointLegend = LEGEND.pointType.map(item => ({
  label: item.label,
  svg: pointIconSvg(item.label, item.color) ?? ""
}));
const valveStateLegend = LEGEND.valveState.map(item => ({
  label: item.label,
  svg: pointIconSvg("阀门", item.color) ?? ""
}));
const diameterLegend = LEGEND.pipeDiameter.map(item => ({
  label: item.label,
  thickness: Math.round(16 + item.width * 14) / 10
}));
</script>

<template>
  <section class="gis-legend" aria-label="图例">
    <div class="gis-legend__head">
      <h3 class="gis-legend__title">图例</h3>
      <button
        type="button"
        class="gis-legend__toggle"
        :aria-expanded="expanded"
        :aria-label="expanded ? '收起图例' : '展开图例'"
        @click="expanded = !expanded"
      >
        {{ expanded ? "▾" : "▸" }}
      </button>
    </div>

    <div v-show="expanded" class="gis-legend__body">
      <div v-if="props.queryHits > 0" class="gis-legend__group">
        <ul>
          <li>
            <span class="mk"><i class="bar is-road" /></span>
            <span class="lb">查询命中 {{ props.queryHits }}</span>
          </li>
        </ul>
      </div>

      <div class="gis-legend__group">
        <ul class="is-two">
          <li v-for="item in LEGEND.pipeMaterial" :key="item.label">
            <span class="mk"
              ><i class="dot" :style="{ background: item.color }"
            /></span>
            <span class="lb">{{ item.label }}</span>
          </li>
        </ul>
      </div>

      <div class="gis-legend__group">
        <ul>
          <li v-for="item in diameterLegend" :key="item.label">
            <span class="mk">
              <i class="bar" :style="{ height: `${item.thickness}px` }" />
            </span>
            <span class="lb">{{ item.label }}</span>
          </li>
        </ul>
      </div>

      <div class="gis-legend__group">
        <ul class="is-two">
          <li v-for="item in pointLegend" :key="item.label">
            <span class="mk icon" v-html="item.svg" />
            <span class="lb">{{ item.label }}</span>
          </li>
        </ul>
      </div>

      <div class="gis-legend__group">
        <ul class="is-two">
          <li v-for="item in LEGEND.deviceType" :key="item.label">
            <span class="mk"
              ><i class="dot" :style="{ background: item.color }"
            /></span>
            <span class="lb">{{ item.label }}</span>
          </li>
        </ul>
      </div>

      <div class="gis-legend__group">
        <ul class="is-two">
          <li v-for="item in valveStateLegend" :key="item.label">
            <span class="mk icon" v-html="item.svg" />
            <span class="lb">{{ item.label }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.gis-legend {
  width: 188px;
  max-height: calc(100vh - 148px);
  overflow-y: auto;
  padding: 8px 11px 10px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 12px 28px rgb(0 0 0 / 34%);
  backdrop-filter: blur(6px);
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

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
    padding-bottom: 7px;
    border-bottom: 1px solid var(--line);
  }

  &__title {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.4px;
    color: var(--ink);
  }

  &__toggle {
    flex: none;
    width: 20px;
    height: 20px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 11px;
    line-height: 1;
    cursor: pointer;
    transition:
      color 0.15s ease,
      border-color 0.15s ease;

    &:hover {
      color: var(--ink);
      border-color: var(--line);
    }
  }

  &__group + &__group {
    margin-top: 7px;
    padding-top: 7px;
    border-top: 1px solid rgb(38 54 92 / 70%);
  }

  &__h {
    margin: 0 0 5px;
    font-size: 11px;
    color: var(--muted);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 3px 8px;

    &.is-two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  li {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .mk {
    width: 15px;
    height: 15px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .lb {
    min-width: 0;
    overflow: hidden;
    color: var(--ink);
    font-size: 11.5px;
    line-height: 15px;
    opacity: 0.86;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 8%);
  }

  .bar {
    width: 13px;
    border-radius: 2px;
    background: #8ea6cc;
  }

  .bar.is-road {
    height: 5px;
    background: #ff2f4f;
  }

  .icon :deep(svg) {
    width: 15px;
    height: 15px;
    display: block;
  }
}
</style>
