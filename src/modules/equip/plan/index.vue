<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  type Component
} from "vue";
import { ElMessage } from "element-plus";
import SearchLine from "~icons/ri/search-line";
import IconCircleCheckFilled from "~icons/ri/checkbox-circle-line";
import IconCircleCloseFilled from "~icons/ri/close-circle-line";
import IconClose from "~icons/ri/close-line";
import IconDelete from "~icons/ri/delete-bin-line";
import IconEdit from "~icons/ri/edit-line";
import IconInfoFilled from "~icons/ri/information-line";
import IconPlus from "~icons/ri/add-line";
import IconPromotion from "~icons/ri/send-plane-2-line";
import IconTickets from "~icons/ri/file-list-3-line";
import L3State from "@/components/L3State";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { isFailure } from "@/api/adapters/envelope";
import { textResult } from "@/modules/flow/actions";
import { equipPlanDetail } from "@/api/flow";
import {
  equipPlanAdd,
  equipPlanList,
  equipPlanUpdate,
  type EquipPlanRow
} from "@/api/equip";
import {
  EQUIP_AUDIT_LABEL,
  EQUIP_AUDIT_LEGEND,
  EQUIP_GEN_TASK_LABEL,
  EQUIP_GEN_TASK_LEGEND,
  EQUIP_PLAN_COLUMNS,
  MONTH_OPTIONS,
  PLAN_STATUS_OPTIONS,
  equipPlanEmptyText,
  type EquipAuditMark,
  type EquipGenTaskMark
} from "../config";
import {
  emptyEquipPlanDraft,
  equipDraftFromDetail,
  equipDraftFromRow,
  planInputsOf,
  toEquipCreateForm,
  toEquipUpdateForm,
  validateEquipPlanDraft,
  type EquipPlanDraft
} from "../actions";
import {
  EQUIP_PAGE_SIZE,
  EQUIP_PAGE_SIZES,
  useEquipList
} from "../useEquipList";
import { useEquipActions } from "../useEquipActions";
import EquipTable from "../EquipTable.vue";
import EquipActionDialog from "../EquipActionDialog.vue";
import EquipPlanDialog from "../EquipPlanDialog.vue";
defineOptions({ name: "EquipPlanPage" });
const AUDIT_ICON: Record<EquipAuditMark, Component> = {
  none: IconInfoFilled,
  approved: IconCircleCheckFilled,
  rejected: IconCircleCloseFilled
};
const GEN_ICON: Partial<Record<EquipGenTaskMark, Component>> = {
  ready: IconTickets,
  blocked: IconClose
};
const filters = reactive({
  planMan: "",
  planMonth: "" as number | "",
  isSubmit: "" as number | ""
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
} = useEquipList<EquipPlanRow>({
  fetch: (page, size, signal) =>
    equipPlanList(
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
  busy: actionBusy,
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
const planDialog = ref(false);
const planMode = ref<"create" | "edit">("create");
const planDraft = ref<EquipPlanDraft | null>(null);
const planErrors = ref<string[]>([]);
const planBusy = ref(false);
const editingId = ref("");
function openCreate() {
  planMode.value = "create";
  planDraft.value = emptyEquipPlanDraft();
  planErrors.value = [];
  editingId.value = "";
  planDialog.value = true;
}
async function openEdit() {
  if (checkedRows.value.length === 0) {
    ElMessage.info("先在列表里勾选一条计划，再点「编辑」");
    return;
  }
  if (checkedRows.value.length > 1) {
    ElMessage.info("编辑一次只能选一条计划");
    return;
  }
  const row = checkedRows.value[0];
  if (!row.equipPlanId) {
    ElMessage.warning("该行没有 Equip_Plan_ID，无法定位计划");
    return;
  }
  editingId.value = row.equipPlanId;
  const fallback = equipDraftFromRow(row);
  planDraft.value = fallback;
  planMode.value = "edit";
  planErrors.value = [];
  planDialog.value = true;
  const outcome = await equipPlanDetail(row.equipPlanId);
  if (isFailure(outcome)) {
    ElMessage.warning(`计划详情拉取失败，按列表行回填：${outcome.message}`);
    return;
  }
  planDraft.value = equipDraftFromDetail(outcome.data, fallback);
}
async function submitPlan(draft: EquipPlanDraft) {
  const errors = validateEquipPlanDraft(draft);
  planErrors.value = errors;
  if (errors.length > 0) return;
  planBusy.value = true;
  try {
    if (planMode.value === "create") {
      const outcome = await equipPlanAdd(
        toEquipCreateForm(draft, crypto.randomUUID())
      );
      if (isFailure(outcome)) {
        planErrors.value = [`添加失败：${outcome.message}`];
        return;
      }
      const data = outcome.data ?? {};
      if (data.result !== "success") {
        planErrors.value = [`添加失败：${data.message ?? "服务端未回成功"}`];
        return;
      }
      ElMessage.success(String(data.message ?? "添加成功"));
    } else {
      const outcome = await equipPlanUpdate(
        toEquipUpdateForm(draft, editingId.value)
      );
      if (isFailure(outcome)) {
        planErrors.value = [`修改失败：${outcome.message}`];
        return;
      }
      const verdict = textResult(outcome.data ?? "");
      if (verdict.state !== "success") {
        planErrors.value = [
          verdict.state === "failed"
            ? "修改失败（服务端返回「修改失败」：计划号不存在或已被删除）"
            : `修改结果未识别：「${verdict.text}」`
        ];
        return;
      }
      ElMessage.success(verdict.text);
    }
    planDialog.value = false;
    void loadList();
  } finally {
    planBusy.value = false;
  }
}
const countsLine = computed(
  () => `共 ${total.value} 条 · ${EQUIP_PAGE_SIZE} 条/页`
);
const tableEmptyText = computed(() => equipPlanEmptyText(filters.planMan));
onMounted(() => void loadList());
onBeforeUnmount(() => abort());
</script>

<template>
  <div class="l3-page l3-controls">
    <WorkbenchHead :counts="countsLine" title="计划管理" />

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
          placeholder="全部状态"
          style="width: 120px"
        >
          <el-option
            v-for="s in PLAN_STATUS_OPTIONS"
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
        <el-button :icon="IconPlus" type="primary" @click="openCreate">
          添加
        </el-button>
        <el-button :icon="IconEdit" @click="openEdit">编辑</el-button>
        <el-button
          :icon="IconDelete"
          @click="startAction('delete', checkedRows)"
        >
          删除
        </el-button>
        <el-button
          :icon="IconPromotion"
          @click="startAction('submit', checkedRows)"
        >
          提交
        </el-button>
      </template>
    </FilterBar>

    <p class="wb-note equip-plan-batch">
      已勾选 {{ checkedRows.length }} 条：「编辑」只能选一条，「删除 /
      提交」按勾选批量处理；已提交或审批通过的行不能重复操作。
    </p>

    <L3State
      :view="listView"
      min-height="260px"
      show-slot-on-empty
      @retry="loadList"
    >
      <EquipTable
        ref="tableRef"
        :columns="EQUIP_PLAN_COLUMNS"
        :empty-text="tableEmptyText"
        page="plan"
        :rows="rows"
        row-key="equipPlanId"
        @generate-task="row => startAction('generateTask', [row])"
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
        <el-icon :class="`equip-audit__${m}`"
          ><component :is="AUDIT_ICON[m]"
        /></el-icon>
        {{ EQUIP_AUDIT_LABEL[m] }}
      </span>
      <span v-for="m in EQUIP_GEN_TASK_LEGEND" :key="m">
        <el-icon v-if="GEN_ICON[m]" :class="`equip-gen__${m}`">
          <component :is="GEN_ICON[m]" />
        </el-icon>
        {{ EQUIP_GEN_TASK_LABEL[m] }}
      </span>
    </section>

    <EquipActionDialog
      v-model="dialogVisible"
      :action="pendingKey"
      :busy="actionBusy"
      :count="pendingRowCount"
      :form="pendingForm"
      @confirm="confirmAction"
    />

    <EquipPlanDialog
      v-model="planDialog"
      :busy="planBusy"
      :errors="planErrors"
      :initial="planDraft"
      :mode="planMode"
      @submit="submitPlan"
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

.equip-gen {
  &__ready {
    color: var(--el-color-primary);
  }

  &__blocked {
    color: var(--el-text-color-placeholder);
  }

  &__done {
    color: var(--el-color-success);
  }
}
</style>
