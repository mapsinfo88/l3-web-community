<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import echarts from "@/plugins/echarts";
const props = defineProps<{
  title: string;
  unit: string;
  series: {
    name: string;
    points: [number, number | null][];
  }[];
}>();
const el = ref<HTMLDivElement | null>(null);
let chart: ReturnType<typeof echarts.init> | null = null;
const heading = computed(() =>
  props.unit ? `${props.title}（${props.unit}）` : props.title
);
function render() {
  if (!el.value) return;
  chart ??= echarts.init(el.value);
  chart.setOption(
    {
      animation: false,
      title: {
        text: heading.value,
        left: 8,
        top: 4,
        textStyle: { fontSize: 13 }
      },
      grid: { left: 64, right: 24, top: 44, bottom: 56 },
      tooltip: { trigger: "axis" },
      legend: { top: 6, right: 12 },
      xAxis: { type: "time" },
      yAxis: { type: "value" },
      series: props.series.map(item => ({
        name: item.name,
        type: "line",
        showSymbol: false,
        connectNulls: false,
        data: item.points
      }))
    },
    true
  );
}
function onResize() {
  chart?.resize();
}
onMounted(() => {
  render();
  window.addEventListener("resize", onResize);
});
watch(
  () => [props.title, props.unit, props.series],
  () => render(),
  { deep: true }
);
onBeforeUnmount(() => {
  window.removeEventListener("resize", onResize);
  chart?.dispose();
  chart = null;
});
</script>

<template>
  <div ref="el" class="trend-chart" role="img" :aria-label="heading" />
</template>

<style scoped lang="scss">
.trend-chart {
  width: 100%;
  height: 320px;
}
</style>
