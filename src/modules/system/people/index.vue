<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import RiSearchLine from "~icons/ri/search-line";
import RiUserAddLine from "~icons/ri/user-add-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiEditLine from "~icons/ri/edit-line";
import RiForbidLine from "~icons/ri/forbid-line";
import RiLockPasswordLine from "~icons/ri/lock-password-line";
import RiInformationLine from "~icons/ri/information-line";
import RiCheckboxCircleLine from "~icons/ri/checkbox-circle-line";
import {
  systemDeptTree,
  systemUserDelete,
  systemUserDisable,
  systemUserEnable,
  systemUserList,
  systemUserResetPwd,
  systemUserSave,
  systemUserUnlock,
  type DeptNode,
  type SystemUser
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  DELETE_CONFIRM,
  EMPTY_USER_FORM,
  buildUserPayload,
  formFromUser,
  isAdminRow,
  selectionPrompt,
  validateUserForm,
  type UserFormValues
} from "./config";
defineOptions({ name: "SystemPeople" });
const rows = ref<SystemUser[]>([]);
const total = ref(0);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const keyword = ref("");
const userNameFilter = ref("");
const realNameFilter = ref("");
const sexFilter = ref("");
const selectedRows = ref<SystemUser[]>([]);
const paging = reactive({ page: 1, pageSize: 20 });
const SEX_OPTIONS = [
  { label: "全部", value: "" },
  { label: "男", value: "0" },
  { label: "女", value: "1" }
];
function sexLabel(sex: string | null | undefined): string {
  if (sex === "0") return "男";
  if (sex === "1") return "女";
  return "—";
}
const statusLabel = (disabled: boolean) => (disabled ? "禁用" : "激活");
const deptOptions = ref<DeptNode[]>([]);
const deptError = ref("");
const deptNameById = computed(
  () =>
    new Map(
      deptOptions.value
        .filter(node => node.id && node.name)
        .map(node => [node.id as string, node.name as string])
    )
);
const dialogVisible = ref(false);
const saving = ref(false);
const form = reactive<UserFormValues>({ ...EMPTY_USER_FORM });
const editing = computed(() => form.userId !== "");
const detailVisible = ref(false);
const detailRow = ref<SystemUser | null>(null);
let seq = 0;
let ctl: AbortController | null = null;
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const deptLabel = (deptId: string | null | undefined) =>
  deptId ? (deptNameById.value.get(deptId) ?? deptId) : "—";
async function loadList() {
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await systemUserList(
    {
      page: paging.page,
      pageSize: paging.pageSize,
      keyword: keyword.value.trim() || undefined,
      userName: userNameFilter.value.trim() || undefined,
      realName: realNameFilter.value.trim() || undefined,
      sex: sexFilter.value.trim() || undefined
    },
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data.list;
  total.value = outcome.data.total;
  listView.value = toStateView(outcome, rows.value.length === 0);
}
async function loadDepts() {
  const outcome = await systemDeptTree();
  if (isFailure(outcome)) {
    deptError.value = outcome.message;
    return;
  }
  deptError.value = "";
  deptOptions.value = outcome.data;
}
function search() {
  paging.page = 1;
  void loadList();
}
function onPageChange(page: number) {
  paging.page = page;
  void loadList();
}
function onSizeChange(size: number) {
  paging.pageSize = size;
  paging.page = 1;
  void loadList();
}
function openCreate() {
  Object.assign(form, EMPTY_USER_FORM);
  dialogVisible.value = true;
}
function openEdit(row: SystemUser) {
  Object.assign(form, formFromUser(row));
  dialogVisible.value = true;
}
function requireSingle(): SystemUser | null {
  const invalid = selectionPrompt(selectedRows.value.length, true);
  if (invalid) {
    ElMessage.warning(invalid);
    return null;
  }
  return selectedRows.value[0];
}
function editSelected() {
  const row = requireSingle();
  if (row) openEdit(row);
}
function openDetail(row: SystemUser) {
  detailRow.value = row;
  detailVisible.value = true;
}
function detailSelected() {
  const row = requireSingle();
  if (row) openDetail(row);
}
async function save() {
  const invalid = validateUserForm(form);
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  saving.value = true;
  const outcome = await systemUserSave(buildUserPayload(form));
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  dialogVisible.value = false;
  ElMessage.success(editing.value ? "已保存" : "已新增");
  await loadList();
}
async function disableUser(row: SystemUser) {
  if (!row.userId) {
    ElMessage.warning("该行没有 userId，无法禁用");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定禁用「${row.realName || row.username || row.userId}」吗？禁用后不可再登录。`,
      "禁用人员",
      {
        type: "warning",
        confirmButtonText: "禁用",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await systemUserDisable(row.userId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已禁用");
  await loadList();
}
async function enableUser(row: SystemUser) {
  if (!row.userId) {
    ElMessage.warning("该行没有 userId，无法激活");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定激活「${row.realName || row.username || row.userId}」吗？激活后可重新登录。`,
      "激活人员",
      {
        type: "warning",
        confirmButtonText: "激活",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await systemUserEnable(row.userId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已激活");
  await loadList();
}
async function resetPwd(row: SystemUser) {
  if (!row.userId) {
    ElMessage.warning("该行没有 userId，无法重置口令");
    return;
  }
  let value: string;
  try {
    const result = await ElMessageBox.prompt(
      `为「${row.realName || row.username || row.userId}」设置新口令。` +
        "口令会立即生效（PBKDF2 散列写库），同时清掉该账号的失败锁定。" +
        "规则：至少 8 位，必须同时含字母和数字，不能与登录名相同。",
      "重置口令",
      {
        type: "warning",
        confirmButtonText: "确认重置",
        cancelButtonText: "取消",
        inputType: "password",
        inputPlaceholder: "输入新口令",
        inputValidator: (v: string) => {
          if (!v) return "新口令不能为空";
          if (v.length < 8) return "至少 8 位";
          if (!/[A-Za-z]/.test(v) || !/\d/.test(v))
            return "需同时包含字母和数字";
          if (row.username && v.toLowerCase() === row.username.toLowerCase()) {
            return "不能与登录名相同";
          }
          return true;
        }
      }
    );
    value = result.value;
  } catch {
    return;
  }
  const outcome = await systemUserResetPwd(row.userId, value);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data?.result === "fail") {
    ElMessage.error(String(outcome.data.message ?? "重置失败"));
    return;
  }
  ElMessage.success("口令已重置（响应与日志都不含口令）");
}
async function unlock(row: SystemUser) {
  if (!row.username) {
    ElMessage.warning("该行没有登录名，无法解锁");
    return;
  }
  const outcome = await systemUserUnlock(row.username);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data?.result === "fail") {
    ElMessage.error(String(outcome.data.message ?? "解锁失败"));
    return;
  }
  ElMessage.success(
    outcome.data?.cleared === true
      ? "已解除锁定"
      : "该账号当前没有锁定/失败计数"
  );
}
function handleSelectionChange(selection: SystemUser[]) {
  selectedRows.value = selection;
}
async function deleteUser(row: SystemUser) {
  if (!row.userId) {
    ElMessage.warning("该行没有 userId，无法删除");
    return;
  }
  if (isAdminRow(row)) {
    ElMessage.warning("不能删除管理员！");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定删除「${row.realName || row.username || row.userId}」吗？该操作会同时清除其岗位关联，且不可恢复。`,
      "删除人员",
      {
        type: "warning",
        confirmButtonText: "删除",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await systemUserDelete(row.userId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已删除");
  await loadList();
}
async function deleteSelected() {
  const invalid = selectionPrompt(selectedRows.value.length, false);
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  if (selectedRows.value.some(isAdminRow)) {
    ElMessage.warning("不能删除管理员！");
    return;
  }
  const victims = selectedRows.value.filter(r => r.userId);
  if (victims.length === 0) {
    ElMessage.warning("选中的行没有 userId，无法删除");
    return;
  }
  try {
    await ElMessageBox.confirm(DELETE_CONFIRM.message, DELETE_CONFIRM.title, {
      type: "warning",
      confirmButtonText: "删除",
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  let ok = 0;
  for (const row of victims) {
    const outcome = await systemUserDelete(row.userId as string);
    if (!isFailure(outcome)) ok += 1;
  }
  ElMessage.success(`已删除 ${ok}/${victims.length} 条`);
  selectedRows.value = [];
  await loadList();
}
onMounted(() => {
  void loadDepts();
  void loadList();
});
</script>

<template>
  <div class="l3-page l3-controls system-people">
    <div class="system-people__bar">
      <el-input
        v-model="keyword"
        clearable
        placeholder="用户名 / 姓名关键字"
        style="width: 200px"
        @keyup.enter="search"
        @clear="search"
      >
        <template #prefix>
          <IconifyIconOffline :icon="RiSearchLine" />
        </template>
      </el-input>
      <el-input
        v-model="userNameFilter"
        clearable
        placeholder="用户名"
        style="width: 150px"
        @keyup.enter="search"
        @clear="search"
      />
      <el-input
        v-model="realNameFilter"
        clearable
        placeholder="姓名"
        style="width: 150px"
        @keyup.enter="search"
        @clear="search"
      />
      <el-select
        v-model="sexFilter"
        style="width: 120px"
        placeholder="性别"
        @change="search"
      >
        <el-option
          v-for="opt in SEX_OPTIONS"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        />
      </el-select>
      <el-button :loading="loading" type="primary" @click="search">
        <IconifyIconOffline :icon="RiSearchLine" class="system-people__icon" />
        查询
      </el-button>
      <el-button @click="openCreate">
        <IconifyIconOffline :icon="RiUserAddLine" class="system-people__icon" />
        新建
      </el-button>
      <el-button
        :disabled="selectedRows.length === 0"
        type="danger"
        @click="deleteSelected"
      >
        <IconifyIconOffline
          :icon="RiDeleteBinLine"
          class="system-people__icon"
        />
        删除{{ selectedRows.length ? `(${selectedRows.length})` : "" }}
      </el-button>
      <el-button :disabled="selectedRows.length === 0" @click="editSelected">
        <IconifyIconOffline :icon="RiEditLine" class="system-people__icon" />
        修改
      </el-button>
      <el-button :disabled="selectedRows.length === 0" @click="detailSelected">
        <IconifyIconOffline
          :icon="RiInformationLine"
          class="system-people__icon"
        />
        详情
      </el-button>
      <el-button :loading="loading" @click="loadList">
        <IconifyIconOffline :icon="RiRefreshLine" class="system-people__icon" />
        刷新
      </el-button>
      <span v-if="deptError" class="system-people__hint">
        部门下拉取不到（{{ deptError }}），部门列改显 ID
      </span>
    </div>

    <L3State
      :view="listView"
      min-height="240px"
      show-slot-on-empty
      @retry="loadList"
    >
      <el-table
        class="l3-table"
        :data="rows"
        border
        stripe
        row-key="userId"
        size="small"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="46" />
        <el-table-column type="index" label="序号" width="60" align="center" />
        <el-table-column label="用户名" min-width="130" prop="username">
          <template #default="{ row }">{{ show(row.username) }}</template>
        </el-table-column>
        <el-table-column label="姓名" min-width="120" prop="realName">
          <template #default="{ row }">{{ show(row.realName) }}</template>
        </el-table-column>
        <el-table-column label="邮箱" min-width="170" prop="email">
          <template #default="{ row }">{{ show(row.email) }}</template>
        </el-table-column>
        <el-table-column label="手机" min-width="130" prop="mobile">
          <template #default="{ row }">{{ show(row.mobile) }}</template>
        </el-table-column>
        <el-table-column label="电话" min-width="120" prop="phone">
          <template #default="{ row }">{{ show(row.phone) }}</template>
        </el-table-column>
        <el-table-column label="性别" width="80" align="center">
          <template #default="{ row }">
            <StatusTag
              v-if="row.sex === '0' || row.sex === '1'"
              :domain="SYSTEM_LABEL_DOMAIN"
              :value="sexLabel(row.sex)"
            />
            <span v-else class="system-people__muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="所属部门" min-width="160">
          <template #default="{ row }">{{ deptLabel(row.deptId) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <StatusTag
              :domain="SYSTEM_LABEL_DOMAIN"
              :value="statusLabel(!!row.disabled)"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button link size="small" type="primary" @click="openEdit(row)">
              <IconifyIconOffline
                :icon="RiEditLine"
                class="system-people__icon"
              />
              修改
            </el-button>
            <el-button
              v-if="row.disabled === true"
              link
              size="small"
              type="success"
              @click="enableUser(row)"
            >
              <IconifyIconOffline
                :icon="RiCheckboxCircleLine"
                class="system-people__icon"
              />
              激活
            </el-button>
            <el-button
              v-else
              link
              size="small"
              type="danger"
              @click="disableUser(row)"
            >
              <IconifyIconOffline
                :icon="RiForbidLine"
                class="system-people__icon"
              />
              禁用
            </el-button>
            <el-button link size="small" type="warning" @click="resetPwd(row)">
              <IconifyIconOffline
                :icon="RiLockPasswordLine"
                class="system-people__icon"
              />
              重置口令
            </el-button>
            <el-button link size="small" type="info" @click="unlock(row)">
              解锁
            </el-button>
            <el-button link size="small" type="danger" @click="deleteUser(row)">
              <IconifyIconOffline
                :icon="RiDeleteBinLine"
                class="system-people__icon"
              />
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <PagerBar
        :page-no="paging.page"
        :page-size="paging.pageSize"
        :page-sizes="[10, 20, 50]"
        :total="total"
        layout="total, sizes, prev, pager, next"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
      <p class="system-people__hint">
        <IconifyIconOffline
          :icon="RiInformationLine"
          class="system-people__icon system-people__icon--hint"
        />
        条件面板支持用户名、姓名、性别三项，可与关键字组合查询；「部门」条件暂不支持。
      </p>
    </L3State>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      :title="editing ? '修改人员' : '新建人员'"
      width="min(560px, 94vw)"
    >
      <template #header>
        <span class="system-people__dialog-title">
          <IconifyIconOffline
            :icon="editing ? RiEditLine : RiUserAddLine"
            class="system-people__icon"
          />
          {{ editing ? "修改人员" : "新建人员" }}
        </span>
      </template>
      <el-form label-width="100px" label-position="right">
        <el-form-item label="用户名" required>
          <el-input
            v-model="form.username"
            :disabled="editing"
            placeholder="登录账号"
          />
        </el-form-item>
        <el-form-item label="姓名" required>
          <el-input v-model="form.realName" placeholder="真实姓名" />
        </el-form-item>
        <el-form-item label="手机号">
          <el-input v-model="form.mobile" placeholder="手机（可留空）" />
        </el-form-item>
        <el-form-item label="电话">
          <el-input v-model="form.phone" placeholder="座机（可留空）" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="form.email" placeholder="可留空" />
        </el-form-item>
        <el-form-item label="性别">
          <el-select
            v-model="form.sex"
            clearable
            placeholder="未填"
            style="width: 100%"
          >
            <el-option label="男" value="0" />
            <el-option label="女" value="1" />
          </el-select>
        </el-form-item>
        <el-form-item label="所属部门">
          <el-select
            v-model="form.deptId"
            clearable
            filterable
            placeholder="可留空"
            style="width: 100%"
          >
            <el-option
              v-for="dept in deptOptions"
              :key="dept.id"
              :label="dept.name ?? dept.id"
              :value="dept.id ?? ''"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="口令">
          <span class="system-people__hint">
            不在本页设置。新增账号初始口令为用户名（已写散列），首次登录应修改；重置口令会立即生效并解除锁定。
          </span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save"
          >保存</el-button
        >
      </template>
    </el-dialog>

    <el-dialog
      v-model="detailVisible"
      title="人员详情"
      width="min(520px, 94vw)"
    >
      <template #header>
        <span class="system-people__dialog-title">
          <IconifyIconOffline
            :icon="RiInformationLine"
            class="system-people__icon"
          />
          人员详情
        </span>
      </template>
      <el-descriptions v-if="detailRow" :column="1" border size="small">
        <el-descriptions-item label="用户名">{{
          show(detailRow.username)
        }}</el-descriptions-item>
        <el-descriptions-item label="姓名">{{
          show(detailRow.realName)
        }}</el-descriptions-item>
        <el-descriptions-item label="邮箱">{{
          show(detailRow.email)
        }}</el-descriptions-item>
        <el-descriptions-item label="手机">{{
          show(detailRow.mobile)
        }}</el-descriptions-item>
        <el-descriptions-item label="电话">{{
          show(detailRow.phone)
        }}</el-descriptions-item>
        <el-descriptions-item label="性别">{{
          sexLabel(detailRow.sex)
        }}</el-descriptions-item>
        <el-descriptions-item label="所属部门">{{
          deptLabel(detailRow.deptId)
        }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <StatusTag
            :domain="SYSTEM_LABEL_DOMAIN"
            :value="statusLabel(!!detailRow.disabled)"
          />
        </el-descriptions-item>
        <el-descriptions-item label="人员编号">{{
          show(detailRow.userId)
        }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button type="primary" @click="detailVisible = false"
          >关闭</el-button
        >
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.system-people {
  padding: 12px 16px;
}

.system-people__legacy,
.system-people__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-people__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.system-people__muted {
  color: var(--el-text-color-placeholder);
}

.system-people__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}

.system-people__icon--hint {
  font-size: 13px;
}

.system-people__alert-title,
.system-people__dialog-title {
  align-items: center;
  display: inline-flex;
  gap: 6px;
}

.system-people__alert-title .system-people__icon,
.system-people__dialog-title .system-people__icon {
  margin-right: 0;
}

.system-people :deep(.el-table__header-wrapper th.el-table__cell) {
  background: var(--l3-color-bg-subtle);
  color: var(--l3-color-text);
  font-weight: 600;
  white-space: nowrap;
}

.system-people :deep(.el-table .cell) {
  padding-top: 2px;
  padding-bottom: 2px;
}
</style>
