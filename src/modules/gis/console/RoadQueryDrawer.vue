<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import RoadQueryPanel from "@/modules/query/road/index.vue";
import QueryResultFold from "./QueryResultFold.vue";
import {
  BUFFER_PRESETS,
  MAX_BUFFER_KM,
  bufferText,
  normalizeBufferKm,
  normalizeRoadKeyword,
  type RoadKindFilter,
  type RoadQueryState,
  type RoadRow
} from "@/modules/query/road/roadQuery";
const props = defineProps<{
  open: boolean;
  state: RoadQueryState;
  notice?: string;
}>();
const emit = defineEmits<{
  (e: "update:open", next: boolean): void;
  (e: "search", keyword: string, bufferKm: number): void;
  (e: "clear"): void;
  (e: "focus", row: RoadRow): void;
  (e: "update:kind", kind: RoadKindFilter): void;
}>();
const keyword = ref(props.state.keyword);
const buffer = ref(props.state.bufferKm);
watch(
  () => props.state.keyword,
  next => {
    if (next !== keyword.value) keyword.value = next;
  }
);
watch(
  () => props.state.bufferKm,
  next => {
    if (next !== buffer.value) buffer.value = next;
  }
);
watch(
  () => props.open,
  next => {
    if (!next) return;
    keyword.value = props.state.keyword;
    buffer.value = props.state.bufferKm;
  }
);
const hitCount = computed<number | null>(() => {
  const summary = props.state.result?.summary;
  if (!props.state.searched || !summary) return null;
  return summary.lineCount + summary.pointCount;
});
const hitSummary = computed(() => {
  const summary = props.state.result?.summary;
  if (!summary) return "";
  const km = (summary.totalLength / 1000).toFixed(2);
  return `${summary.lineCount} 段 / ${summary.pointCount} 点 · 总长 ${km} km`;
});
function submit(): void {
  const parsed = normalizeRoadKeyword(keyword.value);
  if (!parsed.ok) {
    ElMessage.warning(parsed.error);
    return;
  }
  const checked = normalizeBufferKm(buffer.value);
  if (!checked.ok) {
    ElMessage.warning(checked.error);
    return;
  }
  keyword.value = parsed.value;
  buffer.value = checked.value;
  emit("search", parsed.value, checked.value);
}
function pickBuffer(value: number): void {
  buffer.value = value;
}
function clearAll(): void {
  emit("clear");
}
function close(): void {
  emit("update:open", false);
}
function onKeydown(event: KeyboardEvent): void {
  if (!props.open || event.key !== "Escape") return;
  event.stopPropagation();
  close();
}
onMounted(() => document.addEventListener("keydown", onKeydown, true));
onBeforeUnmount(() => document.removeEventListener("keydown", onKeydown, true));
</script>

<template>
  <Transition name="road-drawer">
    <aside
      v-if="open"
      class="road-drawer"
      role="dialog"
      aria-modal="false"
      aria-label="按道路名查询"
    >
      <header class="road-drawer__head">
        <span class="road-drawer__code">4.1.3.1</span>
        <h2>按道路名查询</h2>
        <span class="road-drawer__meta">中心线走廊 · 空间检索</span>
        <button
          type="button"
          class="road-drawer__close"
          title="关闭（Esc）"
          aria-label="关闭"
          @click="close"
        >
          ✕
        </button>
      </header>

      <form class="road-drawer__form" @submit.prevent>
        <div class="road-drawer__field">
          <label for="road-query-keyword">道路名</label>
          <el-input
            id="road-query-keyword"
            v-model="keyword"
            size="small"
            placeholder="如「金苹路」「鲁谷路」，支持关键词"
            clearable
            @keyup.enter="submit"
          />
        </div>

        <div class="road-drawer__field">
          <label for="road-query-buffer">缓冲范围</label>
          <div class="road-drawer__buffer">
            <el-input-number
              id="road-query-buffer"
              v-model="buffer"
              size="small"
              :min="0"
              :max="MAX_BUFFER_KM"
              :step="0.025"
              :precision="3"
              controls-position="right"
              @keyup.enter="submit"
            />
            <span class="road-drawer__unit">km</span>
            <span class="road-drawer__eq">{{ bufferText(buffer) }}</span>
          </div>
        </div>
        <div class="road-drawer__presets">
          <button
            v-for="preset in BUFFER_PRESETS"
            :key="preset"
            type="button"
            class="road-drawer__preset"
            :class="{ 'is-active': buffer === preset }"
            @click="pickBuffer(preset)"
          >
            {{ preset }}
          </button>
          <span class="road-drawer__presets-hint">0 = 只要中心线</span>
        </div>

        <p class="road-drawer__tip">
          有中心线的道路按「中心线 + 缓冲」做走廊空间检索；
          没有中心线的只能按地址属性精确匹配，此时缓冲不参与检索（结果里会标注）。
        </p>

        <div class="road-drawer__actions">
          <el-button
            size="small"
            type="primary"
            :loading="state.loading"
            @click="submit"
          >
            查询
          </el-button>
          <el-button size="small" @click="clearAll">清空结果</el-button>
          <span class="road-drawer__spacer" />
          <span v-if="state.loading" class="road-drawer__status">
            正在检索…
          </span>
        </div>
      </form>

      <div class="road-drawer__result">
        <QueryResultFold
          :count="hitCount"
          :summary="hitSummary"
          unit="条"
          idle="填好道路名与缓冲后点「查询」，结果会自动展开"
          empty="这条道路没有命中要素，换个路名或缩小缓冲再试"
        >
          <RoadQueryPanel
            :state="state"
            :notice="notice"
            @search="next => emit('search', next, state.bufferKm)"
            @clear="clearAll"
            @focus="row => emit('focus', row)"
            @update:kind="kind => emit('update:kind', kind)"
          />
        </QueryResultFold>
      </div>
    </aside>
  </Transition>
</template>

<style scoped lang="scss">
.road-drawer {
  position: absolute;
  top: 56px;
  bottom: auto;
  left: 0;
  z-index: 6;
  display: flex;
  flex-direction: column;
  width: 540px;
  height: auto;
  max-height: calc(100% - 102px);
  max-width: calc(100vw - var(--dock) - 40px);
  overflow: hidden;
  color: var(--ink);
  background: var(--panel);
  border-right: 1px solid var(--line);
  border-radius: 0 12px 12px 0;
  box-shadow: 12px 0 32px rgb(0 0 0 / 38%);
  backdrop-filter: blur(8px);

  &__head {
    display: flex;
    flex: none;
    gap: 8px;
    align-items: center;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);

    h2 {
      margin: 0;
      font-size: var(--fs-title);
      font-weight: 600;
    }
  }

  &__code {
    padding: 1px 5px;
    font-size: var(--fs-code);
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 4px;
  }

  &__meta {
    flex: 1;
    font-size: var(--fs-meta);
    color: var(--muted);
  }

  &__close {
    flex: none;
    width: 24px;
    height: 24px;
    color: var(--muted);
    font-size: var(--fs-body);
    line-height: 1;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 16%);
      border-color: var(--line);
    }
  }

  &__form {
    flex: none;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
  }

  &__field {
    display: grid;
    grid-template-columns: 60px minmax(0, 1fr);
    gap: 8px;
    align-items: center;

    & + & {
      margin-top: 8px;
    }

    > label {
      flex: none;
      width: 60px;
      font-size: var(--fs-label);
      color: var(--muted);
    }

    :deep(.el-input) {
      width: 100%;
      max-width: 260px;
    }

    :deep(.el-input-number) {
      flex: none;
      width: 118px;
    }
  }

  &__buffer {
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
    white-space: nowrap;
  }

  &__unit {
    font-size: var(--fs-text);
    color: var(--muted);
  }

  &__eq {
    font-size: var(--fs-meta);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  &__presets {
    display: flex;
    flex-wrap: nowrap;
    gap: 4px;
    align-items: center;
    margin: 6px 0 0 68px;
    overflow-x: auto;
    font-size: var(--fs-code);
    color: var(--muted);
    scrollbar-width: none;
  }

  &__presets-hint {
    margin-left: 4px;
    font-size: var(--fs-code);
    color: var(--muted);
    white-space: nowrap;
  }

  &__preset {
    min-width: 42px;
    padding: 2px 6px;
    font-size: var(--fs-meta);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    background: transparent;
    border: 1px solid var(--line);
    border-radius: 5px;
    cursor: pointer;

    &:hover {
      color: var(--ink);
      background: rgb(77 127 255 / 14%);
    }

    &.is-active {
      color: #06101f;
      background: var(--accent);
      border-color: var(--accent);
    }
  }

  &__tip {
    margin: 8px 0 0 68px;
    font-size: var(--fs-meta);
    line-height: 1.6;
    color: var(--muted);
  }

  &__actions {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 10px;
    padding-left: 68px;
  }

  &__spacer {
    flex: 1;
  }

  &__status {
    font-size: var(--fs-meta);
    color: var(--accent);
  }

  &__result {
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }
}

.road-drawer-enter-active,
.road-drawer-leave-active {
  transition:
    transform 0.18s ease,
    opacity 0.18s ease;
}

.road-drawer-enter-from,
.road-drawer-leave-to {
  opacity: 0;
  transform: translateX(-16px);
}
</style>
