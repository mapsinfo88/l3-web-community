<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemDeptTree,
  systemGroupList,
  systemGroupMemberBatchAdd,
  systemGroupMemberRemove,
  systemGroupMembers,
  systemRoleList,
  systemUserList,
  batchFromOutcome,
  type DeptNode,
  type GroupMember,
  type GroupNode,
  type RoleInfo,
  type SystemUser
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  MEMBER_TYPE_FILTERS,
  batchAddMessage,
  filterMembersByType,
  groupOptionsFor,
  isRoleDisabled,
  memberBatchPayload,
  memberKey,
  memberTypeLabel,
  roleOptionLabel
} from "./config";
import RiSearchLine from "~icons/ri/search-line";
import RiUserAddLine from "~icons/ri/user-add-line";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiAddLine from "~icons/ri/add-line";
defineOptions({ name: "SystemGroupMember" });
const route = useRoute();
const groups = ref<GroupNode[]>([]);
const groupView = ref<StateView>(loadingView());
const groupLoading = ref(false);
const keyword = ref("");
const selectedGroupId = ref("");
const selectedGroup = computed(() =>
  groups.value.find(group => group.groupId === selectedGroupId.value)
);
const members = ref<GroupMember[]>([]);
const memberView = ref<StateView>({
  state: "empty",
  message: "先在左侧选择用户组",
  retryable: false
});
const memberLoading = ref(false);
const memberTypeFilter = ref("");
const shownMembers = computed(() =>
  filterMembersByType(members.value, memberTypeFilter.value)
);
const dialogVisible = ref(false);
const adding = ref(false);
const memberType = ref<"U" | "D" | "G" | "R">("U");
const memberIds = ref<string[]>([]);
const userOptions = ref<SystemUser[]>([]);
const userLoading = ref(false);
const deptOptions = ref<DeptNode[]>([]);
const deptError = ref("");
const roleOptions = ref<RoleInfo[]>([]);
const roleError = ref("");
let groupSeq = 0;
let memberSeq = 0;
let userSeq = 0;
let groupCtl: AbortController | null = null;
let memberCtl: AbortController | null = null;
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
async function loadGroups() {
  groupCtl?.abort();
  groupCtl = new AbortController();
  const current = ++groupSeq;
  groupLoading.value = true;
  groupView.value = loadingView();
  const outcome = await systemGroupList(
    { keyword: keyword.value, groupType: "0" },
    groupCtl.signal
  );
  if (current !== groupSeq) return;
  groupLoading.value = false;
  if (isFailure(outcome)) {
    groups.value = [];
    groupView.value = toStateView(outcome);
    return;
  }
  groups.value = outcome.data;
  groupView.value = toStateView(outcome, groups.value.length === 0);
  const fromRoute = String(route.query.groupId ?? "");
  const preferred = groups.value.some(group => group.groupId === fromRoute)
    ? fromRoute
    : "";
  const before = selectedGroupId.value;
  if (!groups.value.some(group => group.groupId === selectedGroupId.value)) {
    selectedGroupId.value = preferred || groups.value[0]?.groupId || "";
  }
  if (selectedGroupId.value !== before) {
    void loadMembers(selectedGroupId.value);
  }
}
async function loadMembers(groupId: string) {
  if (!groupId) {
    members.value = [];
    memberView.value = {
      state: "empty",
      message: "先在左侧选择用户组",
      retryable: false
    };
    return;
  }
  memberCtl?.abort();
  memberCtl = new AbortController();
  const current = ++memberSeq;
  memberLoading.value = true;
  memberView.value = loadingView();
  const outcome = await systemGroupMembers(groupId, memberCtl.signal);
  if (current !== memberSeq) return;
  memberLoading.value = false;
  if (isFailure(outcome)) {
    members.value = [];
    memberView.value = toStateView(outcome);
    return;
  }
  members.value = outcome.data;
  memberView.value = toStateView(outcome, members.value.length === 0);
}
function selectGroup(row: GroupNode) {
  if (!row.groupId || row.groupId === selectedGroupId.value) return;
  selectedGroupId.value = row.groupId;
  void loadMembers(row.groupId);
}
function searchGroups() {
  void loadGroups();
}
async function searchUsers(text: string) {
  const current = ++userSeq;
  userLoading.value = true;
  const outcome = await systemUserList({
    page: 1,
    pageSize: 20,
    keyword: text.trim() || undefined
  });
  if (current !== userSeq) return;
  userLoading.value = false;
  userOptions.value = isFailure(outcome) ? [] : outcome.data.list;
}
const pickedUserOptions = ref<SystemUser[]>([]);
const userChoices = computed<SystemUser[]>(() => {
  const map = new Map<string, SystemUser>();
  for (const user of pickedUserOptions.value) {
    if (user.userId) map.set(user.userId, user);
  }
  for (const user of userOptions.value) {
    if (user.userId) map.set(user.userId, user);
  }
  return [...map.values()];
});
watch(userOptions, list => {
  const byId = new Map(
    list.filter(user => user.userId).map(user => [user.userId as string, user])
  );
  pickedUserOptions.value = memberIds.value
    .map(
      id => byId.get(id) ?? pickedUserOptions.value.find(u => u.userId === id)
    )
    .filter((u): u is SystemUser => !!u);
});
async function loadDepts() {
  if (deptOptions.value.length) return;
  const outcome = await systemDeptTree();
  if (isFailure(outcome)) {
    deptError.value = outcome.message;
    return;
  }
  deptError.value = "";
  deptOptions.value = outcome.data;
}
async function loadRoles() {
  if (roleOptions.value.length) return;
  const outcome = await systemRoleList();
  if (isFailure(outcome)) {
    roleError.value = outcome.message;
    return;
  }
  roleError.value = "";
  roleOptions.value = outcome.data;
}
function openAdd() {
  if (!selectedGroupId.value) {
    ElMessage.warning("请先选择用户组");
    return;
  }
  memberType.value = "U";
  memberIds.value = [];
  dialogVisible.value = true;
  void searchUsers("");
}
watch(memberType, type => {
  memberIds.value = [];
  if (type === "U") void searchUsers("");
  if (type === "D") void loadDepts();
  if (type === "R") void loadRoles();
});
async function addMember() {
  const groupId = selectedGroupId.value;
  if (!groupId) {
    ElMessage.warning("请先选择用户组");
    return;
  }
  const payload = memberBatchPayload(
    groupId,
    memberType.value,
    memberIds.value
  );
  if (!payload) {
    ElMessage.warning("请选择要加入的成员");
    return;
  }
  adding.value = true;
  const outcome = await systemGroupMemberBatchAdd(payload);
  adding.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  const batch = batchFromOutcome(outcome.data);
  dialogVisible.value = false;
  ElMessage.success(
    batch ? batchAddMessage(batch.added, batch.skipped) : "已加入"
  );
  await Promise.all([loadMembers(groupId), loadGroups()]);
}
async function removeMember(row: GroupMember) {
  const groupId = selectedGroupId.value;
  if (!groupId || !row.memberId) return;
  try {
    await ElMessageBox.confirm(
      `确定把「${row.memberName || row.memberId}」（${memberTypeLabel(row.memberType)}）移出该组吗？`,
      "移除组成员",
      {
        type: "warning",
        confirmButtonText: "移除",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await systemGroupMemberRemove({
    groupId,
    memberId: row.memberId,
    memberType: row.memberType ?? ""
  });
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已移除");
  await Promise.all([loadMembers(groupId), loadGroups()]);
}
const groupChoices = computed(() =>
  groupOptionsFor(groups.value, selectedGroupId.value)
);
onMounted(() => {
  void loadGroups();
});
</script>

<template>
  <div class="l3-page l3-controls system-group-member">
    <div class="system-group-member__body">
      <aside class="system-group-member__groups">
        <header class="system-group-member__panel-head">
          <strong>用户组</strong>
          <span class="system-group-member__hint"
            >共 {{ groups.length }} 个</span
          >
        </header>
        <div class="system-group-member__bar">
          <el-input
            v-model="keyword"
            clearable
            placeholder="组名关键字"
            style="width: 150px"
            @keyup.enter="searchGroups"
            @clear="searchGroups"
          />
          <el-button :loading="groupLoading" size="small" @click="searchGroups">
            <IconifyIconOffline
              :icon="RiSearchLine"
              class="system-group-member__icon"
            />
            查询
          </el-button>
        </div>
        <L3State
          :view="groupView"
          min-height="220px"
          show-slot-on-empty
          @retry="loadGroups"
        >
          <el-table
            class="l3-table"
            :data="groups"
            border
            highlight-current-row
            row-key="groupId"
            size="small"
            @row-click="selectGroup"
          >
            <el-table-column label="组名" min-width="140" prop="groupName">
              <template #default="{ row }">
                <span class="system-group-member__group-name">
                  {{ show(row.groupName) }}
                  <StatusTag
                    v-if="row.disabled"
                    :domain="SYSTEM_LABEL_DOMAIN"
                    value="停用"
                  />
                </span>
              </template>
            </el-table-column>
            <el-table-column label="成员数" width="76">
              <template #default="{ row }">{{ row.memberCount ?? 0 }}</template>
            </el-table-column>
          </el-table>
        </L3State>
      </aside>

      <section class="system-group-member__members">
        <header class="system-group-member__panel-head">
          <strong>
            成员{{ selectedGroup ? `：${selectedGroup.groupName}` : "" }}
          </strong>
          <span class="system-group-member__hint">
            {{ memberTypeFilter ? `显示 ${shownMembers.length}/` : "共 " }}
            {{ members.length }} 人/组
          </span>
        </header>
        <div class="system-group-member__bar">
          <el-button
            :disabled="!selectedGroupId"
            size="small"
            type="primary"
            @click="openAdd"
          >
            <IconifyIconOffline
              :icon="RiUserAddLine"
              class="system-group-member__icon"
            />
            添加成员
          </el-button>
          <el-button
            :disabled="!selectedGroupId"
            :loading="memberLoading"
            size="small"
            @click="loadMembers(selectedGroupId)"
          >
            <IconifyIconOffline
              :icon="RiRefreshLine"
              class="system-group-member__icon"
            />
            刷新
          </el-button>

          <el-radio-group
            v-model="memberTypeFilter"
            size="small"
            class="system-group-member__filter"
          >
            <el-radio-button
              v-for="item in MEMBER_TYPE_FILTERS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </el-radio-button>
          </el-radio-group>
        </div>
        <L3State
          :view="memberView"
          min-height="280px"
          show-slot-on-empty
          @retry="loadMembers(selectedGroupId)"
        >
          <el-table
            class="l3-table"
            :data="shownMembers"
            border
            :row-key="memberKey"
            size="small"
          >
            <el-table-column label="成员" min-width="150" prop="memberName">
              <template #default="{ row }">{{ show(row.memberName) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90">
              <template #default="{ row }">
                <StatusTag
                  :domain="SYSTEM_LABEL_DOMAIN"
                  :value="memberTypeLabel(row.memberType)"
                />
              </template>
            </el-table-column>
            <el-table-column label="岗位" min-width="130">
              <template #default="{ row }">{{ show(row.postName) }}</template>
            </el-table-column>
            <el-table-column label="部门" min-width="130">
              <template #default="{ row }">{{ show(row.deptName) }}</template>
            </el-table-column>
            <el-table-column label="成员 ID" min-width="160" prop="memberId">
              <template #default="{ row }">
                <code>{{ show(row.memberId) }}</code>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="120">
              <template #default="{ row }">
                <el-button
                  link
                  size="small"
                  type="danger"
                  @click="removeMember(row)"
                >
                  <IconifyIconOffline
                    :icon="RiDeleteBinLine"
                    class="system-group-member__icon"
                  />
                  移除
                </el-button>
              </template>
            </el-table-column>
          </el-table>
          <p class="system-group-member__hint">
            组会参与权限向上展开；已加入的组不能再被嵌套，避免成环。
          </p>
        </L3State>
      </section>
    </div>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      title="添加组成员"
      width="min(520px, 94vw)"
    >
      <el-form label-position="right" label-width="90px">
        <el-form-item label="成员类型" required>
          <el-select v-model="memberType" style="width: 100%">
            <el-option label="人员（U）" value="U" />
            <el-option label="部门（D）" value="D" />
            <el-option label="用户组（G）" value="G" />
            <el-option label="角色（R）" value="R" />
          </el-select>
        </el-form-item>

        <el-form-item v-if="memberType === 'R'" label="选择角色" required>
          <el-select
            v-model="memberIds"
            multiple
            filterable
            clearable
            placeholder="选择要加入的角色（可多选）"
            style="width: 100%"
          >
            <el-option
              v-for="role in roleOptions"
              :key="role.roleId"
              :disabled="isRoleDisabled(role)"
              :label="roleOptionLabel(role)"
              :value="role.roleId ?? ''"
            />
          </el-select>
          <span v-if="roleError" class="system-group-member__hint">
            角色名册取不到（{{ roleError }}）
          </span>
        </el-form-item>

        <el-form-item v-if="memberType === 'U'" label="选择人员" required>
          <el-select
            v-model="memberIds"
            :loading="userLoading"
            multiple
            filterable
            remote
            clearable
            :remote-method="searchUsers"
            reserve-keyword
            placeholder="输入用户名/姓名搜索（默认前 20 条，可多选）"
            style="width: 100%"
          >
            <el-option
              v-for="user in userChoices"
              :key="user.userId"
              :label="`${user.realName || user.username || user.userId}（${user.username || user.userId}）`"
              :value="user.userId ?? ''"
            />
          </el-select>
        </el-form-item>

        <el-form-item v-if="memberType === 'D'" label="选择部门" required>
          <el-select
            v-model="memberIds"
            multiple
            filterable
            clearable
            placeholder="选择部门（可多选）"
            style="width: 100%"
          >
            <el-option
              v-for="dept in deptOptions"
              :key="dept.id"
              :label="dept.name ?? dept.id"
              :value="dept.id ?? ''"
            />
          </el-select>
          <span v-if="deptError" class="system-group-member__hint">
            部门树取不到（{{ deptError }}）
          </span>
        </el-form-item>

        <el-form-item v-if="memberType === 'G'" label="选择用户组" required>
          <el-select
            v-model="memberIds"
            multiple
            filterable
            clearable
            placeholder="选择要加入的组（不能选自己，可多选）"
            style="width: 100%"
          >
            <el-option
              v-for="group in groupChoices"
              :key="group.groupId"
              :label="group.groupName ?? group.groupId"
              :value="group.groupId ?? ''"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="目标组">
          <span class="system-group-member__hint">
            {{ selectedGroup?.groupName ?? "—" }}（{{
              selectedGroupId || "未选择"
            }}）｜已选 {{ memberIds.length }} 个成员，一次提交，重复自动跳过
          </span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="adding" type="primary" @click="addMember">
          <IconifyIconOffline
            :icon="RiAddLine"
            class="system-group-member__icon"
          />
          加入
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.system-group-member {
  padding: 12px 16px;
}

.system-group-member__legacy,
.system-group-member__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-group-member__body {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.system-group-member__groups {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  flex: 0 0 30%;
  min-width: 260px;
  padding: 10px 12px;
}

.system-group-member__members {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  flex: 1 1 520px;
  min-width: 380px;
  padding: 10px 12px;
}

.system-group-member__panel-head {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 8px;
}

.system-group-member__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.system-group-member__filter {
  margin-left: auto;
}

.system-group-member__group-name {
  align-items: center;
  display: inline-flex;
  gap: 6px;
}

.system-group-member__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
