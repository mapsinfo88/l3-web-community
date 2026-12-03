<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemGroupDelete,
  systemGroupDisable,
  systemGroupEnable,
  systemGroupGet,
  systemGroupList,
  systemGroupSave,
  type GroupDTO,
  type GroupNode
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import RiAddLine from "~icons/ri/add-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiEditLine from "~icons/ri/edit-line";
import RiSearchLine from "~icons/ri/search-line";
import RiSaveLine from "~icons/ri/save-line";
import RiForbidLine from "~icons/ri/forbid-line";
import RiCheckboxCircleLine from "~icons/ri/checkbox-circle-line";
import RiTeamLine from "~icons/ri/team-line";
import RiUser3Line from "~icons/ri/user-3-line";
import RiRefreshLine from "~icons/ri/refresh-line";
defineOptions({ name: "SystemPrivsGroup" });
const router = useRouter();
const rows = ref<GroupNode[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const keyword = ref("");
const selection = ref<GroupNode[]>([]);
const dialogVisible = ref(false);
const dialogMode = ref<"create" | "edit">("create");
const opening = ref(false);
const saving = ref(false);
const form = reactive({
  groupId: "",
  groupName: "",
  alias: "",
  description: "",
  orderNo: "",
  disabled: false
});
const dialogTitle = computed(() =>
  dialogMode.value === "create" ? "新建权限组" : "修改权限组"
);
const detailVisible = ref(false);
const detail = ref<GroupDTO | null>(null);
const stateLabel = (disabled?: boolean) =>
  disabled === true ? "禁用" : disabled === false ? "启用" : "";
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const selectedIds = computed(() =>
  selection.value
    .map(row => row.groupId)
    .filter((id): id is string => typeof id === "string" && id !== "")
);
async function loadList() {
  loading.value = true;
  listView.value = loadingView();
  const outcome = await systemGroupList({
    keyword: keyword.value,
    groupType: "0"
  });
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data;
  listView.value = toStateView(outcome, rows.value.length === 0);
}
function search() {
  void loadList();
}
function openCreate() {
  dialogMode.value = "create";
  Object.assign(form, {
    groupId: "",
    groupName: "",
    alias: "",
    description: "",
    orderNo: "",
    disabled: false
  });
  dialogVisible.value = true;
}
function requireSingleRow(action: "修改" | "详情"): boolean {
  if (selection.value.length < 1) {
    ElMessage.warning("请选择一条记录！");
    return false;
  }
  if (selection.value.length > 1) {
    ElMessage.warning("只能选择一条记录！");
    return false;
  }
  const id = selection.value[0].groupId;
  if (!id) {
    ElMessage.warning(`该行没有组编号，无法${action}`);
    return false;
  }
  return true;
}
async function openEdit() {
  if (!requireSingleRow("修改")) return;
  const groupId = selection.value[0].groupId as string;
  opening.value = true;
  const outcome = await systemGroupGet(groupId);
  opening.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (!outcome.data) {
    ElMessage.warning("该组详情查不到，可能已被删除");
    await loadList();
    return;
  }
  dialogMode.value = "edit";
  Object.assign(form, {
    groupId: outcome.data.groupId ?? groupId,
    groupName: outcome.data.groupName ?? "",
    alias: outcome.data.alias ?? "",
    description: outcome.data.description ?? "",
    orderNo:
      outcome.data.orderNo === undefined || outcome.data.orderNo === null
        ? ""
        : String(outcome.data.orderNo),
    disabled: outcome.data.disabled === true
  });
  dialogVisible.value = true;
}
async function openDetail() {
  if (!requireSingleRow("详情")) return;
  const groupId = selection.value[0].groupId as string;
  opening.value = true;
  const outcome = await systemGroupGet(groupId);
  opening.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (!outcome.data) {
    ElMessage.warning("该组详情查不到，可能已被删除");
    await loadList();
    return;
  }
  detail.value = outcome.data;
  detailVisible.value = true;
}
async function save() {
  const name = form.groupName.trim();
  if (!name) {
    ElMessage.warning("组名不能为空");
    return;
  }
  if (form.orderNo.trim() && !Number.isInteger(Number(form.orderNo))) {
    ElMessage.warning("排序号必须是整数");
    return;
  }
  const payload: GroupDTO = {
    groupName: name,
    groupType: "0",
    alias: form.alias.trim() || null,
    description: form.description.trim() || null,
    orderNo: form.orderNo.trim() ? Number(form.orderNo) : null,
    disabled: form.disabled
  };
  if (form.groupId) payload.groupId = form.groupId;
  saving.value = true;
  const outcome = await systemGroupSave(payload);
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  dialogVisible.value = false;
  ElMessage.success("保存成功！");
  await loadList();
}
async function removeSelected() {
  if (selection.value.length < 1) {
    ElMessage.warning("请选择一条记录！");
    return;
  }
  const ids = selectedIds.value;
  if (ids.length === 0) {
    ElMessage.warning("所选行没有组编号，无法删除");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确认删除选中的记录？已选 ${ids.length} 个权限组：连同组员、被别的组嵌套引用的关系和本组的菜单授权一起删，删除后不可恢复。`,
      "确认",
      { type: "warning", confirmButtonText: "删除", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  const outcome = await systemGroupDelete(ids);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  const deleted = Number(
    (
      outcome.data as {
        deleted?: unknown;
      }
    ).deleted ?? 0
  );
  ElMessage.success(`删除成功！共 ${deleted} 条`);
  await loadList();
}
async function toggleState(row: GroupNode) {
  if (!row.groupId) {
    ElMessage.warning("该行没有组编号，无法切换状态");
    return;
  }
  const disable = row.disabled !== true;
  const label = disable ? "禁用" : "启用";
  try {
    await ElMessageBox.confirm(
      disable
        ? `确定禁用权限组「${row.groupName || row.groupId}」吗？禁用后该组的菜单授权不再生效。`
        : `确定启用权限组「${row.groupName || row.groupId}」吗？`,
      `${label}权限组`,
      {
        type: "warning",
        confirmButtonText: label,
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = disable
    ? await systemGroupDisable(row.groupId)
    : await systemGroupEnable(row.groupId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success(disable ? "已禁用" : "已启用");
  await loadList();
}
function goMembers(row: GroupNode) {
  if (!row.groupId) return;
  void router.push({
    path: "/system/group-member",
    query: { groupId: row.groupId }
  });
}
function goUserList(row: GroupNode) {
  if (!row.groupId) return;
  void router.push({
    path: "/system/group-users",
    query: { groupId: row.groupId }
  });
}
onMounted(loadList);
</script>

<template>
  <div class="l3-page l3-controls privs-group">
    <el-alert :closable="false" class="privs-group__caveat" type="info">
      <template #title>权限组管理｜系统管理</template>
      <p>
        列表只显示权限组，业务班组不在此页；「组员维护」与「用户列表」各自独立页面。
      </p>
      <p class="privs-group__hint">
        删除会同时清除该组组员、被其他组引用的嵌套关系，以及该组已授权的菜单，不可恢复。
      </p>
    </el-alert>

    <section class="privs-group__block">
      <div class="privs-group__bar">
        <el-button size="small" type="primary" @click="openCreate">
          <IconifyIconOffline :icon="RiAddLine" class="privs-group__icon" />
          新建
        </el-button>
        <el-button
          :disabled="selection.length === 0"
          size="small"
          type="danger"
          @click="removeSelected"
        >
          <IconifyIconOffline
            :icon="RiDeleteBinLine"
            class="privs-group__icon"
          />
          删除
        </el-button>
        <el-button
          :disabled="selection.length !== 1"
          :loading="opening"
          size="small"
          @click="openEdit"
        >
          <IconifyIconOffline :icon="RiEditLine" class="privs-group__icon" />
          修改
        </el-button>
        <el-button
          :disabled="selection.length !== 1"
          :loading="opening"
          size="small"
          @click="openDetail"
        >
          <IconifyIconOffline :icon="RiSearchLine" class="privs-group__icon" />
          详情
        </el-button>
        <el-button :disabled="loading" size="small" @click="loadList">
          <IconifyIconOffline :icon="RiRefreshLine" class="privs-group__icon" />
          刷新
        </el-button>
      </div>

      <div class="privs-group__bar">
        <span class="privs-group__label">组名</span>
        <el-input
          v-model="keyword"
          clearable
          placeholder="组名关键字"
          style="width: 200px"
          @keyup.enter="search"
          @clear="search"
        />
        <el-button :loading="loading" size="small" @click="search">
          <IconifyIconOffline :icon="RiSearchLine" class="privs-group__icon" />
          查询
        </el-button>
        <span class="privs-group__hint">
          已勾选 {{ selection.length }} 条；修改与详情只能选一条
        </span>
      </div>

      <L3State
        :view="listView"
        min-height="220px"
        show-slot-on-empty
        @retry="loadList"
      >
        <el-table
          class="l3-table"
          :data="rows"
          border
          row-key="groupId"
          size="small"
          @selection-change="selection = $event"
        >
          <el-table-column type="selection" width="44" />
          <el-table-column label="组名" min-width="140" prop="groupName">
            <template #default="{ row }">{{ show(row.groupName) }}</template>
          </el-table-column>
          <el-table-column label="别名" min-width="120">
            <template #default="{ row }">{{ show(row.alias) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="80" align="center">
            <template #default="{ row }">
              <StatusTag
                :domain="SYSTEM_LABEL_DOMAIN"
                :value="stateLabel(row.disabled) || '—'"
              />
            </template>
          </el-table-column>
          <el-table-column label="排序" width="64" align="center">
            <template #default="{ row }">{{ show(row.orderNo) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="230">
            <template #default="{ row }">
              <el-button
                v-if="row.disabled"
                link
                size="small"
                type="success"
                @click.stop="toggleState(row)"
              >
                <IconifyIconOffline
                  :icon="RiCheckboxCircleLine"
                  class="privs-group__icon"
                />
                启用
              </el-button>
              <el-button
                v-else
                link
                size="small"
                type="danger"
                @click.stop="toggleState(row)"
              >
                <IconifyIconOffline
                  :icon="RiForbidLine"
                  class="privs-group__icon"
                />
                禁用
              </el-button>
              <el-button link size="small" @click.stop="goMembers(row)">
                <IconifyIconOffline
                  :icon="RiTeamLine"
                  class="privs-group__icon"
                />
                组员维护
              </el-button>
              <el-button link size="small" @click.stop="goUserList(row)">
                <IconifyIconOffline
                  :icon="RiUser3Line"
                  class="privs-group__icon"
                />
                用户列表
              </el-button>
            </template>
          </el-table-column>
        </el-table>
        <p class="privs-group__hint">
          本页一次列出全部权限组，行数随授权与业务变化。
        </p>
      </L3State>
    </section>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      :title="dialogTitle"
      width="min(520px, 94vw)"
    >
      <el-form label-position="right" label-width="90px">
        <el-form-item label="组名" required>
          <el-input v-model="form.groupName" placeholder="权限组名称" />
        </el-form-item>
        <el-form-item label="别名">
          <el-input
            v-model="form.alias"
            placeholder="组别名，如 Group_Admin（可留空）"
          />
        </el-form-item>
        <el-form-item label="组类型">
          <el-input disabled value="0" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="form.description"
            placeholder="可留空"
            type="textarea"
          />
        </el-form-item>
        <el-form-item label="排序号">
          <el-input v-model="form.orderNo" placeholder="整数，可留空" />
        </el-form-item>
        <el-form-item label="状态">
          <el-switch
            v-model="form.disabled"
            active-text="禁用"
            inactive-text="启用"
          />
        </el-form-item>
      </el-form>
      <p class="privs-group__hint">
        本页只维护权限组；改成其它类型后不会显示在这张列表里（可在「权限设置」查看全部组）。
      </p>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save">
          <IconifyIconOffline :icon="RiSaveLine" class="privs-group__icon" />
          保存
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="detailVisible"
      :close-on-click-modal="false"
      title="权限组详情"
      width="min(520px, 94vw)"
    >
      <el-descriptions v-if="detail" :column="1" border>
        <el-descriptions-item label="组编号">{{
          show(detail.groupId)
        }}</el-descriptions-item>
        <el-descriptions-item label="组名">{{
          show(detail.groupName)
        }}</el-descriptions-item>
        <el-descriptions-item label="别名">{{
          show(detail.alias)
        }}</el-descriptions-item>
        <el-descriptions-item label="组类型">{{
          show(detail.groupType)
        }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          {{ stateLabel(detail.disabled) || "—" }}
        </el-descriptions-item>
        <el-descriptions-item label="排序">{{
          show(detail.orderNo)
        }}</el-descriptions-item>
        <el-descriptions-item label="备注">{{
          show(detail.description)
        }}</el-descriptions-item>
        <el-descriptions-item label="成员数">{{
          show(detail.memberCount)
        }}</el-descriptions-item>
        <el-descriptions-item label="菜单授权数">{{
          show(detail.menuCount)
        }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.privs-group {
  padding: 12px 16px;
}

.privs-group__caveat {
  margin-bottom: 12px;
}

.privs-group__hint,
.privs-group__label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.privs-group__block {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 12px;
}

.privs-group__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.privs-group__hint {
  margin: 4px 0;
}

.privs-group__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
