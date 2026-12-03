<script setup lang="ts">
import { ref } from "vue";
import AreaCell from "@/shared/gis/scope/AreaCell.vue";
import { showValue } from "@/shared/workbench/display";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import IconCircleCheckFilled from "~icons/ri/checkbox-circle-line";
import IconCircleCloseFilled from "~icons/ri/close-circle-line";
import IconClose from "~icons/ri/close-line";
import IconInfoFilled from "~icons/ri/information-line";
import IconTickets from "~icons/ri/file-list-3-line";
import {
  EQUIP_AUDIT_LABEL,
  EQUIP_DELAY_DOMAIN,
  EQUIP_GEN_TASK_LABEL,
  equipAuditMark,
  equipGenTaskMark,
  equipMonthText,
  equipScopeLabels,
  equipSelectionDisabled,
  equipSendText,
  type EquipColumn,
  type EquipPageKey
} from "./config";
type AnyRow = Record<string, any>;
const props = defineProps<{
  columns: EquipColumn[];
  rows: AnyRow[];
  page: EquipPageKey;
  rowKey: string;
  emptyText: string;
}>();
const emit = defineEmits<{
  "selection-change": [rows: AnyRow[]];
  "generate-task": [row: AnyRow];
}>();
const tableRef = ref<{
  clearSelection: () => void;
} | null>(null);
const selectable = (row: AnyRow) => !equipSelectionDisabled(props.page, row);
function genTaskOf(row: AnyRow) {
  return equipGenTaskMark(row.isSubmit, row.generateTaskStatus);
}
defineExpose({
  clearSelection: () => tableRef.value?.clearSelection()
});
</script>

<template>
  <el-table
    ref="tableRef"
    :data="rows"
    :empty-text="emptyText"
    border
    class="wb-table l3-table equip-table"
    size="small"
    :row-key="props.rowKey"
    @selection-change="emit('selection-change', $event)"
  >
    <el-table-column :selectable="selectable" type="selection" width="46" />
    <el-table-column
      v-for="col in columns"
      :key="col.key"
      :align="col.align"
      :label="col.label"
      :min-width="col.minWidth"
      :show-overflow-tooltip="col.showOverflowTooltip"
      :width="col.width"
    >
      <template #default="{ row }">
        <template v-if="col.kind === 'text'">
          {{ showValue(row[col.prop ?? col.key]) }}
        </template>
        <template v-else-if="col.kind === 'month'">
          {{ equipMonthText(row.planMonth, col.monthSuffix ?? "月") }}
        </template>
        <el-icon
          v-else-if="col.kind === 'audit' && equipAuditMark(row.isSubmit)"
          :class="`equip-audit__${equipAuditMark(row.isSubmit)}`"
          :data-mark="equipAuditMark(row.isSubmit)"
          :title="EQUIP_AUDIT_LABEL[equipAuditMark(row.isSubmit)!]"
        >
          <IconInfoFilled v-if="equipAuditMark(row.isSubmit) === 'none'" />
          <IconCircleCheckFilled
            v-else-if="equipAuditMark(row.isSubmit) === 'approved'"
          />
          <IconCircleCloseFilled
            v-else-if="equipAuditMark(row.isSubmit) === 'rejected'"
          />
        </el-icon>
        <template v-else-if="col.kind === 'area'">
          <AreaCell
            :area="row.equipArea"
            :labels="equipScopeLabels"
            :line="row.equipLine"
            :map-scope="row.mapScope"
          />
        </template>
        <template v-else-if="col.kind === 'send'">
          <span
            :class="{
              'equip-send__bad': equipSendText(row.isSend) === '数据有误'
            }"
            data-testid="equip-send"
          >
            {{ equipSendText(row.isSend) }}
          </span>
        </template>
        <template v-else-if="col.kind === 'delay'">
          <el-tooltip
            v-if="Number(row.isDelay) === 1"
            :content="row.delayReason || '已超过要求完成时间'"
            placement="top"
            :show-after="300"
          >
            <StatusTag :domain="EQUIP_DELAY_DOMAIN" value="1" />
          </el-tooltip>
          <span v-else class="equip-delay__none">—</span>
        </template>
        <template v-else-if="col.kind === 'genTask'">
          <el-button
            v-if="genTaskOf(row) === 'ready'"
            :title="`${EQUIP_GEN_TASK_LABEL.ready}：点击生成`"
            class="equip-gen__ready"
            data-testid="equip-gen-ready"
            link
            @click.stop="emit('generate-task', row)"
          >
            <IconTickets />
          </el-button>
          <span
            v-else-if="genTaskOf(row) === 'done'"
            class="equip-gen__done"
            :title="EQUIP_GEN_TASK_LABEL.done"
            data-testid="equip-gen-done"
            >{{ EQUIP_GEN_TASK_LABEL.done }}</span
          >
          <el-icon
            v-else
            :title="EQUIP_GEN_TASK_LABEL.blocked"
            class="equip-gen__blocked"
          >
            <IconClose />
          </el-icon>
        </template>
      </template>
    </el-table-column>
  </el-table>
</template>

<style scoped lang="scss">
.equip-audit {
  &__none {
    color: var(--el-color-primary);
  }

  &__approved {
    color: var(--el-color-success);
  }

  &__rejected {
    color: var(--el-color-danger);
  }
}

.equip-gen {
  &__ready {
    color: var(--el-color-primary);
  }

  &__blocked {
    color: var(--el-text-color-placeholder);
  }

  &__done {
    font-size: 12px;
    color: var(--el-color-success);
  }
}

.equip-delay__none {
  color: var(--el-text-color-placeholder);
}

.equip-send__bad {
  color: var(--el-color-warning);
}
</style>
