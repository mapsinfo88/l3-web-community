<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import ValveConsole from "./ValveConsole.vue";
import type { StateView } from "@/api/adapters/uiState";
import type { FocusField } from "@/shared/gis/layers/focus";
import type { ExtentStats } from "./extentStats";
import { findQueryMenuItem, type QueryMode } from "./queryMenu";
const props = defineProps<{
  mode: QueryMode;
  pipesView: StateView;
  pointsView: StateView;
  devicesView: StateView;
  districtView: StateView;
  pipeCount: number;
  pointCount: number;
  deviceCount: number;
  deviceNote: string;
  districtCount: number;
  stats: ExtentStats;
  loading: boolean;
}>();
const emit = defineEmits<{
  (e: "retry"): void;
  (e: "reload"): void;
  (e: "locate", by: FocusField, value: string): void;
}>();
const item = computed(() => findQueryMenuItem(props.mode));
const isLocate = computed(() =>
  (["objectid", "pno", "device"] as string[]).includes(props.mode)
);
const queryText = ref("");
const queryBy = ref<FocusField>("objectid");
watch(
  () => props.mode,
  next => {
    if (isLocate.value) queryBy.value = next as FocusField;
  },
  { immediate: true }
);
const queryHint = computed(() => {
  if (queryBy.value === "pno") return "按 PNO 定位（只有管点有编号）";
  if (queryBy.value === "device")
    return "按设备编号定位（台账 code，只找监测设备）";
  return "按 OBJECTID 定位（管段或管点都可以）";
});
function locate(): void {
  const value = queryText.value.trim();
  if (!value) {
    ElMessage.warning("请输入要定位的标识");
    return;
  }
  emit("locate", queryBy.value, value);
}
</script>

<template>
  <div class="gis-query">
    <div class="gis-query__headline">
      <span v-if="item?.code" class="gis-query__code">{{ item.code }}</span>
      <h3>{{ item?.title ?? "查询统计" }}</h3>
      <el-tag v-if="item?.status === 'planned'" size="small" type="info">
        待接入
      </el-tag>
    </div>

    <section v-if="isLocate" class="gis-query__block">
      <div class="locate">
        <el-select v-model="queryBy" size="small" class="locate__by">
          <el-option label="OBJECTID" value="objectid" />
          <el-option label="PNO" value="pno" />
          <el-option label="设备编号" value="device" />
        </el-select>
        <el-input
          v-model="queryText"
          size="small"
          class="locate__input"
          :placeholder="queryHint"
          clearable
          @keyup.enter="locate"
        />
        <el-button size="small" @click="locate">定位</el-button>
      </div>
      <p class="gis-query__tip">
        只在已装载的要素里找；图层被取消勾选时会自动亮出来。
      </p>
    </section>

    <ValveConsole
      v-else-if="mode === 'valves'"
      @locate="objectid => emit('locate', 'objectid', objectid)"
    />

    <section v-else-if="mode === 'loadState'" class="gis-query__block">
      <div class="gis-query__head">
        <h3>装载状态</h3>
        <el-button size="small" text :loading="loading" @click="emit('reload')">
          重新装载
        </el-button>
      </div>
      <L3State :view="pipesView" min-height="40px" @retry="emit('retry')">
        <p class="count">管线 {{ pipeCount }} 条</p>
      </L3State>
      <L3State :view="pointsView" min-height="40px" @retry="emit('retry')">
        <p class="count">管点 {{ pointCount }} 个</p>
      </L3State>
      <L3State :view="devicesView" min-height="40px" @retry="emit('retry')">
        <p class="count">监测设备 {{ deviceCount }} 个</p>
        <p v-if="deviceNote" class="count count--note">{{ deviceNote }}</p>
      </L3State>
      <L3State :view="districtView" min-height="40px" @retry="emit('retry')">
        <p class="count">区界 {{ districtCount }} 面</p>
      </L3State>
    </section>

    <section v-else-if="mode === 'extentStats'" class="gis-query__block">
      <template v-if="stats.loaded">
        <dl class="stats">
          <div>
            <dt>管段</dt>
            <dd>{{ stats.pipeCount }} 条</dd>
          </div>
          <div>
            <dt>管点</dt>
            <dd>{{ stats.pointCount }} 个</dd>
          </div>
          <div>
            <dt>其中阀门</dt>
            <dd>{{ stats.valveCount }} 个</dd>
          </div>
        </dl>
        <ul class="stats__bands">
          <li v-for="band in stats.byDiameter" :key="band.label">
            <span>{{ band.label }}</span>
            <span>{{ band.count }}</span>
          </li>
        </ul>
        <p class="gis-query__tip">
          这是「当前视野」的轻量计数，不是全网统计报表；随地图平移实时变。
        </p>
      </template>
      <p v-else class="stats__note">图层还在装载，出数之前不摆"0"。</p>
    </section>

    <section v-else-if="item?.status === 'planned'" class="gis-query__planned">
      <p class="gis-query__planned-lead">本项在当前版本尚未接入。</p>
      <dl>
        <div v-if="item.blocker">
          <dt>当前阻塞</dt>
          <dd>{{ item.blocker }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<style scoped lang="scss">
.gis-query {
  &__headline {
    display: flex;
    gap: 7px;
    align-items: center;
    margin-bottom: 10px;

    h3 {
      margin: 0;
      font-size: var(--fs-title);
      font-weight: 600;
      color: var(--ink);
    }
  }

  &__code {
    padding: 1px 5px;
    font-size: var(--fs-code);
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 4px;
  }

  &__block + &__block {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }

  :deep(.gis-valves) {
    margin-top: 0;
    padding-top: 0;
    border-top: 0;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  &__tip {
    margin: 6px 0 0;
    font-size: var(--fs-text);
    line-height: 1.6;
    color: var(--muted);
  }

  &__planned {
    font-size: var(--fs-label);
    line-height: 1.7;
    color: var(--muted);

    &-lead {
      margin: 0 0 10px;
    }

    dl {
      margin: 0;

      div {
        display: flex;
        gap: 8px;
        padding: 4px 0;
        border-top: 1px dashed var(--line);
      }

      dt {
        flex: none;
        width: 62px;
        color: var(--muted);
      }

      dd {
        margin: 0;
        color: var(--ink);
      }
    }
  }
}

.locate {
  display: flex;
  gap: 6px;

  &__by {
    width: 102px;
    flex: none;
  }

  &__input {
    flex: 1;
    min-width: 0;
  }
}

.count {
  margin: 0;
  font-size: var(--fs-body);
  color: var(--ink);

  &--note {
    margin: 2px 0 0;
    font-size: var(--fs-text);
    line-height: 1.5;
    color: var(--muted);
  }
}

.stats {
  margin: 0;

  div {
    display: flex;
    gap: 8px;
    padding: 1px 0;
    font-size: var(--fs-body);
  }

  dt {
    flex: none;
    width: 64px;
    color: var(--muted);
  }

  dd {
    margin: 0;
  }

  &__bands {
    margin: 8px 0 0;
    padding: 8px 0 0;
    list-style: none;
    border-top: 1px dashed rgb(38 54 92 / 60%);

    li {
      display: flex;
      justify-content: space-between;
      padding: 1px 0;
      font-size: var(--fs-text);
      color: var(--muted);
    }
  }

  &__note {
    margin: 6px 0 0;
    font-size: var(--fs-text);
    color: var(--muted);
  }
}
</style>
