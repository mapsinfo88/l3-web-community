<script setup lang="ts">
import { computed } from "vue";
import type {
  DiagramHistory,
  DiagramReading,
  DiagramState,
  DiagramStatus
} from "./diagramTypes";
const props = withDefaults(
  defineProps<{
    image: string;
    width: number;
    height: number;
    diagramLabel: string;
    readings?: DiagramReading[];
    statuses?: DiagramStatus[];
    yScale?: number;
    compact?: boolean;
    maxScale?: number;
    stretch?: {
      width: number;
      height: number;
    };
  }>(),
  {
    readings: () => [],
    statuses: () => [],
    yScale: 1,
    compact: false,
    maxScale: 1.3,
    stretch: undefined
  }
);
const emit = defineEmits<{
  "reading-click": [history: DiagramHistory];
}>();
const diagramMaxWidth = computed(() => {
  if (props.stretch) return `${props.stretch.width}px`;
  const scale = props.width >= 1000 ? props.maxScale : 1;
  return `${Math.round(props.width * scale)}px`;
});
const STATE_FILL: Record<DiagramState, string> = {
  running: "#2f8f4e",
  stopped: "#7b8794",
  fault: "#c8402f",
  unknown: "#7b8794"
};
function statusWidth(label: string) {
  return Math.max(34, label.length * 12 + 18);
}
function scaledY(y: number) {
  return Math.round(y * props.yScale);
}
function centerX(x: number, width: number) {
  return x + width / 2;
}
function textFloor(reading: DiagramReading): number {
  const value = reading.value.length;
  const unit = reading.unit.length;
  return props.compact
    ? reading.label.length * 11 + value * 9 + unit * 8 + 12
    : Math.max(reading.label.length * 11, value * 10 + unit * 9) + 12;
}
const placedReadings = computed(() => {
  const height = props.compact ? 22 : 44;
  const boxes = props.readings.map(reading => ({
    reading,
    rowKey: reading.y,
    y: Math.round(reading.y * props.yScale),
    center: reading.x + reading.width / 2,
    original: reading.width,
    floor: textFloor(reading)
  }));
  const groups = new Map<number, typeof boxes>();
  for (const box of boxes) {
    const group = groups.get(box.rowKey);
    if (group) group.push(box);
    else groups.set(box.rowKey, [box]);
  }
  const rowWidth = new Map<number, number | null>();
  const rowFloor = new Map<number, number>();
  for (const [key, group] of groups) {
    const originals = group.map(box => box.original);
    rowWidth.set(key, Math.max(...originals));
    rowFloor.set(
      key,
      Math.max(Math.min(...originals), ...group.map(box => box.floor))
    );
  }
  const layout = () =>
    boxes.map(box => {
      const width = rowWidth.get(box.rowKey) ?? box.original;
      return {
        box,
        width,
        y: box.y,
        x: Math.min(
          Math.max(box.center - width / 2, 0),
          Math.max(0, props.width - width)
        )
      };
    });
  const clashRows = (items: ReturnType<typeof layout>) => {
    const minGap = 2;
    const bad = new Set<number>();
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const hitX =
          a.x < b.x + b.width + minGap && b.x < a.x + a.width + minGap;
        const hitY = a.y < b.y + height && b.y < a.y + height;
        if (hitX && hitY) {
          bad.add(a.box.rowKey);
          bad.add(b.box.rowKey);
        }
      }
    }
    return bad;
  };
  let items = layout();
  for (let guard = 0; guard < 400; guard++) {
    const bad = clashRows(items);
    if (!bad.size) break;
    for (const key of bad) {
      const width = rowWidth.get(key) ?? 0;
      const floor = rowFloor.get(key) ?? width;
      rowWidth.set(key, width - 2 >= floor ? width - 2 : null);
    }
    items = layout();
  }
  const unresolved = clashRows(items);
  if (unresolved.size) {
    for (const key of unresolved) rowWidth.set(key, null);
    items = layout();
  }
  return items.map(({ box, x, y, width }) => ({
    reading: box.reading,
    x,
    y,
    width,
    height
  }));
});
</script>

<template>
  <div class="process-diagram" :style="{ maxWidth: diagramMaxWidth }">
    <svg
      :viewBox="`0 0 ${props.width} ${props.height}`"
      :preserveAspectRatio="props.stretch ? 'none' : undefined"
      :style="
        props.stretch
          ? {
              width: `${props.stretch.width}px`,
              height: `${props.stretch.height}px`
            }
          : undefined
      "
      role="img"
      :aria-label="props.diagramLabel"
    >
      <image :href="props.image" :width="props.width" :height="props.height" />
      <g
        v-for="item in placedReadings"
        :key="item.reading.id"
        class="diagram-reading"
        :class="{
          'diagram-reading--link': item.reading.history,
          'diagram-reading--compact': props.compact
        }"
        :tabindex="item.reading.history ? 0 : undefined"
        :role="item.reading.history ? 'button' : undefined"
        :aria-label="
          item.reading.history ? `查看${item.reading.label}历史曲线` : undefined
        "
        @click="
          item.reading.history && emit('reading-click', item.reading.history)
        "
        @keyup.enter="
          item.reading.history && emit('reading-click', item.reading.history)
        "
      >
        <rect
          :x="item.x"
          :y="item.y"
          :width="item.width"
          :height="item.height"
          :rx="props.compact ? 4 : 5"
          fill="#ffffff"
          fill-opacity=".94"
          stroke="#65a7b5"
        />
        <text
          v-if="props.compact"
          :x="centerX(item.x, item.width)"
          :y="item.y + 12"
          fill="#154459"
          font-size="14"
          font-weight="600"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          <tspan fill="#527384" font-size="10" font-weight="400">
            {{ item.reading.label }}
          </tspan>
          <tspan dx="3">{{ item.reading.value }}</tspan>
          <tspan dx="2" font-size="9" font-weight="400">
            {{ item.reading.unit }}
          </tspan>
        </text>
        <template v-else>
          <text
            :x="centerX(item.x, item.width)"
            :y="item.y + 14.5"
            fill="#527384"
            font-size="11"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ item.reading.label }}
          </text>
          <text
            :x="centerX(item.x, item.width)"
            :y="item.y + 32.5"
            fill="#154459"
            font-size="18"
            font-weight="600"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ item.reading.value }}
            <tspan font-size="10" font-weight="400">
              {{ item.reading.unit }}
            </tspan>
          </text>
        </template>
      </g>
      <g
        v-for="status in props.statuses"
        :key="status.id"
        class="diagram-status"
      >
        <title>{{ status.label }} {{ status.stateText }}</title>
        <rect
          :x="status.x"
          :y="scaledY(status.y)"
          :width="statusWidth(status.label)"
          height="20"
          rx="10"
          :fill="STATE_FILL[status.state]"
          fill-opacity=".92"
        />
        <circle
          :cx="status.x + 9"
          :cy="scaledY(status.y) + 10"
          r="3"
          fill="#ffffff"
        />
        <text
          :x="status.x + 16"
          :y="scaledY(status.y) + 14"
          fill="#ffffff"
          font-size="11"
        >
          {{ status.label }}
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped lang="scss">
.process-diagram {
  width: 100%;
  overflow: hidden;
  border: 1px solid #d2e7ed;
  border-radius: 8px;
  margin-inline: auto;

  svg {
    display: block;
    width: 100%;
    height: auto;
  }
}

.diagram-reading rect {
  stroke: #65a7b5;
}

.diagram-reading--link {
  cursor: pointer;

  rect {
    stroke: #1a72a8;
    stroke-width: 1.4;
  }

  &:not(.diagram-reading--compact) text:first-of-type {
    text-decoration: underline;
  }

  &.diagram-reading--compact text tspan:first-child {
    text-decoration: underline;
  }

  &:focus-visible rect {
    stroke: #c8402f;
    stroke-width: 2;
  }
}
</style>
