<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DEFAULT_BATCH_RADIUS_M,
  MAX_BATCH_RADIUS_M,
  MIN_BATCH_RADIUS_M,
  type BufferMembership
} from "@/shared/gis/analysis/spi";
import { CLEARANCE_LIMITS } from "@/shared/gis/analysis/measure";
import { buildCsv, csvBlob, csvFileName } from "@/shared/gis/export/csv";
import { saveBlob } from "@/api/adapters/binary";
import { isBatchKind, type AnalysisReadout } from "./analysisSession";
import type { ValvePlanUiState } from "./valvePlan";
const props = withDefaults(
  defineProps<{
    readout: AnalysisReadout | null;
    roads?: readonly string[];
    plan?: ValvePlanUiState | null;
  }>(),
  { roads: () => [], plan: null }
);
const emit = defineEmits<{
  (e: "reset"): void;
  (e: "toggle-failed", nodeId: string): void;
  (e: "radius", radiusM: number): void;
  (e: "membership", membership: BufferMembership): void;
  (e: "buffer-road", road: string): void;
  (e: "cover-draw"): void;
  (e: "cover-viewport"): void;
  (e: "batch-radius", radiusM: number): void;
  (e: "plan-save", name: string): void;
  (e: "plan-open", name: string): void;
  (e: "plan-delete", name: string): void;
  (e: "plan-refresh"): void;
}>();
const CSV_NAMES: Record<string, string> = {
  connectivity: "连通路径",
  cover: "覆土深度",
  buffer: "缓冲区",
  verticalBatch: "垂距批量",
  clearanceBatch: "净距批量"
};
const BATCH_MIN_M = MIN_BATCH_RADIUS_M;
const BATCH_MAX_M = MAX_BATCH_RADIUS_M;
const ROW_LIMIT = CLEARANCE_LIMITS.recordByDist;
const table = computed(() => props.readout?.table ?? null);
const visibleRows = computed(() => table.value?.rows.slice(0, ROW_LIMIT) ?? []);
const truncated = computed(() => (table.value?.rows.length ?? 0) > ROW_LIMIT);
function isBadRow(row: Record<string, string | number>): boolean {
  return String(row["verdict"] ?? "").startsWith("不达标");
}
function onRadius(value: number | undefined): void {
  if (typeof value !== "number" || !Number.isFinite(value)) return;
  if (value === props.readout?.bufferRadiusM) return;
  emit("radius", value);
}
function onMembership(value: string | number | boolean): void {
  if (value === "intersects" || value === "contains") {
    emit("membership", value);
  }
}
function onRoad(value: unknown): void {
  if (typeof value === "string" && value.length > 0) {
    emit("buffer-road", value);
  }
}
function onBatchRadius(value: number | undefined): void {
  if (typeof value !== "number" || !Number.isFinite(value)) return;
  if (value === props.readout?.batchRadiusM) return;
  emit("batch-radius", value);
}
function exportCsv(): void {
  const source = table.value;
  const readout = props.readout;
  if (!source || !readout || !source.rows.length) return;
  const csv = buildCsv(source.columns, source.rows);
  const base = CSV_NAMES[readout.kind] ?? readout.kind;
  saveBlob(csvBlob(csv), csvFileName(base));
}
function valveTag(
  kind: "boundary" | "ineffective",
  line: AnalysisReadout["valves"][number]
): string {
  if (kind === "ineffective") {
    return line.faulty ? "库内故障" : "人工标记失效";
  }
  if (line.alreadyClosed) return "已关闭";
  return "待关闭";
}
function tagClass(
  kind: "boundary" | "ineffective",
  line: AnalysisReadout["valves"][number]
): string {
  if (kind === "ineffective") return "is-bad";
  return line.alreadyClosed ? "is-muted" : "is-warn";
}
const draftName = ref("");
const lastDefaultName = ref("");
watch(
  () => props.plan?.defaultName ?? "",
  next => {
    if (draftName.value === lastDefaultName.value) draftName.value = next;
    lastDefaultName.value = next;
  },
  { immediate: true }
);
const PLAN_ROW_LIMIT = 8;
const planRows = computed(
  () => props.plan?.rows.slice(0, PLAN_ROW_LIMIT) ?? []
);
</script>

<template>
  <section
    v-if="props.readout"
    class="analysis-panel"
    data-analysis="panel"
    :data-step="props.readout.step"
  >
    <p class="analysis-panel__title">{{ props.readout.title }}</p>
    <p class="analysis-panel__hint" data-analysis="hint">
      {{ props.readout.hint }}
    </p>
    <p v-if="props.readout.error" class="analysis-panel__error" role="alert">
      {{ props.readout.error }}
    </p>

    <div
      v-if="props.readout.kind === 'cover'"
      class="analysis-panel__controls"
      data-analysis="cover-controls"
    >
      <el-button
        size="small"
        type="primary"
        data-analysis="cover-draw"
        @click="emit('cover-draw')"
      >
        绘制范围
      </el-button>
      <el-button
        size="small"
        data-analysis="cover-viewport"
        @click="emit('cover-viewport')"
      >
        当前视野
      </el-button>
    </div>

    <div
      v-if="props.readout.kind === 'buffer'"
      class="analysis-panel__controls is-buffer"
      data-analysis="buffer-controls"
    >
      <div class="field">
        <label>半径(m)</label>
        <el-input-number
          :model-value="props.readout.bufferRadiusM ?? 500"
          size="small"
          :min="1"
          :max="50000"
          :step="50"
          controls-position="right"
          data-analysis="buffer-radius"
          @change="onRadius"
        />
      </div>
      <div class="field">
        <label>成员</label>
        <el-radio-group
          :model-value="props.readout.bufferMembership ?? 'intersects'"
          size="small"
          data-analysis="buffer-membership"
          @change="onMembership"
        >
          <el-radio-button value="intersects">相交</el-radio-button>
          <el-radio-button value="contains">全包含</el-radio-button>
        </el-radio-group>
      </div>
      <div class="field is-wide">
        <label>道路</label>
        <el-select
          :model-value="props.readout.bufferRoad ?? ''"
          size="small"
          filterable
          clearable
          placeholder="按道路名缓冲（可选）"
          popper-class="gis-analysis-popper"
          data-analysis="buffer-road"
          @change="onRoad"
        >
          <el-option
            v-for="road in props.roads"
            :key="road"
            :label="road"
            :value="road"
          />
        </el-select>
      </div>
    </div>

    <div
      v-if="isBatchKind(props.readout.kind)"
      class="analysis-panel__controls is-batch"
      data-analysis="batch-controls"
    >
      <div class="field">
        <label>邻域半径(m)</label>
        <el-input-number
          :model-value="props.readout.batchRadiusM ?? DEFAULT_BATCH_RADIUS_M"
          size="small"
          :min="BATCH_MIN_M"
          :max="BATCH_MAX_M"
          :step="1"
          controls-position="right"
          data-analysis="batch-radius"
          @change="onBatchRadius"
        />
      </div>
      <p class="analysis-panel__basis" data-analysis="batch-base">
        {{
          props.readout.batchBaseId
            ? `基准管段 ${props.readout.batchBaseId} · 列的是它${props.readout.batchGapLabel}不达标的邻管`
            : "还没选基准线：点图中一根管段开始普查"
        }}
      </p>
    </div>

    <dl v-if="props.readout.lines.length" class="analysis-panel__stats">
      <div v-for="item in props.readout.lines" :key="item.label" class="row">
        <dt>{{ item.label }}</dt>
        <dd :class="`is-${item.level}`">{{ item.value }}</dd>
      </div>
    </dl>

    <template v-if="props.readout.step === 'done'">
      <template v-if="props.readout.oneTimeText">
        <div class="analysis-panel__head">
          <h4>一次关阀（爆管两端）</h4>
          <span class="analysis-panel__count">
            {{ props.readout.oneTimeValves.length }} 个阀
          </span>
        </div>
        <p class="analysis-panel__note">{{ props.readout.oneTimeText }}</p>
        <ul v-if="props.readout.oneTimeValves.length" class="valves">
          <li
            v-for="line in props.readout.oneTimeValves"
            :key="`one-${line.nodeId}`"
          >
            <span class="valves__name">{{ line.label }}</span>
            <span class="valves__tag" :class="tagClass('boundary', line)">
              {{ valveTag("boundary", line) }}
            </span>
            <span class="valves__state">{{ line.stateText }}</span>
          </li>
        </ul>
      </template>

      <template
        v-if="
          props.readout.kind === 'connectivity' ||
          props.readout.kind === 'burst' ||
          props.readout.kind === 'valve'
        "
      >
        <div class="analysis-panel__head">
          <h4>围界阀（二次关阀建议）</h4>
          <span class="analysis-panel__count" data-analysis="boundary-count">
            {{ props.readout.valves.length }} 个
          </span>
        </div>
        <p v-if="!props.readout.valves.length" class="analysis-panel__note">
          围界搜索没有遇到阀门：该连通块无法用阀门隔离。
        </p>
        <ul v-else class="valves">
          <li v-for="line in props.readout.valves" :key="line.nodeId">
            <span class="valves__name">{{ line.label }}</span>
            <span class="valves__tag" :class="tagClass('boundary', line)">
              {{ valveTag("boundary", line) }}
            </span>
            <span class="valves__state">{{ line.stateText }}</span>
            <button
              v-if="line.canToggleFailed"
              type="button"
              class="valves__toggle"
              :data-valve-toggle="line.nodeId"
              @click="emit('toggle-failed', line.nodeId)"
            >
              {{ line.failed ? "撤销失效" : "标记失效" }}
            </button>
          </li>
        </ul>
      </template>

      <template v-if="props.readout.ineffectiveValves.length">
        <div class="analysis-panel__head">
          <h4>已穿透阀门</h4>
          <span class="analysis-panel__count">
            {{ props.readout.ineffectiveValves.length }} 个
          </span>
        </div>
        <p class="analysis-panel__note">
          故障或人工标记失效的阀门不能作为关阀依据，规划时按穿透处理。
        </p>
        <ul class="valves">
          <li
            v-for="line in props.readout.ineffectiveValves"
            :key="`bad-${line.nodeId}`"
          >
            <span class="valves__name">{{ line.label }}</span>
            <span class="valves__tag" :class="tagClass('ineffective', line)">
              {{ valveTag("ineffective", line) }}
            </span>
            <span class="valves__state">{{ line.stateText }}</span>
            <button
              v-if="line.canToggleFailed && line.failed"
              type="button"
              class="valves__toggle"
              :data-valve-toggle="line.nodeId"
              @click="emit('toggle-failed', line.nodeId)"
            >
              撤销失效
            </button>
          </li>
        </ul>
      </template>

      <template v-if="table">
        <div class="analysis-panel__head">
          <h4>结果明细</h4>
          <span class="analysis-panel__count" data-analysis="table-count">
            {{ table.rows.length }} 行
          </span>
          <el-button
            size="small"
            class="analysis-panel__export"
            data-analysis="export"
            :disabled="!table.rows.length"
            @click="exportCsv"
          >
            导出 CSV
          </el-button>
        </div>
        <p v-if="!table.rows.length" class="analysis-panel__note">
          没有命中行：调大半径，或换个对象/范围再试。
        </p>
        <div v-else class="analysis-panel__table-wrap" data-analysis="table">
          <table class="result-table">
            <thead>
              <tr>
                <th v-for="col in table.columns" :key="col.key">
                  {{ col.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, index) in visibleRows"
                :key="index"
                :class="{ 'is-bad': isBadRow(row) }"
              >
                <td v-for="col in table.columns" :key="col.key">
                  {{ row[col.key] }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="truncated" class="analysis-panel__note">
          仅显示前 {{ ROW_LIMIT }} 行（共 {{ table.rows.length }} 行），导出 CSV
          含全部。
        </p>
      </template>

      <ul v-if="props.readout.warnings.length" class="warnings">
        <li v-for="warning in props.readout.warnings" :key="warning">
          {{ warning }}
        </li>
      </ul>
      <p v-if="props.readout.disclaimer" class="analysis-panel__disclaimer">
        {{ props.readout.disclaimer }}
      </p>
    </template>

    <div v-if="props.plan?.enabled" class="plan-box" data-plan="box">
      <div class="plan-box__head">
        <h4>预案</h4>
        <el-button
          size="small"
          text
          data-plan="reload"
          :disabled="props.plan.listLoading || props.plan.busy"
          @click="emit('plan-refresh')"
        >
          {{ props.plan.listLoading ? "读取中…" : "刷新列表" }}
        </el-button>
      </div>

      <p v-if="props.plan.source" class="plan-box__from" data-plan="from">
        当前结果是预案「{{ props.plan.source.name }}」在
        {{ props.plan.source.createdAt }} 存的快照，不按现网重算。
      </p>
      <ul v-if="props.plan.notes.length" class="plan-box__notes">
        <li v-for="note in props.plan.notes" :key="note" data-plan="note">
          {{ note }}
        </li>
      </ul>

      <div class="plan-box__save">
        <el-input
          v-model="draftName"
          size="small"
          maxlength="64"
          placeholder="预案名称"
          data-plan="name"
          :disabled="!props.plan.canSave || props.plan.busy"
        />
        <el-button
          size="small"
          type="primary"
          data-plan="save"
          :disabled="!props.plan.canSave || props.plan.busy"
          :loading="props.plan.busy"
          @click="emit('plan-save', draftName)"
        >
          保存
        </el-button>
      </div>
      <p v-if="!props.plan.canSave" class="analysis-panel__note">
        点完两根（爆管管段 + 水源侧端点）出结果后才能存预案。
      </p>

      <p v-if="props.plan.error" class="plan-box__error" data-plan="error">
        {{ props.plan.error }}
      </p>
      <p
        v-if="props.plan.listError"
        class="plan-box__error"
        data-plan="list-error"
      >
        预案列表没读到：{{ props.plan.listError }}
      </p>

      <ul v-if="planRows.length" class="plan-box__list" data-plan="list">
        <li v-for="row in planRows" :key="row.name" class="plan-box__row">
          <span class="plan-box__name" :title="row.edgeId ?? ''">
            {{ row.name }}
          </span>
          <span class="plan-box__time">{{ row.createdAt }}</span>
          <span v-if="row.createdBy" class="plan-box__by">
            {{ row.createdBy }}
          </span>
          <button
            type="button"
            class="plan-box__act"
            data-plan="open"
            :disabled="props.plan.busy"
            @click="emit('plan-open', row.name)"
          >
            打开
          </button>
          <button
            type="button"
            class="plan-box__act is-bad"
            data-plan="delete"
            :disabled="props.plan.busy"
            @click="emit('plan-delete', row.name)"
          >
            删除
          </button>
        </li>
      </ul>
      <p v-else-if="!props.plan.listLoading" class="analysis-panel__note">
        还没有存过这一类的预案。
      </p>
    </div>

    <template v-if="props.readout.step === 'done'">
      <el-button
        size="small"
        class="analysis-panel__reset"
        @click="emit('reset')"
      >
        重新选择
      </el-button>
    </template>
  </section>
</template>

<style scoped lang="scss">
.analysis-panel {
  font-size: 12px;

  &__title {
    margin: 0 0 4px;
    color: var(--ink);
    font-size: 13px;
  }

  &__hint {
    margin: 0 0 8px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }

  &__error {
    margin: 0 0 8px;
    padding: 6px 8px;
    color: #ffd0c4;
    font-size: 11px;
    line-height: 1.6;
    background: rgb(120 46 30 / 45%);
    border-radius: 6px;
  }

  &__controls {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 0 0 8px;

    &.is-buffer {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }

    .field {
      display: flex;
      gap: 6px;
      align-items: center;

      > label {
        flex: none;
        width: 48px;
        color: var(--muted);
        font-size: 11px;
      }

      &.is-wide {
        :deep(.el-select) {
          flex: 1;
          min-width: 0;
        }
      }
    }

    :deep(.el-input-number) {
      width: 130px;
    }

    .analysis-panel__basis {
      flex: 1 1 100%;
      margin: 0;
      color: var(--muted);
      font-size: 11px;
      line-height: 1.5;
    }
  }

  &__stats {
    margin: 0 0 8px;
  }

  &__head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 10px 0 4px;
    padding-top: 8px;
    border-top: 1px solid var(--line);

    h4 {
      margin: 0;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
    }
  }

  &__count {
    color: var(--muted);
    font-size: 11px;
  }

  &__export {
    margin-left: auto;
  }

  &__note {
    margin: 0 0 6px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }

  &__table-wrap {
    max-height: 264px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: 6px;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;

    &::-webkit-scrollbar {
      width: 4px;
      height: 4px;
    }

    &::-webkit-scrollbar-thumb {
      border-radius: 2px;
      background: var(--line);
    }
  }

  &__disclaimer {
    margin: 8px 0 0;
    color: #d9a441;
    font-size: 11px;
    line-height: 1.6;
  }

  &__reset {
    margin-top: 10px;
  }

  .row {
    display: flex;
    gap: 8px;
    padding: 2px 0;
    font-size: 12px;
    border-bottom: 1px dashed rgb(38 54 92 / 60%);

    dt {
      flex: none;
      width: 96px;
      color: var(--muted);
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .is-warn {
      color: #ff9f87;
    }

    .is-muted {
      color: var(--muted);
    }
  }

  .result-table {
    width: 100%;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    border-collapse: collapse;

    th,
    td {
      padding: 3px 6px;
      text-align: left;
      white-space: nowrap;
      border-bottom: 1px solid rgb(38 54 92 / 45%);
    }

    th {
      position: sticky;
      top: 0;
      z-index: 1;
      color: var(--muted);
      font-weight: 600;
      background: rgb(24 32 50 / 98%);
    }

    td {
      color: var(--ink);
    }

    tr.is-bad td {
      color: #ffb27a;
      background: rgb(210 120 40 / 12%);
    }
  }

  .valves {
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 4px 0;
      border-bottom: 1px dashed rgb(38 54 92 / 60%);
    }

    &__name {
      color: var(--ink);
    }

    &__tag {
      padding: 1px 5px;
      font-size: 10px;
      border-radius: 5px;

      &.is-warn {
        color: #ffd0c4;
        background: rgb(120 46 30 / 45%);
      }

      &.is-muted {
        color: var(--muted);
        background: rgb(38 54 92 / 45%);
      }

      &.is-bad {
        color: #cdd3e0;
        background: rgb(70 76 92 / 55%);
      }
    }

    &__state {
      color: var(--muted);
      font-size: 11px;
    }

    &__toggle {
      margin-left: auto;
      padding: 1px 6px;
      color: #9ec1ff;
      font-size: 11px;
      background: transparent;
      border: 1px solid rgb(77 127 255 / 45%);
      border-radius: 5px;
      cursor: pointer;

      &:hover {
        background: rgb(77 127 255 / 15%);
      }
    }
  }

  .warnings {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;

    li {
      margin-top: 4px;
      padding: 3px 6px;
      color: #ffd0c4;
      font-size: 11px;
      line-height: 1.6;
      background: rgb(120 46 30 / 35%);
      border-radius: 6px;
    }
  }

  .plan-box {
    margin-top: 10px;
    padding: 8px;
    background: rgb(20 28 48 / 60%);
    border: 1px solid #26365c;
    border-radius: 8px;

    &__head {
      display: flex;
      gap: 6px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;

      h4 {
        margin: 0;
        color: var(--ink);
        font-size: 12px;
        font-weight: 600;
      }
    }

    &__from {
      margin: 0 0 6px;
      padding: 4px 6px;
      color: #ffe6a8;
      font-size: 11px;
      line-height: 1.6;
      background: rgb(120 96 30 / 35%);
      border-radius: 6px;
    }

    &__notes {
      margin: 0 0 6px;
      padding: 0;
      list-style: none;

      li {
        margin-top: 4px;
        padding: 3px 6px;
        color: #ffd0c4;
        font-size: 11px;
        line-height: 1.6;
        background: rgb(120 46 30 / 35%);
        border-radius: 6px;
      }
    }

    &__save {
      display: flex;
      gap: 6px;
      align-items: center;

      :deep(.el-input) {
        flex: 1 1 auto;
        min-width: 0;
      }
    }

    &__error {
      margin: 6px 0 0;
      padding: 4px 6px;
      color: #ffd0c4;
      font-size: 11px;
      line-height: 1.6;
      background: rgb(120 46 30 / 45%);
      border-radius: 6px;
    }

    &__list {
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }

    &__row {
      display: flex;
      gap: 6px;
      align-items: center;
      padding: 3px 0;
      border-top: 1px solid rgb(38 54 92 / 60%);

      &:first-child {
        border-top: 0;
      }
    }

    &__name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      color: var(--ink);
      font-size: 11px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__time,
    &__by {
      flex: none;
      color: var(--muted);
      font-size: 10px;
    }

    &__act {
      flex: none;
      padding: 2px 6px;
      color: #8fb4ff;
      font-size: 11px;
      background: rgb(77 127 255 / 12%);
      border: 1px solid #26365c;
      border-radius: 5px;
      cursor: pointer;

      &:hover:not(:disabled) {
        background: rgb(77 127 255 / 22%);
      }

      &:disabled {
        color: var(--muted);
        cursor: not-allowed;
        opacity: 0.55;
      }

      &.is-bad {
        color: #ffb0a0;
        background: rgb(120 46 30 / 30%);
      }
    }
  }
}
</style>

<style lang="scss">
.gis-analysis-popper.el-popper {
  color: #cdd3e0;
  background: #141c30;
  border: 1px solid #26365c;

  .el-popper__arrow::before {
    background: #141c30;
    border-color: #26365c;
  }

  .el-select-dropdown__item {
    color: #cdd3e0;

    &.is-hovering,
    &:hover {
      background: rgb(77 127 255 / 16%);
    }

    &.is-selected {
      color: #8fb4ff;
      font-weight: 600;
    }
  }

  .el-select-dropdown__empty {
    color: #8b93a7;
  }
}
</style>
