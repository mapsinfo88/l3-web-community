<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemDeptTree,
  systemPostDisable,
  systemPostList,
  systemPostSave,
  type DeptNode,
  type PostNode
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  EMPTY_POST_FORM,
  buildDeptTree,
  buildPostPayload,
  flattenDepts,
  formFromPost,
  validatePostForm,
  type DeptTreeNode,
  type PostFormValues
} from "./config";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiAddLine from "~icons/ri/add-line";
import RiEditLine from "~icons/ri/edit-line";
import RiForbidLine from "~icons/ri/forbid-line";
import RiSaveLine from "~icons/ri/save-line";
defineOptions({ name: "SystemPost" });
const deptTree = ref<DeptTreeNode[]>([]);
const deptFlat = ref<DeptTreeNode[]>([]);
const deptError = ref("");
const selectedDeptId = ref("");
const posts = ref<PostNode[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const dialogVisible = ref(false);
const saving = ref(false);
const form = reactive<PostFormValues>({ ...EMPTY_POST_FORM });
const editing = computed(() => form.postId !== "");
const parentOptions = ref<PostNode[]>([]);
const parentLoading = ref(false);
let seq = 0;
let ctl: AbortController | null = null;
let parentSeq = 0;
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
const deptNameById = computed(
  () =>
    new Map(
      deptFlat.value
        .filter(node => node.id && node.name)
        .map(node => [node.id as string, node.name as string])
    )
);
const postNameById = computed(() => {
  const map = new Map<string, string>();
  for (const post of [...posts.value, ...parentOptions.value]) {
    if (post.postId && post.postName) map.set(post.postId, post.postName);
  }
  return map;
});
const deptLabel = (deptId?: string | null) =>
  deptId ? (deptNameById.value.get(deptId) ?? deptId) : "—";
const parentLabel = (postId?: string | null) =>
  postId ? (postNameById.value.get(postId) ?? postId) : "—";
const selectedDeptName = computed(() =>
  selectedDeptId.value
    ? (deptNameById.value.get(selectedDeptId.value) ?? selectedDeptId.value)
    : "全部部门"
);
async function loadDepts() {
  const outcome = await systemDeptTree();
  if (isFailure(outcome)) {
    deptError.value = outcome.message;
    deptTree.value = [];
    deptFlat.value = [];
    return;
  }
  deptError.value = "";
  deptTree.value = buildDeptTree(outcome.data as DeptNode[]);
  deptFlat.value = flattenDepts(deptTree.value);
}
async function loadPosts() {
  ctl?.abort();
  ctl = new AbortController();
  const current = ++seq;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await systemPostList(
    selectedDeptId.value || undefined,
    ctl.signal
  );
  if (current !== seq) return;
  loading.value = false;
  if (isFailure(outcome)) {
    posts.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  posts.value = outcome.data;
  listView.value = toStateView(outcome, posts.value.length === 0);
}
function selectDept(node: DeptTreeNode) {
  selectedDeptId.value = node.id ?? "";
  void loadPosts();
}
function clearDept() {
  if (!selectedDeptId.value) return;
  selectedDeptId.value = "";
  void loadPosts();
}
async function loadParentOptions(deptId: string) {
  const current = ++parentSeq;
  if (!deptId) {
    parentOptions.value = [];
    return;
  }
  parentLoading.value = true;
  const outcome = await systemPostList(deptId);
  if (current !== parentSeq) return;
  parentLoading.value = false;
  if (isFailure(outcome)) {
    parentOptions.value = [];
    return;
  }
  parentOptions.value = outcome.data;
}
function onDeptChange(deptId: string) {
  form.parentPostId = "";
  void loadParentOptions(deptId);
}
function openCreate() {
  Object.assign(form, EMPTY_POST_FORM);
  form.deptId = selectedDeptId.value || deptFlat.value[0]?.id || "";
  dialogVisible.value = true;
  void loadParentOptions(form.deptId);
}
function openEdit(row: PostNode) {
  Object.assign(form, formFromPost(row));
  dialogVisible.value = true;
  void loadParentOptions(form.deptId);
}
async function save() {
  const invalid = validatePostForm(form);
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  saving.value = true;
  const outcome = await systemPostSave(buildPostPayload(form));
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  dialogVisible.value = false;
  ElMessage.success(editing.value ? "已保存" : "已新增");
  await loadPosts();
}
async function disablePost(row: PostNode) {
  if (!row.postId) {
    ElMessage.warning("该行没有 postId，无法停用");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定停用岗位「${row.postName || row.postId}」吗？` +
        "岗位下还有人员时后端会拒绝；停用只标本节点，不做物理删除，也不级联下级岗位。",
      "停用岗位",
      {
        type: "warning",
        confirmButtonText: "停用",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await systemPostDisable(row.postId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已停用");
  await loadPosts();
}
onMounted(() => {
  void loadDepts();
  void loadPosts();
});
</script>

<template>
  <div class="l3-page l3-controls system-post">
    <div class="system-post__body">
      <aside class="system-post__depts">
        <header class="system-post__panel-head">
          <strong>部门</strong>
          <el-button link size="small" @click="clearDept">全部</el-button>
        </header>
        <p v-if="deptError" class="system-post__hint">
          部门树取不到（{{ deptError }}），只能查看全部岗位
        </p>
        <el-tree
          :data="deptTree"
          node-key="id"
          highlight-current
          :expand-on-click-node="false"
          :props="{ label: 'name', children: 'children' }"
          @node-click="selectDept"
        >
          <template #default="{ data }">
            <span class="system-post__dept-node">
              <span>{{ show(data.name) }}</span>
              <StatusTag
                v-if="data.disabled"
                :domain="SYSTEM_LABEL_DOMAIN"
                value="停用"
              />
            </span>
          </template>
        </el-tree>
      </aside>

      <section class="system-post__list">
        <header class="system-post__panel-head">
          <strong>岗位：{{ selectedDeptName }}</strong>
          <span class="system-post__hint">共 {{ posts.length }} 个</span>
        </header>
        <div class="system-post__bar">
          <el-button :loading="loading" size="small" @click="loadPosts">
            <IconifyIconOffline
              :icon="RiRefreshLine"
              class="system-post__icon"
            />
            刷新
          </el-button>
          <el-button size="small" type="primary" @click="openCreate">
            <IconifyIconOffline :icon="RiAddLine" class="system-post__icon" />
            新增岗位
          </el-button>
        </div>
        <L3State
          :view="listView"
          min-height="260px"
          show-slot-on-empty
          @retry="loadPosts"
        >
          <el-table
            class="l3-table"
            :data="posts"
            border
            row-key="postId"
            size="small"
          >
            <el-table-column label="岗位名称" min-width="150" prop="postName">
              <template #default="{ row }">{{ show(row.postName) }}</template>
            </el-table-column>
            <el-table-column label="所属部门" min-width="150">
              <template #default="{ row }">{{
                deptLabel(row.deptId)
              }}</template>
            </el-table-column>
            <el-table-column label="上级岗位" min-width="140">
              <template #default="{ row }">{{
                parentLabel(row.parentPostId)
              }}</template>
            </el-table-column>
            <el-table-column label="序号" width="70" prop="orderNo">
              <template #default="{ row }">{{ row.orderNo ?? "—" }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template #default="{ row }">
                <StatusTag
                  :domain="SYSTEM_LABEL_DOMAIN"
                  :value="row.disabled ? '已停用' : '启用'"
                />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="200">
              <template #default="{ row }">
                <el-button
                  link
                  size="small"
                  type="primary"
                  @click="openEdit(row)"
                >
                  <IconifyIconOffline
                    :icon="RiEditLine"
                    class="system-post__icon"
                  />
                  编辑
                </el-button>
                <el-button
                  :disabled="row.disabled === true"
                  link
                  size="small"
                  type="danger"
                  @click="disablePost(row)"
                >
                  <IconifyIconOffline
                    :icon="RiForbidLine"
                    class="system-post__icon"
                  />
                  停用
                </el-button>
              </template>
            </el-table-column>
          </el-table>
          <p class="system-post__hint">
            未选部门时显示全部岗位；上级岗位从表单所选部门中选择。
          </p>
        </L3State>
      </section>
    </div>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      :title="editing ? '编辑岗位' : '新增岗位'"
      width="min(540px, 94vw)"
    >
      <el-form label-position="right" label-width="90px">
        <el-form-item label="岗位名称" required>
          <el-input v-model="form.postName" placeholder="岗位名称" />
        </el-form-item>
        <el-form-item label="所属部门" required>
          <el-select
            v-model="form.deptId"
            filterable
            placeholder="必须选择部门"
            style="width: 100%"
            @change="onDeptChange"
          >
            <el-option
              v-for="dept in deptFlat"
              :key="dept.id"
              :label="dept.name ?? dept.id"
              :value="dept.id ?? ''"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="上级岗位">
          <el-select
            v-model="form.parentPostId"
            :loading="parentLoading"
            clearable
            filterable
            placeholder="可留空"
            style="width: 100%"
          >
            <el-option
              v-for="post in parentOptions.filter(
                p => p.postId !== form.postId
              )"
              :key="post.postId"
              :label="post.postName ?? post.postId"
              :value="post.postId ?? ''"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="序号">
          <el-input
            v-model="form.orderNo"
            placeholder="整数，可留空（后端按同级最大值+1）"
          />
        </el-form-item>
        <el-form-item label="状态">
          <span class="system-post__hint">
            新建默认启用；停用走列表行内「停用」，岗位下有人会被后端拒绝。
          </span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save">
          <IconifyIconOffline :icon="RiSaveLine" class="system-post__icon" />
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.system-post {
  padding: 12px 16px;
}

.system-post__legacy,
.system-post__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-post__body {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.system-post__depts {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  flex: 0 0 26%;
  min-width: 220px;
  padding: 10px 12px;
}

.system-post__list {
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  flex: 1 1 520px;
  min-width: 380px;
  padding: 10px 12px;
}

.system-post__panel-head {
  align-items: center;
  display: flex;
  gap: 10px;
  justify-content: space-between;
  margin-bottom: 8px;
}

.system-post__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.system-post__dept-node {
  align-items: center;
  display: inline-flex;
  gap: 6px;
}

.system-post__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
