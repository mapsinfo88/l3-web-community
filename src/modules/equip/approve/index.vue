<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive } from "vue";
import SearchLine from "~icons/ri/search-line";
import IconCircleCheckFilled from "~icons/ri/checkbox-circle-line";
import IconCircleCloseFilled from "~icons/ri/close-circle-line";
import IconInfoFilled from "~icons/ri/information-line";
import IconSelect from "~icons/ri/check-line";
import L3State from "@/components/L3State";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { equipApproveList, type EquipPlanRow } from "@/api/equip";
import {
  EQUIP_APPROVE_COLUMNS,
  EQUIP_AUDIT_LABEL,
  EQUIP_AUDIT_LEGEND,
  MONTH_OPTIONS,
  PLAN_STATUS_OPTIONS,
  equipApproveEmptyText,
  type EquipAuditMark
} from "../config";
import { planInputsOf } from "../actions";
import {
  EQUIP_PAGE_SIZE,
  EQUIP_PAGE_SIZES,
  useEquipList
} from "../useEquipList";
import { useEquipActions } from "../useEquipActions";
import EquipTable from "../EquipTable.vue";
import EquipActionDialog from "../EquipActionDialog.vue";
defineOptions({ name: "EquipApprovePage" });
const AUDIT_ICON: Record<EquipAuditMark, typeof IconInfoFilled> = {
  none: IconInfoFilled,
  approved: IconCircleCheckFilled,
  rejected: IconCircleCloseFilled
};
const filters = reactive({
  planMan: "",
  planMonth: "" as number | "",
  isSubmit: "" as number | ""
});
const statusOptions = PLAN_STATUS_OPTIONS.filter(o => o.value !== 1);
const {
  rows,
  total,
  pageNo,
  pageSize,
  loading,
  listView,
  checkedRows,
  tableRef,
  loadList,
  search,
  onPageChange,
  onSizeChange,
  onSelectionChange,
  clearChecked,
  abort
} = useEquipList<EquipPlanRow>({
  fetch: (page, size, signal) =>
    equipApproveList(
      {
        planMan: filters.planMan.trim() || undefined,
        planMonth:
          typeof filters.planMonth === "number" ? filters.planMonth : undefined,
        isSubmit:
          typeof filters.isSubmit === "number" ? filters.isSubmit : undefined
      },
      page,
      size,
      signal
    )
});
const {
  dialogVisible,
  busy,
  pendingKey,
  pendingRowCount,
  pendingForm,
  startAction,
  confirmAction
} = useEquipActions<EquipPlanRow>({
  toInputs: planInputsOf,
  afterWrite: () => {
    clearChecked();
    void loadList();
  }
});
const countsLine = computed(
  () => `共 ${total.value} 条 · ${EQUIP_PAGE_SIZE} 条/页`
);
const tableEmptyText = computed(() => equipApproveEmptyText(filters.planMan));
onMounted(() => void loadList());
onBeforeUnmount(() => abort());
</script>

<template>
  <div class="l3-page l3-controls">
    <WorkbenchHead :counts="countsLine" title="计划审批" />

    <FilterBar>
      <label class="wb-filters__field">
        <span>计划安排人员</span>
        <el-input
          v-model="filters.planMan"
          clearable
          placeholder="计划安排人员"
          style="width: 160px"
          @keyup.enter="search"
        />
      </label>
      <label class="wb-filters__field">
        <span>月份</span>
        <el-select
          v-model="filters.planMonth"
          clearable
          placeholder="全部月份"
          style="width: 110px"
        >
          <el-option
            v-for="m in MONTH_OPTIONS"
            :key="m.value"
            :label="m.label"
            :value="m.value"
          />
        </el-select>
      </label>
      <label class="wb-filters__field">
        <span>审批状态</span>
        <el-select
          v-model="filters.isSubmit"
          clearable
          placeholder="全部"
          style="width: 120px"
        >
          <el-option
            v-for="s in statusOptions"
            :key="s.value"
            :label="s.label"
            :value="s.value"
          />
        </el-select>
      </label>
      <template #ops>
        <el-button
          :icon="SearchLine"
          :loading="loading"
          type="primary"
          @click="search"
          >查询</el-button
        >
        <el-button
          :icon="IconSelect"
          type="primary"
          @click="startAction('approve', checkedRows)"
        >
          审批
        </el-button>
      </template>
    </FilterBar>

    <p class="wb-note">
      已勾选 {{ checkedRows.length }} 条：通过或退回都要填写审批意见；
      已审完的行不能重复审批。
    </p>

    <L3State
      :view="listView"
      min-height="260px"
      show-slot-on-empty
      @retry="loadList"
    >
      <EquipTable
        ref="tableRef"
        :columns="EQUIP_APPROVE_COLUMNS"
        :empty-text="tableEmptyText"
        page="approve"
        :rows="rows"
        row-key="equipPlanId"
        @selection-change="onSelectionChange"
      />

      <PagerBar
        :page-no="pageNo"
        :page-size="pageSize"
        :page-sizes="EQUIP_PAGE_SIZES"
        :total="total"
        layout="total, sizes, prev, pager, next"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </L3State>

    <section class="equip-legend">
      <span v-for="m in EQUIP_AUDIT_LEGEND" :key="m">
        <el-icon :class="`equip-audit__${m}`">
          <component :is="AUDIT_ICON[m]" />
        </el-icon>
        {{ EQUIP_AUDIT_LABEL[m] }}
      </span>
    </section>

    <EquipActionDialog
      v-model="dialogVisible"
      :action="pendingKey"
      :busy="busy"
      :count="pendingRowCount"
      :form="pendingForm"
      @confirm="confirmAction"
    />
  </div>
</template>

<style scoped lang="scss">
.equip-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  align-items: center;
  margin-top: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  span {
    display: inline-flex;
    gap: 4px;
    align-items: center;
  }
}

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
</style>
