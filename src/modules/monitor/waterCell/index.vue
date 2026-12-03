<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import HistoryPanel from "../panels/HistoryPanel.vue";
import WaterCellPanel from "../panels/WaterCellPanel.vue";
import type { DiagramHistory } from "../panels/diagramTypes";
defineOptions({ name: "WaterCellDetailPage" });
const route = useRoute();
const code = computed(() => String(route.params.code ?? ""));
const refreshToken = ref(0);
const pick = ref<DiagramHistory | null>(null);
const extendAttr = computed(() => {
  const value = route.query.extendAttr;
  return typeof value === "string" && value ? value : undefined;
});
</script>

<template>
  <div class="water-cell-page">
    <div class="water-cell-page__bar">
      <span class="water-cell-page__code">井编号：{{ code }}</span>
      <el-button @click="refreshToken += 1">刷新实时读数</el-button>
    </div>

    <WaterCellPanel
      :code="code"
      :refresh-token="refreshToken"
      :extend-attr="extendAttr"
      :show-detail-link="false"
      @history="pick = $event"
    />

    <h3 class="monitor-panel__section">历史记录</h3>
    <HistoryPanel
      kind="well"
      :code="code"
      :initial-field="pick?.field"
      :initial-target-code="pick?.targetCode"
    />
  </div>
</template>

<style scoped lang="scss">
.water-cell-page__bar {
  align-items: center;
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}

.water-cell-page__code {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.monitor-panel__section {
  margin: 16px 0 8px;
}
</style>
