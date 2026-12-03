<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import echarts from "@/plugins/echarts";
import L3State from "@/components/L3State";
import type { StateView } from "@/api/adapters/uiState";
import type { RawFeature, RawPipeProperties } from "@/api/gis";
import {
  buildLongitudinalSection,
  seriesOf,
  type Measure,
  type SectionSeries
} from "@/shared/gis/analysis/section";
import {
  buildChainProfile,
  buildChainTable,
  buildCrossSection,
  buildCrossTable,
  buildSectionTable,
  chainSeriesOf,
  CHAIN_MAX_SEGMENTS,
  CROSS_SECTION_HALF_M,
  type ChainProfile,
  type CrossSectionItem,
  type CutLine,
  type SectionTable
} from "@/shared/gis/analysis/sectionNetwork";
import { featureCoordinates } from "@/shared/gis/layers/layerData";
import { buildCsv, csvBlob, csvFileName } from "@/shared/gis/export/csv";
import { saveBlob } from "@/api/adapters/binary";
import type { Position } from "@/shared/gis/analysis/measure";
import type { Topology } from "@/shared/gis/analysis/topology";
const props = defineProps<{
  feature: RawFeature<RawPipeProperties> | null;
  pipes: readonly RawFeature<RawPipeProperties>[];
  topology: Topology | null;
  cutLine: CutLine | null;
}>();
const emit = defineEmits<{
  (e: "cut-draw"): void;
  (e: "cut-clear"): void;
}>();
const INK = "#e6eefb";
const MUTED = "#93a6c4";
const GRID_LINE = "#26365c";
const PIPE = "#4d7fff";
const SELECTED = "#ffd166";
const SERIES_META: ReadonlyArray<{
  key: SectionSeries;
  name: string;
  color: string;
  dashed?: boolean;
  soil?: boolean;
}> = [
  { key: "ground", name: "模拟地面线", color: "#c8955b", soil: true },
  { key: "crown", name: "管顶", color: "#4d7fff" },
  { key: "center", name: "管中心", color: "#8fb2ff", dashed: true },
  { key: "invert", name: "管底", color: "#4d7fff" }
];
type Tab = "single" | "chain" | "cross";
const tab = ref<Tab>("single");
const properties = computed(() => props.feature?.properties ?? null);
const section = computed(() =>
  properties.value ? buildLongitudinalSection(properties.value) : null
);
const pipesById = computed(() => {
  const index = new Map<string, RawFeature<RawPipeProperties>>();
  for (const pipe of props.pipes) {
    const id = pipe.properties?.OBJECTID;
    if (id === null || id === undefined) continue;
    index.set(String(id), pipe);
  }
  return index;
});
const chain = computed<ChainProfile | null>(() => {
  const feature = props.feature;
  const graph = props.topology;
  if (!feature || !graph) return null;
  const id = feature.properties?.OBJECTID;
  if (id === null || id === undefined) return null;
  return buildChainProfile(graph, String(id), pipesById.value);
});
const cross = computed(() =>
  props.feature
    ? buildCrossSection(props.feature, props.pipes, props.cutLine)
    : null
);
const coordinates = computed<Position[] | null>(() =>
  props.feature
    ? (featureCoordinates(props.feature as never) as Position[])
    : null
);
const singleTable = computed<SectionTable | null>(() =>
  section.value
    ? buildSectionTable(
        section.value,
        coordinates.value,
        String(props.feature?.properties?.OBJECTID ?? "")
      )
    : null
);
const chainTable = computed<SectionTable | null>(() =>
  chain.value ? buildChainTable(chain.value) : null
);
const crossTable = computed<SectionTable | null>(() =>
  cross.value ? buildCrossTable(cross.value) : null
);
const activeTable = computed<SectionTable | null>(() =>
  tab.value === "single"
    ? singleTable.value
    : tab.value === "chain"
      ? chainTable.value
      : crossTable.value
);
const selectedEdgeId = computed(() =>
  String(props.feature?.properties?.OBJECTID ?? "")
);
const singleFoot = computed(() => {
  const row = singleTable.value?.rows[0];
  if (!row) return "";
  const gap = row.gap === "" || row.gap === "—" ? "推不出" : `${row.gap} m`;
  return `坡度 ${row.slope} · 间距（两端点直线距离）${gap}`;
});
const exportBaseName = computed(() => {
  if (tab.value === "chain")
    return `纵断面-串链${chain.value?.runs.length ?? 0}段`;
  if (tab.value === "cross") {
    return cross.value?.mode === "custom" ? "横断面-切割线" : "横断面-自动垂线";
  }
  return `纵断面-单段-${props.feature?.properties?.OBJECTID ?? "未知"}`;
});
function exportCsv(): void {
  const table = activeTable.value;
  if (!table || !table.rows.length) return;
  const csv = buildCsv(table.columns, table.rows);
  saveBlob(csvBlob(csv), csvFileName(exportBaseName.value));
}
const singleView = computed<StateView>(() =>
  section.value?.drawable
    ? { state: "ready", message: "", retryable: false }
    : {
        state: "empty",
        message:
          "两端高程都缺采（数据记为 0），画不出剖面。补上断面列后即可显示。",
        retryable: false
      }
);
const chainView = computed<StateView>(() =>
  chain.value?.drawable
    ? { state: "ready", message: "", retryable: false }
    : {
        state: "empty",
        message:
          "串链上所有端点高程都缺采（数据记为 0），画不出剖面。下方仍可按单段查看。",
        retryable: false
      }
);
const chainMissingView: StateView = {
  state: "empty",
  message: "这根管段不在拓扑里（端点缺失或自环），无法串链；可切到单段查看。",
  retryable: false
};
const crossView = computed<StateView>(() => {
  const item = cross.value;
  if (!item) {
    return {
      state: "empty",
      message: "这根管段没有可用几何，做不出中点垂线。",
      retryable: false
    };
  }
  if (!item.drawable) {
    return {
      state: "empty",
      message:
        "垂线范围内的管线都推不出中心高程（缺采或疑似录错），画不出横断面。",
      retryable: false
    };
  }
  return { state: "ready", message: "", retryable: false };
});
function meters(value: number): string {
  return Math.abs(value) >= 1000
    ? value.toFixed(0)
    : value.toFixed(2).replace(/\.?0+$/, "");
}
function measureText(measure: Measure): string {
  if (measure.state === "unknown") return "未采集";
  if (measure.value === null) return "—";
  return measure.state === "suspect"
    ? `${meters(measure.value)} m ⚠`
    : `${meters(measure.value)} m`;
}
const summary = computed(() => {
  const item = section.value;
  if (!item) return "";
  const parts = [
    item.material || "材质未知",
    item.diameterMm === null ? "DN 未知" : `DN${meters(item.diameterMm)}`,
    item.lengthM === null ? "管长未知" : `${meters(item.lengthM)} m`
  ];
  return parts.join(" · ");
});
const chainMeta = computed(() => {
  const item = chain.value;
  if (!item) return "";
  const parts = [
    `${item.runs.length} 段`,
    `合计 ${meters(item.totalLengthM)} m`,
    `${item.headStop.nodeId ?? "—"} → ${item.tailStop.nodeId ?? "—"}`
  ];
  if (item.lengthIsApprox) parts.push("含几何长度估算");
  return parts.join(" · ");
});
const crossMeta = computed(() => {
  const item = cross.value;
  if (!item) return "";
  const hits = `交点 ${item.items.length} 个`;
  if (item.mode === "custom") {
    return `自定义切割线 ${item.cutLengthM?.toFixed(1) ?? "—"} m · ${hits}`;
  }
  const selected = item.items.find(entry => entry.selected);
  const anchor = selected ? `选中管段 ${selected.edgeId} 中点` : "选中管段中点";
  return `${anchor} · 垂线 ±${item.halfWidthM} m · ${hits}`;
});
const el = ref<HTMLDivElement | null>(null);
let chart: ReturnType<typeof echarts.init> | null = null;
let chartNode: HTMLDivElement | null = null;
function ensureChart(node: HTMLDivElement): ReturnType<typeof echarts.init> {
  if (chart && chartNode === node) return chart;
  chart?.dispose();
  chart = echarts.init(node);
  chartNode = node;
  return chart;
}
function axisTickText(value: number | string): string {
  const n = Number(value);
  return Number.isFinite(n) ? String(Number(n.toFixed(2))) : "—";
}
const axisLabel = { color: MUTED, fontSize: 11, formatter: axisTickText };
function yRangeOf(
  range: readonly [number, number] | null
): Record<string, number> {
  if (!range) return {};
  const pad = Math.max(0.5, (range[1] - range[0]) * 0.08);
  return {
    min: Math.floor(range[0] - pad),
    max: Math.ceil(range[1] + pad)
  };
}
function lineSeries(
  name: string,
  color: string,
  key: SectionSeries,
  data: ReadonlyArray<readonly [number, number | null]>,
  dashed: boolean,
  soil: boolean
): Record<string, unknown> {
  return {
    name,
    type: "line" as const,
    showSymbol: true,
    symbolSize: 6,
    connectNulls: false,
    data,
    lineStyle: {
      width: key === "center" ? 1.5 : 2,
      color,
      type: dashed ? ("dashed" as const) : ("solid" as const)
    },
    itemStyle: { color },
    areaStyle: soil
      ? { origin: "start", color: "rgba(200 149 91 / 0.16)" }
      : undefined
  };
}
function drawSingle(instance: ReturnType<typeof echarts.init>): void {
  const item = section.value;
  if (!item?.drawable) {
    instance.clear();
    return;
  }
  const range = item.elevationRange;
  instance.setOption(
    {
      animation: false,
      textStyle: { color: INK },
      grid: { left: 54, right: 18, top: 34, bottom: 40 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(15 20 32 / 0.95)",
        borderColor: GRID_LINE,
        textStyle: { color: INK, fontSize: 12 },
        valueFormatter: value =>
          value === null || value === undefined
            ? "缺采"
            : `${Number(value).toFixed(3)} m`
      },
      legend: {
        top: 2,
        right: 4,
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { color: MUTED, fontSize: 11 }
      },
      xAxis: {
        type: "value" as const,
        scale: true,
        name: item.lengthM === null ? "里程（示意）" : "里程（m）",
        nameLocation: "middle" as const,
        nameGap: 24,
        nameTextStyle: { color: MUTED, fontSize: 11 },
        min: 0,
        max: item.lengthM ?? 1,
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisLabel,
        splitLine: { show: false }
      },
      yAxis: {
        type: "value" as const,
        scale: true,
        ...yRangeOf(range),
        name: "高程（m）",
        nameTextStyle: { color: MUTED, fontSize: 11 },
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisLabel,
        splitLine: { lineStyle: { color: GRID_LINE, type: "dashed" } }
      },
      series: SERIES_META.map(meta =>
        lineSeries(
          meta.name,
          meta.color,
          meta.key,
          seriesOf(item, meta.key),
          meta.dashed === true,
          meta.soil === true
        )
      )
    },
    true
  );
}
function drawChain(instance: ReturnType<typeof echarts.init>): void {
  const item = chain.value;
  if (!item?.drawable) {
    instance.clear();
    return;
  }
  instance.setOption(
    {
      animation: false,
      textStyle: { color: INK },
      grid: { left: 54, right: 18, top: 34, bottom: 40 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(15 20 32 / 0.95)",
        borderColor: GRID_LINE,
        textStyle: { color: INK, fontSize: 12 },
        valueFormatter: value =>
          value === null || value === undefined
            ? "缺采"
            : `${Number(value).toFixed(3)} m`
      },
      legend: {
        top: 2,
        right: 4,
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { color: MUTED, fontSize: 11 }
      },
      xAxis: {
        type: "value" as const,
        scale: true,
        name: "里程（m）",
        nameLocation: "middle" as const,
        nameGap: 24,
        nameTextStyle: { color: MUTED, fontSize: 11 },
        min: 0,
        max: item.totalLengthM > 0 ? item.totalLengthM : 1,
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisLabel,
        splitLine: { show: false }
      },
      yAxis: {
        type: "value" as const,
        scale: true,
        ...yRangeOf(item.elevationRange),
        name: "高程（m）",
        nameTextStyle: { color: MUTED, fontSize: 11 },
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisLabel,
        splitLine: { lineStyle: { color: GRID_LINE, type: "dashed" } }
      },
      series: SERIES_META.map(meta =>
        lineSeries(
          meta.name,
          meta.color,
          meta.key,
          chainSeriesOf(item, meta.key),
          meta.dashed === true,
          meta.soil === true
        )
      )
    },
    true
  );
}
function crossTip(item: CrossSectionItem): string {
  const lines = [
    `管段 ${item.edgeId}${item.selected ? "（选中）" : ""}`,
    `偏移 ${item.offsetM >= 0 ? "+" : ""}${item.offsetM.toFixed(2)} m · 里程 ${(item.fraction * 100).toFixed(0)}%`,
    `${item.material ?? "材质未知"} · ${item.diameterMm === null ? "DN 未知" : `DN${meters(item.diameterMm)}`}`,
    `中心 ${item.centerM === null ? "缺采" : `${item.centerM.toFixed(2)} m`} · 管顶埋深 ${item.coverM === null ? "缺采" : `${item.coverM.toFixed(2)} m`}`,
    `地面 ${item.groundM === null ? "推不出" : `${item.groundM.toFixed(2)} m`}`
  ];
  if (item.missing.length) lines.push(`缺：${item.missing.join("、")}`);
  return lines.join("\n");
}
function drawCross(instance: ReturnType<typeof echarts.init>): void {
  const item = cross.value;
  if (!item?.drawable) {
    instance.clear();
    return;
  }
  const chartable = item.items.filter(entry => entry.centerM !== null);
  const tips = new Map<string, string>();
  const series: Record<string, unknown>[] = [
    {
      name: "模拟地面线",
      type: "line" as const,
      data: item.items.map(entry => [entry.offsetM, entry.groundM]),
      showSymbol: true,
      symbolSize: 5,
      connectNulls: false,
      lineStyle: { color: "#c8955b", width: 2 },
      itemStyle: { color: "#c8955b" },
      silent: true,
      markLine:
        item.mode === "custom"
          ? undefined
          : {
              silent: true,
              symbol: "none",
              label: { show: false },
              lineStyle: { color: GRID_LINE, type: "dashed" as const },
              data: [{ xAxis: 0 }]
            },
      z: 1
    }
  ];
  chartable.forEach((entry, index) => {
    const name = `pipe-${index}`;
    tips.set(name, crossTip(entry));
    const color = entry.selected ? SELECTED : PIPE;
    if (
      entry.diameterMm === null ||
      entry.crownM === null ||
      entry.invertM === null
    ) {
      series.push({
        name,
        type: "scatter" as const,
        data: [[entry.offsetM, entry.centerM]],
        symbolSize: entry.selected ? 11 : 8,
        itemStyle: { color },
        z: 4
      });
      return;
    }
    series.push({
      name,
      type: "line" as const,
      data: [
        [entry.offsetM, entry.invertM],
        [entry.offsetM, entry.crownM]
      ],
      showSymbol: false,
      lineStyle: {
        width: entry.selected ? 13 : 9,
        color,
        cap: "round" as const
      },
      itemStyle: { color },
      z: 3
    });
  });
  instance.setOption(
    {
      animation: false,
      textStyle: { color: INK },
      grid: { left: 54, right: 18, top: 34, bottom: 40 },
      tooltip: {
        trigger: "item",
        renderMode: "richText" as const,
        backgroundColor: "rgba(15 20 32 / 0.95)",
        borderColor: GRID_LINE,
        textStyle: { color: INK, fontSize: 12 },
        formatter: (params: { seriesName?: string }) =>
          tips.get(params.seriesName ?? "") ?? ""
      },
      xAxis: {
        type: "value" as const,
        name: item.offsetLabel,
        nameLocation: "middle" as const,
        nameGap: 24,
        nameTextStyle: { color: MUTED, fontSize: 11 },
        min: item.axisMin,
        max: item.axisMax,
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisLabel,
        splitLine: { show: false }
      },
      yAxis: {
        type: "value" as const,
        scale: true,
        ...yRangeOf(item.elevationRange),
        name: "高程（m）",
        nameTextStyle: { color: MUTED, fontSize: 11 },
        axisLine: { lineStyle: { color: GRID_LINE } },
        axisLabel,
        splitLine: { lineStyle: { color: GRID_LINE, type: "dashed" } }
      },
      series
    },
    true
  );
}
const tableScroll = ref<HTMLDivElement | null>(null);
const tableScrollState = ref<"none" | "more" | "end">("none");
function syncTableScroll(): void {
  const node = tableScroll.value;
  const slack = node ? node.scrollWidth - node.clientWidth : 0;
  if (!node || slack <= 4) {
    tableScrollState.value = "none";
    return;
  }
  tableScrollState.value = slack - node.scrollLeft <= 4 ? "end" : "more";
}
function render(): void {
  const node = el.value;
  if (!node) return;
  const instance = ensureChart(node);
  if (tab.value === "single") drawSingle(instance);
  else if (tab.value === "chain") drawChain(instance);
  else drawCross(instance);
}
watch(el, node => {
  if (!node) {
    chart?.dispose();
    chart = null;
    chartNode = null;
    return;
  }
  render();
});
watch(tab, async () => {
  await nextTick();
  render();
});
watch([() => props.feature, () => props.pipes, () => props.topology], () =>
  render()
);
watch([tab, chainTable, crossTable], () => nextTick(syncTableScroll));
function onResize(): void {
  chart?.resize();
  syncTableScroll();
}
onMounted(() => {
  render();
  nextTick(syncTableScroll);
  window.addEventListener("resize", onResize);
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", onResize);
  chart?.dispose();
  chart = null;
  chartNode = null;
});
</script>

<template>
  <div v-if="feature" class="gis-section">
    <div class="gis-section__tabs" role="group" aria-label="断面类型">
      <button
        type="button"
        data-section-tab="single"
        :class="{ 'is-active': tab === 'single' }"
        @click="tab = 'single'"
      >
        单段
      </button>
      <button
        type="button"
        data-section-tab="chain"
        :class="{ 'is-active': tab === 'chain' }"
        @click="tab = 'chain'"
      >
        串链<small v-if="chain">（{{ chain.runs.length }}）</small>
      </button>
      <button
        type="button"
        data-section-tab="cross"
        :class="{ 'is-active': tab === 'cross' }"
        @click="tab = 'cross'"
      >
        横断面
      </button>
      <button
        type="button"
        class="gis-section__export"
        data-section-export
        :disabled="!activeTable?.rows.length"
        :title="activeTable?.rows.length ? '' : '没有可导出的行'"
        @click="exportCsv"
      >
        导出 CSV
      </button>
    </div>

    <template v-if="tab === 'single'">
      <p class="gis-section__meta">{{ summary }}</p>
      <L3State :view="singleView" min-height="150px">
        <div
          ref="el"
          class="gis-section__chart"
          role="img"
          :aria-label="summary"
        />
        <table class="gis-section__table">
          <thead>
            <tr>
              <th />
              <th v-for="end in section!.ends" :key="end.index">
                {{ end.index === 0 ? "起点" : "终点" }}
                <small>{{ end.pointId || "无点名" }}</small>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>管顶埋深</th>
              <td v-for="end in section!.ends" :key="end.index">
                {{ measureText(end.cover) }}
              </td>
            </tr>
            <tr>
              <th>中心高程</th>
              <td v-for="end in section!.ends" :key="end.index">
                {{ measureText(end.elevation) }}
              </td>
            </tr>
            <tr>
              <th>管顶高程</th>
              <td v-for="end in section!.ends" :key="end.index">
                {{ end.crown === null ? "推不出" : `${meters(end.crown)} m` }}
              </td>
            </tr>
            <tr>
              <th>管底高程</th>
              <td v-for="end in section!.ends" :key="end.index">
                {{ end.invert === null ? "推不出" : `${meters(end.invert)} m` }}
              </td>
            </tr>
            <tr>
              <th>地面高程</th>
              <td v-for="end in section!.ends" :key="end.index">
                {{ end.ground === null ? "推不出" : `${meters(end.ground)} m` }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="singleFoot"
          class="gis-section__foot"
          data-section-foot="single"
        >
          {{ singleFoot }}
        </p>
        <ul v-if="section!.warnings.length" class="gis-section__warn">
          <li v-for="line in section!.warnings" :key="line">{{ line }}</li>
        </ul>
      </L3State>
      <p class="gis-section__note">
        埋深取管顶、高程取管中心，管顶/管底由中心 ± 半径推出。0
        一律按「未采集」处理， 不当作 0 米。坡度＝高差绝对值 ÷
        两端点直线距离，**下坡不带负号**， 流向需对照起止里程判断。
      </p>
    </template>

    <template v-else-if="tab === 'chain'">
      <template v-if="chain">
        <p class="gis-section__meta">{{ chainMeta }}</p>
        <L3State :view="chainView" min-height="150px">
          <div
            ref="el"
            class="gis-section__chart"
            role="img"
            :aria-label="chainMeta"
          />
        </L3State>

        <div
          v-if="chainTable"
          class="gis-section__tablewrap"
          :data-table-scroll="tableScrollState"
        >
          <div
            ref="tableScroll"
            class="gis-section__tablescroll"
            @scroll="syncTableScroll"
          >
            <table class="gis-section__legacy" data-section-table="chain">
              <thead>
                <tr>
                  <th v-for="col in chainTable.columns" :key="col.key">
                    {{ col.label }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, index) in chainTable.rows"
                  :key="index"
                  :class="{ 'is-selected': row.edgeId === selectedEdgeId }"
                  :data-run-edge="row.edgeId === '—' ? undefined : row.edgeId"
                >
                  <td v-for="col in chainTable.columns" :key="col.key">
                    {{ row[col.key] }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p v-if="chainTable" class="gis-section__foot">
          {{ chainTable.footer }}
        </p>
        <div class="gis-section__stops">
          <p data-chain-stop="head">
            <span>起点侧</span>{{ chain.headStop.text }}
          </p>
          <p data-chain-stop="tail">
            <span>终点侧</span>{{ chain.tailStop.text }}
          </p>
        </div>
        <ul v-if="chain.warnings.length" class="gis-section__warn">
          <li v-for="line in chain.warnings" :key="line">{{ line }}</li>
        </ul>
      </template>
      <L3State v-else :view="chainMissingView" min-height="120px" />
      <p class="gis-section__note">
        从选中管段两端双向接续，遇分支、阀门、环网、死端即停，不猜走向；最多串
        {{ CHAIN_MAX_SEGMENTS }} 段。每段仍按单段口径算。
        「间距」与「坡度」的分母按口径取
        两端点直线距离（弯管会比管长短），横轴里程用的是管长，两者对不上时表下方会说明。
      </p>
    </template>

    <template v-else>
      <p class="gis-section__meta">{{ crossMeta }}</p>
      <div class="gis-section__cuts" role="group" aria-label="切割线">
        <button
          type="button"
          data-cut-draw
          :class="{ 'is-active': cross?.mode === 'custom' }"
          @click="emit('cut-draw')"
        >
          画切割线
        </button>
        <button
          type="button"
          data-cut-auto
          :disabled="cross?.mode !== 'custom'"
          title="切割线只影响横断面，切回自动垂线"
          @click="emit('cut-clear')"
        >
          自动垂线 ±{{ CROSS_SECTION_HALF_M }} m
        </button>
      </div>
      <L3State :view="crossView" min-height="150px">
        <div
          ref="el"
          class="gis-section__chart"
          role="img"
          :aria-label="crossMeta"
        />
      </L3State>

      <div
        v-if="crossTable"
        class="gis-section__tablewrap"
        :data-table-scroll="tableScrollState"
      >
        <div
          ref="tableScroll"
          class="gis-section__tablescroll"
          @scroll="syncTableScroll"
        >
          <table class="gis-section__legacy" data-section-table="cross">
            <thead>
              <tr>
                <th v-for="col in crossTable.columns" :key="col.key">
                  {{ col.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, index) in crossTable.rows"
                :key="index"
                :class="{ 'is-selected': row.edgeId === selectedEdgeId }"
                :data-cross-edge="row.edgeId"
              >
                <td v-for="col in crossTable.columns" :key="col.key">
                  {{ row[col.key] }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p v-if="crossTable" class="gis-section__foot">{{ crossTable.footer }}</p>
      <ul v-if="cross!.warnings.length" class="gis-section__warn">
        <li v-for="line in cross!.warnings" :key="line">{{ line }}</li>
      </ul>
      <p class="gis-section__note">
        默认过选中管段几何中点作垂线、半宽 ±{{ cross?.halfWidthM ?? 15 }}
        m；也可以「画切割线」在图上点两端，按线长从起点算横向距。
        交点处按里程对两端埋深/高程线性插值，任一端不可用就不插值。
        局部等距圆柱近似，几十米尺度误差可忽略。纵横两轴都是真实米数，
        不做老版那种纵向夸大； 「模拟地面线」是 管顶 + 埋深
        推出来的，不是实测地形。
      </p>
    </template>
  </div>
</template>

<style scoped lang="scss">
.gis-section {
  &__tabs {
    display: flex;
    gap: 4px;
    margin-bottom: 6px;

    button {
      padding: 2px 8px;
      color: var(--muted);
      font-size: 11px;
      background: rgb(38 54 92 / 45%);
      border: 1px solid var(--line);
      border-radius: 999px;
      cursor: pointer;

      &.is-active {
        color: #06101f;
        background: var(--accent);
        border-color: var(--accent);
      }

      small {
        font-size: 10px;
      }
    }

    button.gis-section__export {
      margin-left: auto;

      &[disabled] {
        opacity: 0.45;
        cursor: not-allowed;
      }
    }
  }

  &__meta {
    margin: 0 0 6px;
    color: var(--muted);
    font-size: 11px;
  }

  &__chart {
    width: 100%;
    height: 190px;
  }

  &__table {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
    font-size: 12px;

    th,
    td {
      padding: 2px 4px;
      text-align: right;
      border-bottom: 1px dashed rgb(38 54 92 / 60%);
    }

    thead th {
      color: var(--ink);
      font-weight: 600;

      small {
        display: block;
        color: var(--muted);
        font-weight: 400;
        font-size: 10px;
      }
    }

    tbody th {
      width: 68px;
      color: var(--muted);
      font-weight: 400;
      text-align: left;
    }
  }

  &__tablewrap {
    position: relative;

    &[data-table-scroll="more"]::after {
      content: "→";
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      display: flex;
      width: 34px;
      align-items: center;
      justify-content: center;
      color: var(--ink);
      font-size: 13px;
      pointer-events: none;
      background: linear-gradient(
        90deg,
        rgb(13 21 38 / 0%),
        rgb(6 10 18 / 92%)
      );
    }
  }

  &__tablescroll {
    overflow-x: scroll;

    &::-webkit-scrollbar {
      height: 10px;
    }

    &::-webkit-scrollbar-track {
      background: rgb(38 54 92 / 70%);
      border-radius: 5px;
    }

    &::-webkit-scrollbar-thumb {
      background: rgb(147 166 196 / 75%);
      border-radius: 5px;
    }

    &::-webkit-scrollbar-thumb:hover {
      background: rgb(177 196 224 / 85%);
    }
  }

  &__legacy {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
    font-size: 11px;

    th,
    td {
      padding: 2px 4px;
      white-space: nowrap;
      text-align: right;
      border-bottom: 1px dashed rgb(38 54 92 / 60%);
    }

    thead th {
      color: var(--ink);
      font-weight: 600;
    }

    tbody tr.is-selected td {
      background: rgb(255 209 102 / 12%);
    }
  }

  &__foot {
    margin: 6px 0 0;
    color: var(--muted);
    font-size: 11px;
  }

  &__cuts {
    display: flex;
    gap: 4px;
    margin-bottom: 6px;

    button {
      padding: 2px 8px;
      color: var(--muted);
      font-size: 11px;
      background: rgb(38 54 92 / 45%);
      border: 1px solid var(--line);
      border-radius: 999px;
      cursor: pointer;

      &.is-active {
        color: #06101f;
        background: var(--accent);
        border-color: var(--accent);
      }

      &[disabled] {
        opacity: 0.45;
        cursor: not-allowed;
      }
    }
  }

  &__stops {
    margin-top: 6px;
    font-size: 11px;
    line-height: 1.6;
    color: var(--muted);

    span {
      margin-right: 6px;
      color: var(--ink);
    }
  }

  &__warn {
    margin: 8px 0 0;
    padding-left: 18px;
    font-size: 11px;
    line-height: 1.6;
    color: #d9a441;
  }

  &__note {
    margin: 8px 0 0;
    font-size: 11px;
    line-height: 1.6;
    color: var(--muted);
  }
}
</style>
