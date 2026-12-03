<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive } from "vue";
import SearchLine from "~icons/ri/search-line";
import IconUser from "~icons/ri/user-line";
import L3State from "@/components/L3State";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { equipTaskList, type EquipTaskRow } from "@/api/equip";
import {
  EQUIP_TASK_COLUMNS,
  IS_SEND_OPTIONS,
  MONTH_OPTIONS,
  TASK_STATUS_OPTIONS,
  equipTaskEmptyText
} from "../config";
import { taskInputsOf } from "../actions";
import {
  EQUIP_PAGE_SIZE,
  EQUIP_PAGE_SIZES,
  useEquipList
} from "../useEquipList";
import { useEquipActions } from "../useEquipActions";
import EquipTable from "../EquipTable.vue";
import EquipActionDialog from "../EquipActionDialog.vue";
defineOptions({ name: "EquipTaskPage" });
const filters = reactive({
  equipMan: "",
  planMonth: "" as number | "",
  taskStatus: "" as string,
  isSend: "" as number | ""
});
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
} = useEquipList<EquipTaskRow>({
  fetch: (page, size, signal) =>
    equipTaskList(
      {
        equipMan: filters.equipMan.trim() || undefined,
        planMonth:
          typeof filters.planMonth === "number" ? filters.planMonth : undefined,
        taskStatus: filters.taskStatus.trim() || undefined,
        isSend: typeof filters.isSend === "number" ? filters.isSend : undefined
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
} = useEquipActions<EquipTaskRow>({
  toInputs: taskInputsOf,
  afterWrite: () => {
    clearChecked();
    void loadList();
  }
});
const countsLine = computed(
  () => `共 ${total.value} 条 · ${EQUIP_PAGE_SIZE} 条/页`
);
const tableEmptyText = computed(() => equipTaskEmptyText(filters.equipMan));
onMounted(() => void loadList());
onBeforeUnmount(() => abort());
</script>

<template>
  <div class="l3-page l3-controls">
    <WorkbenchHead :counts="countsLine" title="任务管理" />

    <FilterBar>
      <label class="wb-filters__field">
        <span>设施维护人员</span>
        <el-input
          v-model="filters.equipMan"
          clearable
          placeholder="设施维护人员"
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
        <span>任务状态</span>
        <el-select
          v-model="filters.taskStatus"
          clearable
          placeholder="全部状态"
          style="width: 130px"
        >
          <el-option
            v-for="s in TASK_STATUS_OPTIONS"
            :key="s.value"
            :label="s.label"
            :value="s.value"
          />
        </el-select>
      </label>
      <label class="wb-filters__field">
        <span>是否分配</span>
        <el-select
          v-model="filters.isSend"
          clearable
          placeholder="全部"
          style="width: 120px"
        >
          <el-option
            v-for="s in IS_SEND_OPTIONS"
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
          :icon="IconUser"
          type="primary"
          @click="startAction('assign', checkedRows)"
        >
          任务分配
        </el-button>
      </template>
    </FilterBar>

    <p class="wb-note">
      已勾选
      {{ checkedRows.length }} 条：分配按勾选批量处理，已派工的行不能重复分配。
      「完成情况」取自计划，不是任务的完成率。
    </p>

    <L3State
      :view="listView"
      min-height="260px"
      show-slot-on-empty
      @retry="loadList"
    >
      <EquipTable
        ref="tableRef"
        :columns="EQUIP_TASK_COLUMNS"
        :empty-text="tableEmptyText"
        page="task"
        :rows="rows"
        row-key="equipTaskId"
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
