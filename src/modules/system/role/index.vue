<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import { systemRoleTree, type RoleNode } from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiShieldUserLine from "~icons/ri/shield-user-line";
defineOptions({ name: "SystemRole" });
const router = useRouter();
const rows = ref<RoleNode[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const permissionsOf = (row: RoleNode) =>
  Array.isArray(row.permissions) ? row.permissions : [];
async function load() {
  loading.value = true;
  view.value = loadingView();
  const outcome = await systemRoleTree();
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    view.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data;
  view.value = toStateView(outcome, rows.value.length === 0);
}
onMounted(load);
</script>

<template>
  <div class="l3-page l3-controls system-role">
    <el-alert :closable="false" class="system-role__caveat" type="warning">
      <template #title>角色名册（只读）｜不参与菜单授权</template>
      <p class="system-role__warning">
        本页仅作名册查看，角色不参与菜单或模块授权，修改不会改变任何权限。
        要授权请到「权限设置」页。
      </p>
      <p>「授权菜单」列显示该组当前已授权的菜单。</p>
    </el-alert>

    <div class="system-role__bar">
      <el-button :loading="loading" @click="load">
        <IconifyIconOffline :icon="RiRefreshLine" class="system-role__icon" />
        刷新
      </el-button>
      <el-button @click="router.push('/system/permission')">
        <IconifyIconOffline
          :icon="RiShieldUserLine"
          class="system-role__icon"
        />
        去权限设置
      </el-button>
      <span class="system-role__hint">
        共
        {{ rows.length }} 个用户组；本页只读，授权编辑在「权限设置」页
      </span>
    </div>

    <L3State :view="view" min-height="220px" show-slot-on-empty @retry="load">
      <el-table
        class="l3-table"
        :data="rows"
        border
        row-key="roleId"
        size="small"
      >
        <el-table-column label="组名称" min-width="220" prop="roleName">
          <template #default="{ row }">{{ row.roleName || "—" }}</template>
        </el-table-column>
        <el-table-column label="组 ID" min-width="180" prop="roleId">
          <template #default="{ row }">{{ row.roleId || "—" }}</template>
        </el-table-column>
        <el-table-column label="授权菜单数" width="110">
          <template #default="{ row }">{{
            permissionsOf(row).length
          }}</template>
        </el-table-column>
        <el-table-column label="授权菜单" min-width="320">
          <template #default="{ row }">
            <StatusTag
              v-for="code in permissionsOf(row)"
              :key="code"
              class="system-role__tag"
              :domain="SYSTEM_LABEL_DOMAIN"
              :value="code"
            />
            <span v-if="permissionsOf(row).length === 0">—</span>
          </template>
        </el-table-column>
      </el-table>
    </L3State>
  </div>
</template>

<style scoped lang="scss">
.system-role {
  padding: 12px 16px;
}

.system-role__caveat {
  margin-bottom: 12px;
}

.system-role__legacy,
.system-role__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-role__warning {
  color: var(--el-color-warning-dark-2);
  font-weight: 600;
}

.system-role__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.system-role__tag {
  margin: 2px 4px 2px 0;
}

.system-role__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
