<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  bpmCategories,
  bpmCreateCategory,
  bpmDeleteCategory,
  bpmUpdateCategory,
  type BpmCategory
} from "@/api/bpmDesign";
defineOptions({ name: "BpmCategoriesPage" });
interface CategoryNode extends BpmCategory {
  children: CategoryNode[];
}
const rows = ref<BpmCategory[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const busy = ref(false);
const dialog = reactive({
  visible: false,
  editing: null as BpmCategory | null,
  parentId: "-1",
  typeName: "",
  description: ""
});
const tree = computed<CategoryNode[]>(() => {
  const map = new Map<string, CategoryNode>();
  for (const row of rows.value) {
    map.set(row.typeId, { ...row, children: [] });
  }
  const roots: CategoryNode[] = [];
  for (const node of map.values()) {
    const parent =
      node.parentId && node.parentId !== "-1"
        ? map.get(node.parentId)
        : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
});
const parentOptions = computed(() => {
  const out: Array<{
    typeId: string;
    label: string;
  }> = [{ typeId: "-1", label: "（顶层）" }];
  const dropped = new Set<string>();
  if (dialog.editing) dropped.add(dialog.editing.typeId);
  const walk = (nodes: CategoryNode[], depth: number) => {
    for (const node of nodes) {
      if (dropped.has(node.typeId)) {
        const drop = (list: CategoryNode[]) => {
          for (const item of list) {
            dropped.add(item.typeId);
            drop(item.children);
          }
        };
        drop([node]);
        continue;
      }
      out.push({
        typeId: node.typeId,
        label: `${"　".repeat(depth)}${node.typeName || node.typeId}`
      });
      walk(node.children, depth + 1);
    }
  };
  walk(tree.value, 0);
  return out;
});
async function load() {
  loading.value = true;
  view.value = loadingView();
  const outcome = await bpmCategories();
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    view.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data;
  view.value = toStateView(outcome, rows.value.length === 0);
}
function openCreate(parent?: BpmCategory) {
  dialog.editing = null;
  dialog.parentId = parent?.typeId ?? "-1";
  dialog.typeName = "";
  dialog.description = "";
  dialog.visible = true;
}
function openEdit(row: BpmCategory) {
  dialog.editing = row;
  dialog.parentId = row.parentId && row.parentId !== "" ? row.parentId : "-1";
  dialog.typeName = row.typeName ?? "";
  dialog.description = row.description ?? "";
  dialog.visible = true;
}
async function submit() {
  const typeName = dialog.typeName.trim();
  if (!typeName) {
    ElMessage.error("请填写分类名称");
    return;
  }
  busy.value = true;
  const input = {
    typeName,
    parentId: dialog.parentId || "-1",
    description: dialog.description.trim() || undefined
  };
  const outcome = dialog.editing
    ? await bpmUpdateCategory(dialog.editing.typeId, input)
    : await bpmCreateCategory(input);
  busy.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  dialog.visible = false;
  ElMessage.success(dialog.editing ? "分类已修改" : "分类已新建");
  await load();
}
async function remove(row: BpmCategory) {
  try {
    await ElMessageBox.confirm(
      `删除分类「${row.typeName || row.typeId}」？\n有子分类或仍有流程定义引用时会被拒绝。`,
      "删除分类",
      { type: "warning", confirmButtonText: "删除", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  const outcome = await bpmDeleteCategory(row.typeId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("分类已删除");
  await load();
}
onMounted(() => {
  void load();
});
</script>

<template>
  <div class="l3-page l3-controls bpm-categories">
    <header class="bc-head">
      <div>
        <h2>流程分类</h2>
        <p>
          分类为树形结构，流程定义可选择归属分类；
          有子分类或仍被定义引用时不能删除。
        </p>
      </div>
      <div class="bc-head__actions">
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreate()">新建分类</el-button>
      </div>
    </header>

    <L3State :view="view" min-height="320px" @retry="load">
      <el-table
        class="l3-table"
        :data="tree"
        row-key="typeId"
        size="small"
        default-expand-all
        :tree-props="{ children: 'children' }"
      >
        <el-table-column prop="typeName" label="分类名称" min-width="220" />
        <el-table-column prop="description" label="描述" min-width="260">
          <template #default="{ row }">{{ row.description || "—" }}</template>
        </el-table-column>
        <el-table-column label="流程定义数" width="110" align="right">
          <template #default="{ row }">{{ row.definitionCount ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" align="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openCreate(row)">
              新建子分类
            </el-button>
            <el-button link type="primary" @click="openEdit(row)"
              >编辑</el-button
            >
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </L3State>

    <el-dialog
      v-model="dialog.visible"
      :title="dialog.editing ? '编辑分类' : '新建分类'"
      width="480px"
      :close-on-click-modal="!busy"
    >
      <el-form label-width="86px" @submit.prevent>
        <el-form-item label="上级分类">
          <el-select v-model="dialog.parentId" filterable style="width: 100%">
            <el-option
              v-for="item in parentOptions"
              :key="item.typeId"
              :label="item.label"
              :value="item.typeId"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="分类名称" required>
          <el-input v-model="dialog.typeName" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="dialog.description"
            type="textarea"
            :rows="3"
            maxlength="1000"
            placeholder="可选"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="busy" @click="dialog.visible = false"
          >取消</el-button
        >
        <el-button type="primary" :loading="busy" @click="submit">
          {{ dialog.editing ? "保存" : "创建" }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.bpm-categories {
  padding: 16px;
}
.bc-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.bc-head h2 {
  margin: 0 0 4px;
  font-size: 18px;
}
.bc-head p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.bc-head__actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
</style>
