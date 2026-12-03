<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox, ElTree } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemGroupList,
  systemGroupMenus,
  systemGroupMenusSave,
  systemMenuTree,
  type GroupNode,
  type MenuNode
} from "@/api/system";
import RiSearchLine from "~icons/ri/search-line";
import RiTeamLine from "~icons/ri/team-line";
import RiSaveLine from "~icons/ri/save-line";
import RiEraserLine from "~icons/ri/eraser-line";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiArrowDownSLine from "~icons/ri/arrow-down-s-line";
import RiArrowUpSLine from "~icons/ri/arrow-up-s-line";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  buildMenuTree,
  buildPermissionGroupsQuery,
  type MenuTreeNode
} from "./config";
defineOptions({ name: "SystemPermission" });
const router = useRouter();
const groups = ref<GroupNode[]>([]);
const groupView = ref<StateView>(loadingView());
const groupLoading = ref(false);
const keyword = ref("");
const selectedGroupId = ref("");
const selectedGroup = computed(() =>
  groups.value.find(group => group.groupId === selectedGroupId.value)
);
const menuNodes = ref<MenuTreeNode[]>([]);
const allNodes = ref<MenuNode[]>([]);
const showDisabled = ref(false);
const menuView = ref<StateView>({
  state: "empty",
  message: "先在左侧选择用户组",
  retryable: false
});
const menuLoading = ref(false);
const menuKeyword = ref("");
const checkedCount = ref(0);
const treeRef = ref<InstanceType<typeof ElTree> | null>(null);
const expandAll = ref(true);
const treeKey = ref(0);
const grantedIds = ref<string[]>([]);
let groupSeq = 0;
let menuSeq = 0;
let groupCtl: AbortController | null = null;
let treeCtl: AbortController | null = null;
let grantCtl: AbortController | null = null;
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
async function loadGroups(preserveSelection = true) {
  groupCtl?.abort();
  groupCtl = new AbortController();
  const current = ++groupSeq;
  groupLoading.value = true;
  groupView.value = loadingView();
  const outcome = await systemGroupList(
    buildPermissionGroupsQuery(keyword.value),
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
  const before = selectedGroupId.value;
  if (
    !preserveSelection ||
    !groups.value.some(group => group.groupId === selectedGroupId.value)
  ) {
    selectedGroupId.value = groups.value[0]?.groupId ?? "";
  }
  if (selectedGroupId.value !== before) {
    void loadMenus(selectedGroupId.value);
  }
}
async function loadMenus(groupId: string) {
  if (!groupId) {
    menuNodes.value = [];
    grantedIds.value = [];
    checkedCount.value = 0;
    menuView.value = {
      state: "empty",
      message: "先在左侧选择用户组",
      retryable: false
    };
    return;
  }
  treeCtl?.abort();
  grantCtl?.abort();
  treeCtl = new AbortController();
  grantCtl = new AbortController();
  const current = ++menuSeq;
  menuLoading.value = true;
  menuView.value = loadingView();
  const [treeOutcome, grantedOutcome] = await Promise.all([
    systemMenuTree(treeCtl.signal),
    systemGroupMenus(groupId, grantCtl.signal)
  ]);
  if (current !== menuSeq) return;
  menuLoading.value = false;
  if (isFailure(treeOutcome)) {
    menuNodes.value = [];
    menuView.value = toStateView(treeOutcome);
    return;
  }
  allNodes.value = treeOutcome.data;
  menuNodes.value = buildMenuTree(treeOutcome.data, {
    hideDisabled: !showDisabled.value
  });
  if (isFailure(grantedOutcome)) {
    grantedIds.value = [];
    menuView.value = toStateView(grantedOutcome);
    return;
  }
  menuView.value = toStateView(treeOutcome, menuNodes.value.length === 0);
  grantedIds.value = grantedOutcome.data.map(String);
  await nextTick();
  restoreChecked();
  if (menuKeyword.value.trim()) treeRef.value?.filter(menuKeyword.value.trim());
}
function restoreChecked() {
  const tree = treeRef.value;
  if (!tree) return;
  tree.setCheckedKeys([]);
  for (const id of grantedIds.value) {
    tree.setChecked(id, true, false);
  }
  syncCheckedCount();
}
async function toggleExpand(expand: boolean) {
  expandAll.value = expand;
  treeKey.value += 1;
  await nextTick();
  restoreChecked();
  if (menuKeyword.value.trim()) treeRef.value?.filter(menuKeyword.value.trim());
}
function syncCheckedCount() {
  checkedCount.value = treeRef.value?.getCheckedKeys().length ?? 0;
}
watch(showDisabled, async () => {
  if (!allNodes.value.length) return;
  menuNodes.value = buildMenuTree(allNodes.value, {
    hideDisabled: !showDisabled.value
  });
  treeKey.value += 1;
  await nextTick();
  restoreChecked();
  if (menuKeyword.value.trim()) treeRef.value?.filter(menuKeyword.value.trim());
});
function selectGroup(row: GroupNode) {
  if (!row.groupId || row.groupId === selectedGroupId.value) return;
  selectedGroupId.value = row.groupId;
  void loadMenus(row.groupId);
}
function searchGroups() {
  void loadGroups(false);
}
function goPrivsGroup() {
  void router.push({ path: "/system/group" });
}
async function saveMenus() {
  const groupId = selectedGroupId.value;
  if (!groupId) {
    ElMessage.warning("请选择要分配权限的节点");
    return;
  }
  const checked = (treeRef.value?.getCheckedKeys() ?? []).map(String);
  const hiddenIds = showDisabled.value
    ? new Set<string>()
    : new Set(
        allNodes.value
          .filter(node => node.disabled && node.menuId)
          .map(node => String(node.menuId))
      );
  const preserved = grantedIds.value.filter(id => hiddenIds.has(id));
  const menuIds = [...new Set([...checked, ...preserved])];
  try {
    await ElMessageBox.confirm(
      `将「${selectedGroup.value?.groupName ?? groupId}」的菜单授权覆盖为当前勾选的 ${checked.length} 项` +
        (preserved.length
          ? `（另保留 ${preserved.length} 项已隐藏的停用行授权）`
          : "") +
        "？（覆盖式：未勾选的已有授权会被移除；空勾选＝清空授权）",
      "保存组授权",
      {
        type: "warning",
        confirmButtonText: "覆盖保存",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  menuLoading.value = true;
  const outcome = await systemGroupMenusSave(groupId, menuIds);
  menuLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("保存成功！");
  await loadGroups();
  void loadMenus(groupId);
}
function clearChecked() {
  treeRef.value?.setCheckedKeys([]);
  syncCheckedCount();
}
const filterNode = (value: string, data: MenuTreeNode) => {
  const kw = value.trim().toLowerCase();
  if (!kw) return true;
  return (
    (data.menuName ?? "").toLowerCase().includes(kw) ||
    (data.menuId ?? "").toLowerCase().includes(kw) ||
    (data.url ?? "").toLowerCase().includes(kw)
  );
};
watch(menuKeyword, value => treeRef.value?.filter(value));
onMounted(() => {
  void loadGroups(false);
});
</script>

<template>
  <div class="l3-page l3-controls system-permission">
    <el-alert :closable="false" class="system-permission__caveat" type="info">
      <template #title>权限设置｜按用户组授权</template>
      <p>
        左栏选择授权对象，右栏勾选菜单并保存。成员与用户的维护入口在「权限组管理」页。
        权限统一按用户组授予，不按角色划分。
      </p>
      <p class="system-permission__legacy">
        保存为<strong>覆盖式</strong>：用本次勾选整体替换该组原有授权，不勾选任何菜单即清空授权。
      </p>
    </el-alert>

    <div class="system-permission__body">
      <section class="system-permission__groups">
        <header class="system-permission__panel-head">
          <strong>选择授权对象</strong>
          <span class="system-permission__hint">
            共 {{ groups.length }} 个权限组
          </span>
        </header>
        <div class="system-permission__bar">
          <el-input
            v-model="keyword"
            clearable
            placeholder="组名关键字"
            style="width: 160px"
            @keyup.enter="searchGroups"
            @clear="searchGroups"
          />
          <el-button :loading="groupLoading" size="small" @click="searchGroups">
            <IconifyIconOffline
              :icon="RiSearchLine"
              class="system-permission__icon"
            />
            查询
          </el-button>
          <el-button size="small" @click="goPrivsGroup">
            <IconifyIconOffline
              :icon="RiTeamLine"
              class="system-permission__icon"
            />
            权限组管理
          </el-button>
        </div>
        <L3State
          :view="groupView"
          min-height="220px"
          show-slot-on-empty
          @retry="loadGroups(false)"
        >
          <el-table
            class="l3-table"
            :data="groups"
            border
            highlight-current-row
            :current-row-key="selectedGroupId"
            row-key="groupId"
            size="small"
            @row-click="selectGroup"
          >
            <el-table-column label="组名" min-width="130" prop="groupName">
              <template #default="{ row }">{{ show(row.groupName) }}</template>
            </el-table-column>
            <el-table-column label="别名" min-width="110">
              <template #default="{ row }">{{ show(row.alias) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="80" align="center">
              <template #default="{ row }">
                <StatusTag
                  :domain="SYSTEM_LABEL_DOMAIN"
                  :value="row.disabled ? '停用' : '启用'"
                />
              </template>
            </el-table-column>
            <el-table-column label="排序" width="64" align="center">
              <template #default="{ row }">{{ show(row.orderNo) }}</template>
            </el-table-column>
            <el-table-column
              label="成员"
              width="56"
              prop="memberCount"
              align="center"
            >
              <template #default="{ row }">{{ row.memberCount ?? 0 }}</template>
            </el-table-column>
            <el-table-column
              label="菜单"
              width="56"
              prop="menuCount"
              align="center"
            >
              <template #default="{ row }">{{ row.menuCount ?? 0 }}</template>
            </el-table-column>
          </el-table>
        </L3State>
      </section>

      <section class="system-permission__menus">
        <header class="system-permission__panel-head">
          <strong>
            {{
              selectedGroup
                ? `【${selectedGroup.groupName}】权限设置`
                : "权限设置"
            }}
          </strong>
          <span class="system-permission__hint">
            {{
              selectedGroupId
                ? `已勾选 ${checkedCount} 项`
                : "先在左侧选择用户组"
            }}
          </span>
        </header>
        <div class="system-permission__bar">
          <el-input
            v-model="menuKeyword"
            clearable
            placeholder="菜单名 / ID / URL"
            style="width: 200px"
          />
          <el-button
            :disabled="menuNodes.length === 0"
            size="small"
            @click="toggleExpand(true)"
          >
            <IconifyIconOffline
              :icon="RiArrowDownSLine"
              class="system-permission__icon"
            />
            展开
          </el-button>
          <el-button
            :disabled="menuNodes.length === 0"
            size="small"
            @click="toggleExpand(false)"
          >
            <IconifyIconOffline
              :icon="RiArrowUpSLine"
              class="system-permission__icon"
            />
            收起
          </el-button>
          <el-switch
            v-model="showDisabled"
            size="small"
            active-text="显示停用"
            class="system-permission__switch"
          />
          <el-button
            :disabled="!selectedGroupId"
            :loading="menuLoading"
            size="small"
            type="primary"
            @click="saveMenus"
          >
            <IconifyIconOffline
              :icon="RiSaveLine"
              class="system-permission__icon"
            />
            保存
          </el-button>
          <el-button
            :disabled="!selectedGroupId"
            size="small"
            @click="clearChecked"
          >
            <IconifyIconOffline
              :icon="RiEraserLine"
              class="system-permission__icon"
            />
            清空勾选
          </el-button>
          <el-button
            :disabled="!selectedGroupId"
            :loading="menuLoading"
            size="small"
            @click="loadMenus(selectedGroupId)"
          >
            <IconifyIconOffline
              :icon="RiRefreshLine"
              class="system-permission__icon"
            />
            重新加载
          </el-button>
        </div>
        <L3State
          :view="menuView"
          min-height="320px"
          show-slot-on-empty
          @retry="loadMenus(selectedGroupId)"
        >
          <el-tree
            ref="treeRef"
            :key="treeKey"
            class="system-permission__tree"
            :data="menuNodes"
            node-key="menuId"
            show-checkbox
            :default-expand-all="expandAll"
            :props="{ label: 'menuName', children: 'children' }"
            :filter-node-method="filterNode"
            @check="syncCheckedCount"
          >
            <template #default="{ data }">
              <span class="system-permission__tree-node">
                <span>{{ show(data.menuName) }}</span>
                <StatusTag
                  v-if="data.disabled"
                  :domain="SYSTEM_LABEL_DOMAIN"
                  value="停用"
                />
                <span v-if="data.url" class="system-permission__url">{{
                  data.url
                }}</span>
              </span>
            </template>
          </el-tree>
          <p class="system-permission__hint">
            菜单树包含已停用的菜单，停用项不可勾选。
          </p>
        </L3State>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.system-permission {
  padding: 12px 16px;
}

.system-permission__caveat {
  margin-bottom: 12px;
}

.system-permission__legacy,
.system-permission__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-permission__body {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.system-permission__groups {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  flex: 0 0 44%;
  min-width: 360px;
  padding: 10px 12px;
}

.system-permission__menus {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  flex: 1 1 420px;
  min-width: 360px;
  padding: 10px 12px;
}

.system-permission__panel-head {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 8px;
}

.system-permission__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.system-permission__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}

.system-permission__tree {
  font-size: 13px;
}

.system-permission__tree-node {
  align-items: center;
  display: inline-flex;
  gap: 6px;
}

.system-permission__url {
  color: var(--el-text-color-placeholder);
  font-size: 11px;
}
</style>
