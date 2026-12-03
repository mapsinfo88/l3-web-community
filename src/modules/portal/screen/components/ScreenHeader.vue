<script setup lang="ts">
import AccountMenu from "@/components/AccountMenu.vue";
import TopNav from "@/modules/gis/console/TopNav.vue";
import type { BlockView } from "../useOverviewData";
import type { AsOf, StatusSummary } from "../types";
defineOptions({ name: "ScreenHeader" });
defineProps<{
  asOf: AsOf;
  todoCount: number;
  deviceCount: number;
  staleCount: number;
  activeChip: string;
  todoUnavailable: boolean;
  statusSummary: StatusSummary;
  pipeCount: number;
  pipeBlock: BlockView;
}>();
const emit = defineEmits<{
  (e: "chip", kind: string, rect: DOMRect): void;
  (e: "refresh"): void;
}>();
function chip(kind: string, event: MouseEvent) {
  emit(
    "chip",
    kind,
    (event.currentTarget as HTMLElement).getBoundingClientRect()
  );
}
</script>

<template>
  <header class="ov-top">
    <h1 class="ov-h1">
      <TopNav current="/portal" brand="总览" brand-note="运营动态" />
    </h1>

    <button
      class="ov-chip"
      :class="{ open: activeChip === 'todo' }"
      type="button"
      :title="todoUnavailable ? '待办暂不可用' : '我的待办'"
      @click="chip('todo', $event)"
    >
      <span>待办</span>
      <b>{{ todoUnavailable ? "—" : todoCount }}</b>
      <i>▾</i>
    </button>
    <button
      class="ov-chip"
      :class="{ open: activeChip === 'device' }"
      type="button"
      title="图上有坐标的设备"
      @click="chip('device', $event)"
    >
      <span>图上设备</span>
      <b>{{ deviceCount }}</b>
      <i>▾</i>
    </button>
    <button
      class="ov-chip"
      :class="{ open: activeChip === 'status' }"
      type="button"
      title="设备状态"
      @click="chip('status', $event)"
    >
      <span>设备状态</span>
      <span class="sc"
        ><b class="f">{{ statusSummary.fault }}</b> 故障 ·
        <b class="s">{{ statusSummary.stop }}</b> 停</span
      >
      <i>▾</i>
    </button>
    <button
      class="ov-chip"
      :class="{ open: activeChip === 'pipe' }"
      type="button"
      title="管网管段"
      @click="chip('pipe', $event)"
    >
      <span>管网管段</span>
      <b>{{
        pipeBlock.state === "loading"
          ? "…"
          : pipeBlock.state === "error"
            ? "—"
            : pipeCount
      }}</b>
      <i>▾</i>
    </button>

    <span class="sp" />

    <button
      class="tb-btn"
      type="button"
      title="手动重取读数"
      @click="emit('refresh')"
    >
      刷新读数
    </button>
    <span class="tb-sep" aria-hidden="true" />

    <AccountMenu />
  </header>
</template>
