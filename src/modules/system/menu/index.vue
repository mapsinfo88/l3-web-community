<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox, ElTree } from "element-plus";
import { onClickOutside } from "@vueuse/core";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemMenuDelete,
  systemMenuGet,
  systemMenuSave,
  systemMenuTree,
  type MenuNode
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { buildMenuTree, type MenuTreeNode } from "../permission/config";
import {
  MENU_LIMITS,
  MENU_ROOT_ID,
  filterParentCandidates,
  findSiblingDuplicate,
  isTopLevelMenu,
  isVirtualRoot,
  menuDeletePrompt,
  menuLengthIssue,
  topLevelRiskWarning,
  wrapMenuTreeWithRoot
} from "./config";
import RiAddLine from "~icons/ri/add-line";
import RiEditLine from "~icons/ri/edit-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiArrowDownSLine from "~icons/ri/arrow-down-s-line";
import RiArrowUpSLine from "~icons/ri/arrow-up-s-line";
import RiSearchLine from "~icons/ri/search-line";
import RiMenuLine from "~icons/ri/menu-line";
import RiFolderOpenLine from "~icons/ri/folder-open-line";
import RiFolderLine from "~icons/ri/folder-line";
import RiFileTextLine from "~icons/ri/file-text-line";
import RiCursorLine from "~icons/ri/cursor-line";
import RiInformationLine from "~icons/ri/information-line";
defineOptions({ name: "SystemMenu" });
const nodes = ref<MenuNode[]>([]);
const treeView = ref<StateView>(loadingView());
const showDisabled = ref(false);
const loading = ref(false);
const keyword = ref("");
const selectedId = ref(MENU_ROOT_ID);
const treeRef = ref<InstanceType<typeof ElTree> | null>(null);
const expandAll = ref(true);
const treeKey = ref(0);
const menuRef = ref<HTMLElement | null>(null);
const menuVisible = ref(false);
const menuOnRoot = ref(false);
const menuPos = reactive({ x: 0, y: 0 });
const closeMenu = () => {
  menuVisible.value = false;
};
onClickOutside(menuRef, closeMenu);
function onNodeContextMenu(event: MouseEvent, data: MenuTreeNode) {
  event.preventDefault();
  selectNode(data);
  menuOnRoot.value = isVirtualRoot(data.menuId);
  menuPos.x = event.clientX;
  menuPos.y = event.clientY;
  menuVisible.value = true;
}
const typeOptions = [
  { label: "菜单", value: "1" },
  { label: "按钮/权限点", value: "0" }
];
const dialogVisible = ref(false);
const saving = ref(false);
const form = reactive({
  menuId: "",
  menuName: "",
  parentId: "0",
  type: "1",
  url: "",
  icon: "",
  orderNo: "",
  description: "",
  disabled: false
});
const editing = computed(() => form.menuId !== "");
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const realNodes = computed(() => nodes.value.filter(node => !!node.menuId));
const realTree = computed(() =>
  buildMenuTree(nodes.value, { hideDisabled: !showDisabled.value })
);
const displayTree = computed(() => wrapMenuTreeWithRoot(realTree.value));
const stats = computed(() => {
  const tops = realNodes.value.filter(node => isTopLevelMenu(node)).length;
  const buttons = realNodes.value.filter(node => node.type === "0").length;
  const menus = realNodes.value.length - buttons;
  const disabled = realNodes.value.filter(node => node.disabled).length;
  return { tops, menus, subMenus: menus - tops, buttons, disabled };
});
const isRootSelected = computed(() => isVirtualRoot(selectedId.value));
const selected = computed(() =>
  isRootSelected.value
    ? undefined
    : nodes.value.find(node => node.menuId === selectedId.value)
);
const canEdit = computed(
  () => !!selected.value && !isVirtualRoot(selected.value.menuId)
);
const nameById = computed(
  () =>
    new Map(
      nodes.value
        .filter(node => node.menuId)
        .map(node => [node.menuId as string, node.menuName ?? node.menuId!])
    )
);
const parentLabel = (parentId?: string | null) => {
  if (!parentId || parentId === "0" || parentId === "-1") return "（根节点）";
  return nameById.value.get(parentId) ?? parentId;
};
const typeLabel = (type?: string | null) => {
  if (type === "1") return "菜单";
  if (type === "0") return "按钮/权限点";
  return type ? `类型 ${type}` : "—";
};
const parentTree = computed(() => {
  const excluded = new Set<string>();
  if (form.menuId) {
    const collect = (id: string) => {
      excluded.add(id);
      for (const node of nodes.value) {
        if (node.parentId === id && node.menuId) collect(node.menuId);
      }
    };
    collect(form.menuId);
  }
  const filterTree = (list: MenuTreeNode[]): MenuTreeNode[] =>
    list
      .filter(node => !excluded.has(node.menuId as string))
      .map(node => ({ ...node, children: filterTree(node.children) }));
  const rootOption = {
    menuId: "0",
    menuName: "（根节点）",
    type: "1",
    children: []
  } as MenuTreeNode;
  const candidates = filterTree(
    form.menuId ? buildMenuTree(nodes.value) : realTree.value
  );
  return [
    rootOption,
    ...(form.menuId ? candidates : filterParentCandidates(candidates))
  ];
});
const childCount = (data: MenuTreeNode) => data.children?.length ?? 0;
function nodeIcon(data: MenuTreeNode) {
  if (isVirtualRoot(data.menuId)) return RiMenuLine;
  if (data.type === "0") return RiCursorLine;
  if (isTopLevelMenu(data)) return RiFolderOpenLine;
  return childCount(data) > 0 ? RiFolderLine : RiFileTextLine;
}
async function focusSelected() {
  await nextTick();
  treeRef.value?.setCurrentKey(selectedId.value || MENU_ROOT_ID);
  if (keyword.value.trim()) treeRef.value?.filter(keyword.value.trim());
}
async function loadMenus() {
  loading.value = true;
  treeView.value = loadingView();
  const outcome = await systemMenuTree();
  loading.value = false;
  if (isFailure(outcome)) {
    nodes.value = [];
    treeView.value = toStateView(outcome);
    return;
  }
  nodes.value = outcome.data;
  treeView.value = toStateView(outcome, nodes.value.length === 0);
  if (!isRootSelected.value && !selected.value) {
    selectedId.value = MENU_ROOT_ID;
  }
  await focusSelected();
}
function selectNode(data: MenuTreeNode) {
  selectedId.value = data.menuId ?? MENU_ROOT_ID;
  closeMenu();
}
async function toggleExpand(expand: boolean) {
  expandAll.value = expand;
  treeKey.value += 1;
  await focusSelected();
}
function openCreate() {
  Object.assign(form, {
    menuId: "",
    menuName: "",
    parentId: selected.value?.menuId || "0",
    type: "1",
    url: "",
    icon: "",
    orderNo: "",
    description: "",
    disabled: false
  });
  dialogVisible.value = true;
}
async function openEdit() {
  if (isRootSelected.value) {
    ElMessage.warning("此节点为根节点，不能修改");
    return;
  }
  if (!selectedId.value) {
    ElMessage.warning("请先在左侧选择菜单");
    return;
  }
  const outcome = await systemMenuGet(selectedId.value);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (!outcome.data) {
    ElMessage.warning("该菜单查不到，可能已被删除");
    await loadMenus();
    return;
  }
  const data = outcome.data;
  Object.assign(form, {
    menuId: data.menuId ?? "",
    menuName: data.menuName ?? "",
    parentId: data.parentId || "0",
    type: data.type ?? "1",
    url: data.url ?? "",
    icon: data.icon ?? "",
    orderNo:
      data.orderNo === undefined || data.orderNo === null
        ? ""
        : String(data.orderNo),
    description: data.description ?? "",
    disabled: data.disabled === true
  });
  dialogVisible.value = true;
}
async function confirmTopLevelRisk(name: string, parentId: string) {
  const original =
    nodes.value.find(node => node.menuId === form.menuId) ?? null;
  const warning = topLevelRiskWarning(original, {
    menuName: name,
    parentId
  });
  if (!warning) return true;
  try {
    await ElMessageBox.confirm(warning, "顶级菜单改名风险", {
      type: "warning",
      confirmButtonText: "确认修改",
      cancelButtonText: "取消"
    });
    return true;
  } catch {
    return false;
  }
}
async function save() {
  const name = form.menuName.trim();
  if (!name) {
    ElMessage.warning("菜单名称不能为空");
    return;
  }
  const parentId = (form.parentId || "0").trim() || "0";
  const lengthIssue = menuLengthIssue({
    menuName: name,
    url: form.url,
    icon: form.icon,
    description: form.description
  });
  if (lengthIssue) {
    ElMessage.warning(lengthIssue);
    return;
  }
  if (form.orderNo.trim() && !Number.isInteger(Number(form.orderNo))) {
    ElMessage.warning("排序号必须是整数");
    return;
  }
  const duplicate = findSiblingDuplicate(
    nodes.value,
    parentId,
    name,
    form.menuId || undefined
  );
  if (duplicate) {
    ElMessage.warning(`同一个上级下已有同名菜单：「${duplicate.menuName}」`);
    return;
  }
  if (editing.value && !(await confirmTopLevelRisk(name, parentId))) {
    return;
  }
  const payload: MenuNode = {
    menuName: name,
    parentId,
    type: form.type || null,
    url: form.url.trim() || null,
    icon: form.icon.trim() || null,
    orderNo: form.orderNo.trim() ? Number(form.orderNo) : null,
    description: form.description.trim() || null,
    disabled: form.disabled
  };
  if (form.menuId) payload.menuId = form.menuId;
  saving.value = true;
  const outcome = await systemMenuSave(payload);
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  const saved = (
    outcome.data as {
      menu?: MenuNode;
    }
  )?.menu;
  dialogVisible.value = false;
  ElMessage.success(editing.value ? "已保存" : "已新增");
  await loadMenus();
  if (saved?.menuId) {
    selectedId.value = saved.menuId;
    await focusSelected();
  }
}
function descendantsCount(id: string): number {
  let count = 0;
  const queue: string[] = [id];
  while (queue.length) {
    const current = queue.shift() as string;
    for (const node of nodes.value) {
      if (node.parentId === current && node.menuId) {
        count += 1;
        queue.push(node.menuId);
      }
    }
  }
  return count;
}
async function remove() {
  if (isRootSelected.value) {
    ElMessage.warning("根节点不能删除");
    return;
  }
  if (!selectedId.value) {
    ElMessage.warning("请先在左侧选择菜单");
    return;
  }
  const node = selected.value;
  if (!node) return;
  const prompt = menuDeletePrompt(
    descendantsCount(selectedId.value),
    isTopLevelMenu(node)
  );
  try {
    await ElMessageBox.confirm(prompt.message, prompt.title, {
      type: "warning",
      confirmButtonText: prompt.confirmButtonText,
      cancelButtonText: "取消"
    });
  } catch {
    return;
  }
  const outcome = await systemMenuDelete(selectedId.value);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已删除");
  selectedId.value = MENU_ROOT_ID;
  await loadMenus();
}
function ctxCreate() {
  closeMenu();
  openCreate();
}
function ctxEdit() {
  closeMenu();
  void openEdit();
}
async function ctxRemove() {
  closeMenu();
  await remove();
}
const filterNode = (value: string, data: MenuTreeNode) => {
  if (isVirtualRoot(data.menuId)) return true;
  const kw = value.trim().toLowerCase();
  if (!kw) return true;
  return (
    (data.menuName ?? "").toLowerCase().includes(kw) ||
    (data.url ?? "").toLowerCase().includes(kw) ||
    (data.description ?? "").toLowerCase().includes(kw)
  );
};
watch(keyword, value => treeRef.value?.filter(value));
onMounted(() => {
  void loadMenus();
});
</script>

<template>
  <div class="l3-page l3-controls system-menu">
    <header class="sm-head">
      <div class="sm-head__main">
        <span class="sm-head__badge">
          <IconifyIconOffline :icon="RiMenuLine" />
        </span>
        <div class="sm-head__text">
          <h2>菜单设置</h2>
          <p>菜单树 · 新建、修改、删除即时生效</p>
        </div>
      </div>
      <div class="sm-stats">
        <div class="sm-stat">
          <span class="sm-stat__num">{{ stats.tops }}</span>
          <span class="sm-stat__label">顶级模块</span>
        </div>
        <div class="sm-stat">
          <span class="sm-stat__num">{{ stats.subMenus }}</span>
          <span class="sm-stat__label">子菜单</span>
        </div>
        <div class="sm-stat">
          <span class="sm-stat__num">{{ stats.buttons }}</span>
          <span class="sm-stat__label">按钮/权限点</span>
        </div>
        <div class="sm-stat" :class="{ 'is-warn': stats.disabled > 0 }">
          <span class="sm-stat__num">{{ stats.disabled }}</span>
          <span class="sm-stat__label">已停用</span>
        </div>
      </div>
    </header>

    <div class="sm-body">
      <section class="sm-card sm-card--tree">
        <div class="sm-card__head">
          <span class="sm-card__title">菜单结构</span>
          <el-tooltip placement="top" :show-after="200">
            <template #content>
              <div class="sm-tip">
                <p>树顶「菜单」是虚拟根节点，顶级模块挂在它下面。</p>
                <p>
                  有下级菜单时不能删除；删除会同时清除该菜单已授予的权限，需二次确认。
                </p>
                <p>顶级菜单名参与写权限判定，改名后该模块的写操作会被拒绝。</p>
              </div>
            </template>
            <button class="sm-hint-btn" type="button">
              <IconifyIconOffline :icon="RiInformationLine" />
              口径说明
            </button>
          </el-tooltip>
        </div>

        <div class="sm-toolbar">
          <el-button size="small" type="primary" @click="openCreate">
            <IconifyIconOffline :icon="RiAddLine" class="sm-icon" />
            新建
          </el-button>
          <el-button size="small" :disabled="!canEdit" @click="openEdit">
            <IconifyIconOffline :icon="RiEditLine" class="sm-icon" />
            修改
          </el-button>
          <el-button
            :disabled="!canEdit"
            size="small"
            type="danger"
            plain
            @click="remove"
          >
            <IconifyIconOffline :icon="RiDeleteBinLine" class="sm-icon" />
            删除
          </el-button>
          <span class="sm-toolbar__divider" />
          <el-button text size="small" @click="toggleExpand(true)">
            <IconifyIconOffline :icon="RiArrowDownSLine" class="sm-icon" />
            展开
          </el-button>
          <el-button text size="small" @click="toggleExpand(false)">
            <IconifyIconOffline :icon="RiArrowUpSLine" class="sm-icon" />
            收起
          </el-button>
          <span class="sm-toolbar__divider" />
          <el-switch
            v-model="showDisabled"
            size="small"
            active-text="显示停用"
            class="sm-toolbar__switch"
          />
        </div>

        <el-input
          v-model="keyword"
          clearable
          class="sm-search"
          placeholder="搜索菜单名 / 链接 / 备注"
        >
          <template #prefix>
            <IconifyIconOffline :icon="RiSearchLine" />
          </template>
        </el-input>

        <L3State
          :view="treeView"
          min-height="420px"
          show-slot-on-empty
          @retry="loadMenus"
        >
          <el-tree
            ref="treeRef"
            :key="treeKey"
            class="sm-tree"
            :data="displayTree"
            node-key="menuId"
            highlight-current
            :default-expand-all="expandAll"
            :props="{ label: 'menuName', children: 'children' }"
            :filter-node-method="filterNode"
            @node-click="selectNode"
            @node-contextmenu="onNodeContextMenu"
          >
            <template #default="{ data }">
              <span
                class="sm-node"
                :class="{
                  'is-root': isVirtualRoot(data.menuId),
                  'is-top': !isVirtualRoot(data.menuId) && isTopLevelMenu(data),
                  'is-button': data.type === '0'
                }"
              >
                <IconifyIconOffline
                  :icon="nodeIcon(data)"
                  class="sm-node__icon"
                />
                <span class="sm-node__label">{{ show(data.menuName) }}</span>
                <span v-if="childCount(data)" class="sm-node__count">{{
                  childCount(data)
                }}</span>
                <StatusTag
                  v-if="data.disabled"
                  :domain="SYSTEM_LABEL_DOMAIN"
                  value="停用"
                />
                <StatusTag
                  v-if="data.type === '0'"
                  :domain="SYSTEM_LABEL_DOMAIN"
                  value="按钮"
                />
              </span>
            </template>
          </el-tree>
        </L3State>
      </section>

      <section class="sm-card sm-card--detail">
        <div class="sm-card__head">
          <span class="sm-card__title">节点详情</span>
          <span class="sm-card__sub">{{
            isRootSelected ? "「菜单」根节点" : show(selected?.menuName)
          }}</span>
        </div>

        <div v-if="isRootSelected" class="sm-overview">
          <p class="sm-overview__lead">
            「菜单」是虚拟根节点，只用来收纳顶级模块，不参与鉴权。
          </p>
          <div class="sm-overview__grid">
            <div>
              <b>{{ stats.tops }}</b>
              <span>顶级模块</span>
            </div>
            <div>
              <b>{{ stats.subMenus }}</b>
              <span>子菜单</span>
            </div>
            <div>
              <b>{{ stats.buttons }}</b>
              <span>按钮/权限点</span>
            </div>
            <div>
              <b>{{ stats.disabled }}</b>
              <span>已停用</span>
            </div>
          </div>
          <ul class="sm-tips">
            <li>选中左侧节点可查看详情；右键节点＝新建/修改/删除。</li>
            <li>
              在这里新增菜单不会自动出现左侧入口，还需要在页面配置里登记。
            </li>
            <li>按钮类权限点只有授权记录，不参与访问判定。</li>
          </ul>
        </div>

        <el-empty
          v-else-if="!selected"
          description="请在左侧选择节点"
          :image-size="80"
        />

        <template v-else>
          <div class="sm-detail__title">
            <span class="sm-detail__name">{{ show(selected.menuName) }}</span>
            <StatusTag
              :domain="SYSTEM_LABEL_DOMAIN"
              :value="typeLabel(selected.type)"
            />
            <StatusTag
              v-if="selected.disabled"
              :domain="SYSTEM_LABEL_DOMAIN"
              value="已停用"
            />
          </div>
          <el-descriptions :column="1" border class="sm-detail__desc">
            <el-descriptions-item label="上级">{{
              parentLabel(selected.parentId)
            }}</el-descriptions-item>
            <el-descriptions-item label="链接">
              <span :class="{ 'sm-muted': !selected.url }">{{
                show(selected.url)
              }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="图标">
              <span :class="{ 'sm-muted': !selected.icon }">{{
                show(selected.icon)
              }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="排序">{{
              show(selected.orderNo)
            }}</el-descriptions-item>
            <el-descriptions-item label="是否启用">{{
              selected.disabled ? "停用" : "启用"
            }}</el-descriptions-item>
            <el-descriptions-item label="备注">
              <span :class="{ 'sm-muted': !selected.description }">{{
                show(selected.description)
              }}</span>
            </el-descriptions-item>
          </el-descriptions>
          <div class="sm-detail__actions">
            <el-button size="small" type="primary" plain @click="openCreate">
              <IconifyIconOffline :icon="RiAddLine" class="sm-icon" />
              在此节点下新建
            </el-button>
            <el-button size="small" @click="openEdit">
              <IconifyIconOffline :icon="RiEditLine" class="sm-icon" />
              修改
            </el-button>
          </div>
        </template>
      </section>
    </div>

    <ul
      v-if="menuVisible"
      ref="menuRef"
      class="sm-ctx"
      :style="{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }"
    >
      <li>
        <button type="button" @click="ctxCreate">
          <IconifyIconOffline :icon="RiAddLine" class="sm-icon" />
          {{ menuOnRoot ? "新建顶级菜单" : "新建下级" }}
        </button>
      </li>
      <template v-if="!menuOnRoot">
        <li>
          <button type="button" @click="ctxRemove">
            <IconifyIconOffline :icon="RiDeleteBinLine" class="sm-icon" />
            删除
          </button>
        </li>
        <li>
          <button type="button" @click="ctxEdit">
            <IconifyIconOffline :icon="RiEditLine" class="sm-icon" />
            修改
          </button>
        </li>
      </template>
    </ul>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      :title="editing ? '修改菜单' : '新建菜单'"
      width="min(620px, 94vw)"
    >
      <el-form label-position="right" label-width="90px">
        <el-form-item label="名称" required>
          <el-input
            v-model="form.menuName"
            :maxlength="MENU_LIMITS.menuName"
            placeholder="菜单名称"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="上级菜单">
          <el-tree-select
            v-model="form.parentId"
            :data="parentTree"
            :props="{ label: 'menuName', children: 'children' }"
            check-strictly
            clearable
            node-key="menuId"
            placeholder="不选=根节点"
            style="width: 100%"
          />
          <div class="sm-form__hint">
            新建时候选里不列「按钮/权限点」；已有节点原本挂在按钮下的，编辑时保留原上级。
            选「（根节点）」即建在顶级。
          </div>
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="form.type" style="width: 100%">
            <el-option
              v-for="opt in typeOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="链接">
          <el-input
            v-model="form.url"
            :maxlength="MENU_LIMITS.url"
            placeholder="如 /system/people（可留空）"
          />
        </el-form-item>
        <el-form-item label="图标">
          <el-input
            v-model="form.icon"
            :maxlength="MENU_LIMITS.icon"
            placeholder="图标名或图片路径（可留空）"
          />
        </el-form-item>
        <el-form-item label="排序">
          <el-input v-model="form.orderNo" placeholder="整数，可留空" />
        </el-form-item>
        <el-form-item label="是否启用">
          <el-switch
            v-model="form.disabled"
            active-text="停用"
            inactive-text="启用"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="form.description"
            :maxlength="MENU_LIMITS.description"
            :rows="3"
            placeholder="可留空"
            show-word-limit
            type="textarea"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save"
          >保存</el-button
        >
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.system-menu {
  padding: 12px 16px 20px;
}

.sm-head {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: space-between;
  margin-bottom: 14px;
}

.sm-head__main {
  align-items: center;
  display: flex;
  gap: 12px;
  min-width: 0;
}

.sm-head__badge {
  align-items: center;
  background: var(--el-color-primary-light-9);
  border-radius: 10px;
  color: var(--el-color-primary);
  display: inline-flex;
  flex: 0 0 auto;
  font-size: 22px;
  height: 42px;
  justify-content: center;
  width: 42px;
}

.sm-head__text {
  min-width: 0;

  h2 {
    color: var(--el-text-color-primary);
    font-size: 17px;
    font-weight: 600;
    line-height: 1.4;
    margin: 0;
  }

  p {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    margin: 2px 0 0;
  }

  code {
    background: var(--el-fill-color-light);
    border-radius: 3px;
    font-size: 11px;
    padding: 0 4px;
  }
}

.sm-stats {
  display: flex;
  gap: 8px;
}

.sm-stat {
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 72px;
  padding: 6px 10px;

  &.is-warn {
    background: var(--el-color-warning-light-9);
    border-color: var(--el-color-warning-light-7);

    .sm-stat__num {
      color: var(--el-color-warning);
    }
  }
}

.sm-stat__num {
  color: var(--el-text-color-primary);
  font-size: 17px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  line-height: 1.2;
}

.sm-stat__label {
  color: var(--el-text-color-secondary);
  font-size: 11px;
  white-space: nowrap;
}

.sm-body {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.sm-card {
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
  box-sizing: border-box;
  padding: 12px 14px 14px;
}

.sm-card--tree {
  flex: 0 0 46%;
  min-width: 380px;
}

.sm-card--detail {
  flex: 1 1 420px;
  min-width: 360px;
  overflow: auto;
}

.sm-card__head {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 10px;
}

.sm-card__title {
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 600;
  position: relative;
  padding-left: 9px;

  &::before {
    background: var(--el-color-primary);
    border-radius: 2px;
    content: "";
    height: 13px;
    left: 0;
    position: absolute;
    top: 3px;
    width: 3px;
  }
}

.sm-card__sub {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  max-width: 60%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-hint-btn {
  align-items: center;
  background: none;
  border: 0;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  display: inline-flex;
  font-size: 12px;
  gap: 3px;
  padding: 2px 4px;

  &:hover {
    color: var(--el-color-primary);
  }
}

.sm-tip {
  max-width: 300px;
  line-height: 1.6;

  p {
    margin: 0 0 6px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  code {
    font-size: 11px;
  }
}

.sm-toolbar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;

  :deep(.el-button + .el-button) {
    margin-left: 0;
  }
}

.sm-toolbar__divider {
  background: var(--el-border-color-lighter);
  height: 18px;
  margin: 0 2px;
  width: 1px;
}

.sm-search {
  margin-bottom: 8px;
}

.sm-tree {
  font-size: 13px;

  :deep(.el-tree-node__content) {
    border-radius: 5px;
    height: 32px;
  }

  :deep(.el-tree-node.is-current > .el-tree-node__content) {
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }
}

.sm-node {
  align-items: center;
  display: inline-flex;
  gap: 5px;
  min-width: 0;

  &.is-root .sm-node__label {
    font-weight: 600;
    letter-spacing: 0.5px;
  }

  &.is-top .sm-node__label {
    font-weight: 500;
  }

  &.is-button .sm-node__label {
    color: var(--el-text-color-regular);
  }
}

.sm-node__icon {
  color: var(--el-text-color-secondary);
  flex: 0 0 auto;
  font-size: 14px;
}

.is-root .sm-node__icon {
  color: var(--el-color-primary);
}

.is-top .sm-node__icon {
  color: var(--el-color-primary-light-3);
}

.is-button .sm-node__icon {
  color: var(--el-color-warning);
}

.sm-node__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sm-node__count {
  background: var(--el-fill-color);
  border-radius: 8px;
  color: var(--el-text-color-secondary);
  font-size: 10px;
  line-height: 1;
  padding: 2px 5px;
}

.sm-overview__lead {
  background: var(--el-fill-color-lighter);
  border-left: 3px solid var(--el-color-primary-light-5);
  border-radius: 0 6px 6px 0;
  color: var(--el-text-color-regular);
  font-size: 12px;
  line-height: 1.7;
  margin: 0 0 12px;
  padding: 8px 10px;

  code {
    background: var(--el-bg-color);
    border-radius: 3px;
    padding: 0 4px;
  }
}

.sm-overview__grid {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  margin-bottom: 12px;

  div {
    background: var(--el-fill-color-lighter);
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 10px;
  }

  b {
    color: var(--el-text-color-primary);
    font-size: 16px;
    font-variant-numeric: tabular-nums;
  }

  span {
    color: var(--el-text-color-secondary);
    font-size: 11px;
  }
}

.sm-tips {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.8;
  margin: 0;
  padding-left: 18px;

  code {
    background: var(--el-fill-color-light);
    border-radius: 3px;
    font-size: 11px;
    padding: 0 4px;
  }
}

.sm-detail__title {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.sm-detail__name {
  color: var(--el-text-color-primary);
  font-size: 15px;
  font-weight: 600;
}

.sm-detail__desc {
  margin-bottom: 12px;

  :deep(.el-descriptions__label) {
    width: 88px;
  }
}

.sm-detail__actions {
  display: flex;
  gap: 8px;

  :deep(.el-button + .el-button) {
    margin-left: 0;
  }
}

.sm-muted {
  color: var(--el-text-color-placeholder);
}

.sm-ctx {
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  box-shadow: var(--el-box-shadow-light);
  left: 0;
  list-style: none;
  margin: 0;
  min-width: 132px;
  padding: 4px;
  position: fixed;
  top: 0;
  z-index: 2000;
}

.sm-ctx li button {
  align-items: center;
  background: none;
  border: 0;
  border-radius: 4px;
  color: var(--el-text-color-primary);
  cursor: pointer;
  display: inline-flex;
  font-size: 13px;
  padding: 6px 10px;
  text-align: left;
  width: 100%;

  &:hover {
    background: var(--el-fill-color-light);
  }
}

.sm-icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}

.sm-form__hint {
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 1.6;
  margin-top: 4px;
}
</style>
