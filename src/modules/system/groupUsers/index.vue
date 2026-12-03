<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemGroupGet,
  systemGroupUsers,
  type GroupUser,
  type GroupUserPage
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  GROUP_USERS_PAGE_SIZES,
  buildGroupUsersQuery,
  groupUserKey,
  groupUsersTitle,
  sexLabel,
  statusLabel
} from "./config";
import RiSearchLine from "~icons/ri/search-line";
import RiArrowGoBackLine from "~icons/ri/arrow-go-back-line";
defineOptions({ name: "SystemGroupUsers" });
const route = useRoute();
const router = useRouter();
const groupId = ref(String(route.query.groupId ?? ""));
const groupName = ref("");
const rows = ref<GroupUser[]>([]);
const total = ref(0);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const userName = ref("");
const realName = ref("");
const sex = ref("");
const page = ref(1);
const pageSize = ref(10);
let seq = 0;
let ctl: AbortController | null = null;
const title = computed(() => groupUsersTitle(groupName.value));
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
async function loadGroup() {
  if (!groupId.value) return;
  const outcome = await systemGroupGet(groupId.value);
  if (!isFailure(outcome) && outcome.data) {
    groupName.value = outcome.data.groupName ?? "";
  }
}
async function loadList() {
  if (!groupId.value) {
    rows.value = [];
    total.value = 0;
    view.value = {
      state: "empty",
      message: "URL 缺少 groupId，请从「权限组管理」的「用户列表」进入",
      retryable: false
    };
    return;
  }
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  view.value = loadingView();
  const outcome = await systemGroupUsers(
    buildGroupUsersQuery(
      groupId.value,
      {
        userName: userName.value,
        realName: realName.value,
        sex: sex.value
      },
      page.value,
      pageSize.value
    ),
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    view.value = toStateView(outcome);
    return;
  }
  const data = outcome.data as GroupUserPage;
  rows.value = Array.isArray(data?.list) ? data.list : [];
  total.value = Number(data?.total ?? 0);
  view.value = toStateView(outcome, rows.value.length === 0);
}
function search() {
  page.value = 1;
  void loadList();
}
function resetFilters() {
  userName.value = "";
  realName.value = "";
  sex.value = "";
  search();
}
function goBack() {
  if (window.history.length > 1) {
    void router.back();
    return;
  }
  void router.push("/system/group");
}
function onPageChange(next: number) {
  page.value = next;
  void loadList();
}
const rowKeyOf = (row: GroupUser) => groupUserKey(row, 0);
function onSizeChange(size: number) {
  pageSize.value = size;
  page.value = 1;
  void loadList();
}
onMounted(() => {
  void loadGroup();
  void loadList();
});
</script>

<template>
  <div class="l3-page l3-controls group-users">
    <el-alert :closable="false" class="group-users__caveat" type="info">
      <template #title>组用户列表｜只读</template>
      <p>
        只显示本组直接加入的人员，不含子组、部门展开的成员。
        密码、照片等敏感列一律不出。
      </p>
      <p class="group-users__hint">加/移成员请走「组员维护」页。</p>
    </el-alert>

    <section class="group-users__block">
      <header class="group-users__head">
        <strong>{{ title }}</strong>
        <span class="group-users__hint">共 {{ total }} 人</span>
      </header>

      <div class="group-users__bar">
        <span class="group-users__label">用户名</span>
        <el-input
          v-model="userName"
          clearable
          placeholder="用户名（模糊）"
          style="width: 160px"
          @keyup.enter="search"
          @clear="search"
        />
        <span class="group-users__label">姓名</span>
        <el-input
          v-model="realName"
          clearable
          placeholder="姓名（模糊）"
          style="width: 160px"
          @keyup.enter="search"
          @clear="search"
        />
        <span class="group-users__label">性别</span>
        <el-select
          v-model="sex"
          clearable
          placeholder="全部"
          style="width: 110px"
          @change="search"
        >
          <el-option label="男（0）" value="0" />
          <el-option label="女（1）" value="1" />
        </el-select>
        <el-button
          :loading="loading"
          size="small"
          type="primary"
          @click="search"
        >
          <IconifyIconOffline :icon="RiSearchLine" class="group-users__icon" />
          查询
        </el-button>
        <el-button size="small" @click="resetFilters">重置</el-button>
        <el-button size="small" @click="goBack">
          <IconifyIconOffline
            :icon="RiArrowGoBackLine"
            class="group-users__icon"
          />
          返回
        </el-button>
      </div>

      <L3State
        :view="view"
        min-height="260px"
        show-slot-on-empty
        @retry="loadList"
      >
        <el-table
          class="l3-table"
          :data="rows"
          :row-key="rowKeyOf"
          border
          size="small"
        >
          <el-table-column label="用户名" min-width="120" prop="username">
            <template #default="{ row }">{{ show(row.username) }}</template>
          </el-table-column>
          <el-table-column label="姓名" min-width="120" prop="realName">
            <template #default="{ row }">{{ show(row.realName) }}</template>
          </el-table-column>
          <el-table-column label="邮箱" min-width="170">
            <template #default="{ row }">{{ show(row.email) }}</template>
          </el-table-column>
          <el-table-column label="手机" min-width="130">
            <template #default="{ row }">{{ show(row.mobile) }}</template>
          </el-table-column>
          <el-table-column label="电话" min-width="130">
            <template #default="{ row }">{{ show(row.phone) }}</template>
          </el-table-column>
          <el-table-column label="性别" width="80" align="center">
            <template #default="{ row }">{{ sexLabel(row.sex) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="80" align="center">
            <template #default="{ row }">
              <StatusTag
                :domain="SYSTEM_LABEL_DOMAIN"
                :value="statusLabel(row.disabled)"
              />
            </template>
          </el-table-column>
        </el-table>
        <PagerBar
          :page-no="page"
          :page-size="pageSize"
          :page-sizes="GROUP_USERS_PAGE_SIZES"
          :total="total"
          layout="total, sizes, prev, pager, next"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
        <p class="group-users__hint">
          本页只读；维护成员请从「权限组管理 → 组员维护」进入。
        </p>
      </L3State>
    </section>
  </div>
</template>

<style scoped lang="scss">
.group-users {
  padding: 12px 16px;
}

.group-users__caveat {
  margin-bottom: 12px;
}

.group-users__hint,
.group-users__label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.group-users__block {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  padding: 10px 12px;
}

.group-users__head {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 8px;
}

.group-users__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.group-users__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
