<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemDeptDelete,
  systemDeptDisable,
  systemDeptGet,
  systemDeptSave,
  systemDeptTree,
  systemPostList,
  type DeptDTO,
  type DeptNode
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { buildDeptTree, deptParentLabel, type DeptTreeNode } from "./tree";
import {
  DEPT_GATE,
  DRAFT_ID,
  EMPTY_DEPT_FORM,
  attachDraft,
  buildDeptPayload,
  enabledChildCount,
  formForCreate,
  formFromDept,
  isDraftRow,
  parentOptions,
  validateDeptForm,
  type DeptFormValues
} from "./edit";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiAddLine from "~icons/ri/add-line";
import RiEditLine from "~icons/ri/edit-line";
import RiEyeLine from "~icons/ri/eye-line";
import RiNodeTree from "~icons/ri/node-tree";
import RiForbidLine from "~icons/ri/forbid-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiSaveLine from "~icons/ri/save-line";
defineOptions({ name: "SystemDepartment" });
const rows = ref<DeptNode[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const selected = ref<DeptTreeNode | null>(null);
const editingId = ref("");
const draft = ref<DeptTreeNode | null>(null);
const form = reactive<DeptFormValues>({ ...EMPTY_DEPT_FORM });
const hydrating = ref(false);
const saving = ref(false);
const detailVisible = ref(false);
const detailLoading = ref(false);
const detail = ref<DeptDTO | null>(null);
const tree = computed(() => buildDeptTree(rows.value));
const tableData = computed(() =>
  draft.value ? attachDraft(buildDeptTree(rows.value), draft.value) : tree.value
);
const nameById = computed(
  () =>
    new Map(
      rows.value
        .filter(node => node.id && node.name)
        .map(node => [node.id as string, node.name as string])
    )
);
const parentChoices = computed(() => parentOptions(tree.value, form.id));
const editing = computed(() => editingId.value !== "");
const draftIsEditing = computed(() => editingId.value === DRAFT_ID);
const detailParentLabel = computed(() => {
  const parentId = detail.value?.parentId;
  if (!parentId || parentId === "0" || parentId === "-1") {
    return "（无上级部门）";
  }
  return nameById.value.get(parentId) ?? parentId;
});
async function load() {
  loading.value = true;
  view.value = loadingView();
  selected.value = null;
  const outcome = await systemDeptTree();
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    view.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data;
  view.value = toStateView(outcome, rows.value.length === 0);
}
function busyEditing() {
  if (!editing.value) return false;
  ElMessage.warning("请先保存或取消当前正在编辑的行");
  return true;
}
function requireSelection(): DeptTreeNode | null {
  if (!selected.value || isDraftRow(selected.value.id)) {
    ElMessage.warning(DEPT_GATE.noSelection);
    return null;
  }
  return selected.value;
}
function createUnderSelected() {
  const row = requireSelection();
  if (row) startCreate(row.id);
}
function editSelected() {
  const row = requireSelection();
  if (row && !busyEditing()) startEdit(row);
}
function deleteSelected() {
  const row = requireSelection();
  if (row && !busyEditing()) void remove(row);
}
function viewSelected() {
  const row = requireSelection();
  if (row) void openDetail(row);
}
function onCurrentRowChange(row: DeptTreeNode | null) {
  selected.value = row;
}
function startCreate(parentId: string) {
  if (busyEditing()) return;
  Object.assign(form, formForCreate(parentId));
  draft.value = { id: DRAFT_ID, name: "", parentId, children: [] };
  editingId.value = DRAFT_ID;
}
async function startEdit(row: DeptTreeNode) {
  if (busyEditing() || isDraftRow(row.id)) return;
  hydrating.value = true;
  const outcome = await systemDeptGet(row.id);
  hydrating.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (!outcome.data) {
    ElMessage.warning("dept/get 查无该部门（树与详情不一致），已重新拉取树");
    await load();
    return;
  }
  Object.assign(form, formFromDept(outcome.data));
  editingId.value = row.id;
}
function cancel() {
  editingId.value = "";
  draft.value = null;
  Object.assign(form, { ...EMPTY_DEPT_FORM });
}
async function save() {
  const invalid = validateDeptForm(form);
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  saving.value = true;
  const outcome = await systemDeptSave(buildDeptPayload(form));
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || "保存失败");
    return;
  }
  ElMessage.success(form.id ? "已保存" : "已新增");
  cancel();
  await load();
}
async function disable(row: DeptTreeNode) {
  if (isDraftRow(row.id)) return;
  const blocked = enabledChildCount(row);
  try {
    await ElMessageBox.confirm(
      `确定停用部门「${row.name || row.id}」吗？后端不做物理删除，只把 STATE 置停用、不级联下级。` +
        (blocked
          ? `该部门下还有 ${blocked} 个启用下级部门，后端会拒绝，请先停用下级。`
          : ""),
      "停用部门",
      {
        type: "warning",
        confirmButtonText: "停用",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await systemDeptDisable(row.id);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || "停用失败");
    return;
  }
  ElMessage.success("已停用");
  cancel();
  await load();
}
async function openDetail(row: DeptTreeNode) {
  if (isDraftRow(row.id)) return;
  detailVisible.value = true;
  detailLoading.value = true;
  detail.value = null;
  const outcome = await systemDeptGet(row.id);
  detailLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    detailVisible.value = false;
    return;
  }
  if (!outcome.data) {
    ElMessage.warning("该部门详情查不到，可能已被删除");
    detailVisible.value = false;
    await load();
    return;
  }
  detail.value = outcome.data;
}
async function remove(row: DeptTreeNode) {
  if (isDraftRow(row.id)) return;
  const children = row.children?.length ?? 0;
  if (children > 0) {
    await blockWith(DEPT_GATE.hasChild);
    return;
  }
  const posts = await systemPostList(row.id);
  if (isFailure(posts)) {
    ElMessage.error(posts.message);
    return;
  }
  if ((posts.data?.length ?? 0) > 0) {
    await blockWith(DEPT_GATE.hasPost);
    return;
  }
  try {
    await ElMessageBox.confirm(DEPT_GATE.confirm, DEPT_GATE.confirmTitle, {
      type: "warning",
      confirmButtonText: "删除",
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  const outcome = await systemDeptDelete(row.id);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || "删除失败");
    return;
  }
  ElMessage.success("已删除");
  cancel();
  await load();
}
async function blockWith(message: string) {
  try {
    await ElMessageBox.alert(message, DEPT_GATE.alertTitle, {
      type: "warning",
      confirmButtonText: "确定"
    });
  } catch {}
}
onMounted(load);
</script>

<template>
  <div class="l3-page l3-controls system-department">
    <div class="system-department__bar">
      <el-button :loading="loading" @click="load">
        <IconifyIconOffline
          :icon="RiRefreshLine"
          class="system-department__icon"
        />
        刷新
      </el-button>
      <el-button
        :disabled="hydrating || saving"
        size="small"
        type="primary"
        @click="createUnderSelected"
      >
        <IconifyIconOffline :icon="RiAddLine" class="system-department__icon" />
        新建
      </el-button>
      <el-button
        :disabled="hydrating || saving"
        size="small"
        @click="editSelected"
      >
        <IconifyIconOffline
          :icon="RiEditLine"
          class="system-department__icon"
        />
        修改
      </el-button>
      <el-button :disabled="saving" size="small" @click="viewSelected">
        <IconifyIconOffline :icon="RiEyeLine" class="system-department__icon" />
        查看
      </el-button>
      <el-button
        :disabled="hydrating || saving"
        size="small"
        type="danger"
        @click="deleteSelected"
      >
        <IconifyIconOffline
          :icon="RiDeleteBinLine"
          class="system-department__icon"
        />
        删除
      </el-button>
      <el-button
        :disabled="hydrating || saving"
        size="small"
        @click="startCreate('0')"
      >
        <IconifyIconOffline :icon="RiAddLine" class="system-department__icon" />
        新增根部门
      </el-button>
      <span class="system-department__hint">
        共 {{ rows.length }} 个部门节点；树按 orderNo 升序，孤儿节点按根显示
        <template v-if="selected">
          ｜当前选中「{{ selected.name || selected.id }}」</template
        >
        <template v-else>｜未选中部门（工具条动作要先选中一行）</template>
      </span>
    </div>

    <L3State :view="view" min-height="220px" show-slot-on-empty @retry="load">
      <el-table
        class="l3-table"
        :data="tableData"
        border
        default-expand-all
        highlight-current-row
        row-key="id"
        size="small"
        :tree-props="{ children: 'children' }"
        @current-change="onCurrentRowChange"
      >
        <el-table-column label="部门名称" min-width="200" prop="name">
          <template #default="{ row }">
            <el-input
              v-if="row.id === editingId"
              v-model="form.name"
              maxlength="100"
              placeholder="必填"
              size="small"
            />
            <span v-else>{{ row.name || "—" }}</span>
          </template>
        </el-table-column>

        <el-table-column label="上级部门" min-width="180">
          <template #default="{ row }">
            <el-select
              v-if="row.id === editingId"
              v-model="form.parentId"
              filterable
              size="small"
            >
              <el-option
                v-for="item in parentChoices"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <span v-else>{{ deptParentLabel(row.parentId, nameById) }}</span>
          </template>
        </el-table-column>

        <el-table-column label="排序" width="110" prop="orderNo">
          <template #default="{ row }">
            <el-input
              v-if="row.id === editingId"
              v-model="form.orderNo"
              placeholder="留空=同级最大+1"
              size="small"
            />
            <span v-else>{{ row.orderNo ?? "—" }}</span>
          </template>
        </el-table-column>

        <el-table-column
          label="编码 / 简称 / 类型 / 片区 / 描述"
          min-width="320"
        >
          <template #default="{ row }">
            <div v-if="row.id === editingId" class="system-department__fields">
              <el-input
                v-model="form.code"
                maxlength="50"
                placeholder="编码（非空时全局唯一）"
                size="small"
              />
              <el-input
                v-model="form.abbreviation"
                maxlength="20"
                placeholder="部门简称"
                size="small"
              />
              <el-input
                v-model="form.deptType"
                maxlength="20"
                placeholder="部门类型"
                size="small"
              />
              <el-input
                v-model="form.districtId"
                maxlength="50"
                placeholder="所属片区"
                size="small"
              />
              <el-input
                v-model="form.description"
                maxlength="200"
                placeholder="描述（留空=清空）"
                size="small"
              />
            </div>
          </template>
        </el-table-column>

        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <StatusTag
              :domain="SYSTEM_LABEL_DOMAIN"
              :value="
                row.id === editingId && draftIsEditing
                  ? '草稿'
                  : row.disabled
                    ? '停用'
                    : '启用'
              "
            />
          </template>
        </el-table-column>

        <el-table-column label="操作" width="440">
          <template #default="{ row }">
            <template v-if="row.id === editingId">
              <el-button
                :loading="saving"
                link
                size="small"
                type="primary"
                @click="save"
              >
                <IconifyIconOffline
                  :icon="RiSaveLine"
                  class="system-department__icon"
                />
                保存
              </el-button>
              <el-button link size="small" @click="cancel">取消</el-button>
            </template>
            <template v-else>
              <el-button
                :disabled="editing || hydrating"
                link
                size="small"
                type="primary"
                @click="startEdit(row)"
              >
                <IconifyIconOffline
                  :icon="RiEditLine"
                  class="system-department__icon"
                />
                修改
              </el-button>
              <el-button link size="small" @click="openDetail(row)">
                <IconifyIconOffline
                  :icon="RiEyeLine"
                  class="system-department__icon"
                />
                查看
              </el-button>
              <el-button
                :disabled="editing"
                link
                size="small"
                @click="startCreate(row.id)"
              >
                <IconifyIconOffline
                  :icon="RiNodeTree"
                  class="system-department__icon"
                />
                新增下级
              </el-button>
              <el-button
                :disabled="editing || row.disabled === true"
                link
                size="small"
                type="danger"
                @click="disable(row)"
              >
                <IconifyIconOffline
                  :icon="RiForbidLine"
                  class="system-department__icon"
                />
                停用
              </el-button>
              <el-button
                :disabled="editing"
                link
                size="small"
                type="danger"
                @click="remove(row)"
              >
                <IconifyIconOffline
                  :icon="RiDeleteBinLine"
                  class="system-department__icon"
                />
                删除
              </el-button>
            </template>
          </template>
        </el-table-column>
      </el-table>
      <p class="system-department__hint">
        一行只允许一个编辑态；「停用」不级联，「删除」前会检查下级部门或岗位。
        编码、简称、类型、片区、描述等字段在「修改」或「查看」时显示。
      </p>
    </L3State>

    <el-drawer v-model="detailVisible" size="420px" title="详情">
      <div v-loading="detailLoading">
        <el-descriptions v-if="detail" :column="1" border>
          <el-descriptions-item label="部门编码">{{
            detail.code || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="部门名称">{{
            detail.name || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="部门简称">{{
            detail.abbreviation || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="部门级别">{{
            detail.deptLevel ?? "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="上级部门">{{
            detailParentLabel
          }}</el-descriptions-item>
          <el-descriptions-item label="所属地域">{{
            detail.districtId || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="部门类型">{{
            detail.deptType || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{
            detail.disabled ? "停用" : "启用"
          }}</el-descriptions-item>
          <el-descriptions-item label="排序号">{{
            detail.orderNo ?? "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="描述">{{
            detail.description || "—"
          }}</el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped lang="scss">
.system-department {
  padding: 12px 16px;
}

.system-department__legacy,
.system-department__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-department__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.system-department__fields {
  display: grid;
  gap: 4px;
  grid-template-columns: repeat(2, minmax(120px, 1fr));
}

.system-department__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
