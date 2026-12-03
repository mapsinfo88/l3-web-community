<script setup lang="ts">
import { onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import {
  dictDelete,
  dictItems,
  dictSave,
  dictTypes,
  dictUpdate,
  type DictItem,
  type DictType
} from "@/api/dict";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { useDictStoreHook } from "@/store/modules/dict";
import RiAddLine from "~icons/ri/add-line";
import RiEditLine from "~icons/ri/edit-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiRefreshLine from "~icons/ri/refresh-line";
defineOptions({ name: "SystemDict" });
const types = ref<DictType[]>([]);
const activeType = ref<string>("");
const rows = ref<DictItem[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const dialogVisible = ref(false);
const editingCode = ref<string | null>(null);
const saving = ref(false);
const form = reactive({ paramCode: "", value: "", paramDesc: "" });
const typeName = (t: string) =>
  types.value.find(x => x.paramType === t)?.typeName || t;
async function loadTypes() {
  const outcome = await dictTypes();
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  types.value = outcome.data || [];
  if (!activeType.value && types.value.length) {
    activeType.value = types.value[0].paramType;
  }
}
async function loadItems() {
  if (!activeType.value) return;
  loading.value = true;
  listView.value = loadingView();
  const outcome = await dictItems(activeType.value);
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data || [];
  listView.value = toStateView(outcome, rows.value.length === 0);
}
watch(activeType, loadItems);
function openCreate() {
  editingCode.value = null;
  form.paramCode = "";
  form.value = "";
  form.paramDesc = "";
  dialogVisible.value = true;
}
function openEdit(row: DictItem) {
  editingCode.value = row.paramCode;
  form.paramCode = row.paramCode;
  form.value = row.value;
  form.paramDesc = row.paramDesc || "";
  dialogVisible.value = true;
}
async function submit() {
  const code = form.paramCode.trim();
  const value = form.value.trim();
  if (!code || !value) {
    ElMessage.warning("编码和值不能为空");
    return;
  }
  saving.value = true;
  const payload = {
    paramType: activeType.value,
    paramCode: code,
    value,
    paramDesc: form.paramDesc.trim() || undefined
  };
  const outcome = editingCode.value
    ? await dictUpdate({
        ...payload,
        oldCode: editingCode.value,
        newCode: code
      })
    : await dictSave(payload);
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data.result === "fail") {
    ElMessage.error(outcome.data.message || "操作失败");
    return;
  }
  ElMessage.success(editingCode.value ? "已修改" : "已新增");
  dialogVisible.value = false;
  await useDictStoreHook().reload();
  await loadItems();
}
async function remove(row: DictItem) {
  try {
    await ElMessageBox.confirm(
      `确认删除字典项「${row.value}」(${row.paramCode})？`,
      "删除确认",
      { type: "warning" }
    );
  } catch {
    return;
  }
  const outcome = await dictDelete({
    paramType: activeType.value,
    paramCode: row.paramCode
  });
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data.result === "fail") {
    ElMessage.error(outcome.data.message || "删除失败");
    return;
  }
  ElMessage.success("已删除");
  await useDictStoreHook().reload();
  await loadItems();
}
onMounted(async () => {
  await loadTypes();
  await loadItems();
});
</script>

<template>
  <div class="l3-page l3-controls system-dict">
    <el-alert :closable="false" class="system-dict__caveat" type="info">
      <template #title>数据字典维护</template>
      <p>
        管理 4 类在用字典：任务状态、事件等级、事件来源、巡检计划类型。
        其余字典保留但不在本页维护。修改后业务读取会同步生效。
      </p>
    </el-alert>

    <div class="system-dict__body">
      <div class="system-dict__types">
        <div class="system-dict__types-title">字典分类</div>
        <div
          v-for="t in types"
          :key="t.paramType"
          class="system-dict__type"
          :class="{ 'is-active': t.paramType === activeType }"
          @click="activeType = t.paramType"
        >
          <span>{{ t.typeName }}</span>
          <span class="system-dict__count">{{ t.itemCount }}</span>
        </div>
      </div>

      <div class="system-dict__main">
        <div class="system-dict__bar">
          <span class="system-dict__current">{{ typeName(activeType) }}</span>
          <el-button :loading="loading" @click="loadItems">
            <IconifyIconOffline
              :icon="RiRefreshLine"
              class="system-dict__icon"
            />
            刷新
          </el-button>
          <el-button type="primary" @click="openCreate">
            <IconifyIconOffline :icon="RiAddLine" class="system-dict__icon" />
            新增
          </el-button>
        </div>

        <L3State
          :view="listView"
          min-height="220px"
          show-slot-on-empty
          @retry="loadItems"
        >
          <el-table
            class="l3-table"
            :data="rows"
            border
            row-key="paramCode"
            size="small"
          >
            <el-table-column label="编码" width="120" prop="paramCode" />
            <el-table-column label="显示值" min-width="220" prop="value" />
            <el-table-column label="说明" min-width="260" prop="paramDesc">
              <template #default="{ row }">{{ row.paramDesc || "—" }}</template>
            </el-table-column>
            <el-table-column label="操作" width="140" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openEdit(row)">
                  <IconifyIconOffline :icon="RiEditLine" />
                </el-button>
                <el-button link type="danger" @click="remove(row)">
                  <IconifyIconOffline :icon="RiDeleteBinLine" />
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </L3State>
      </div>
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="editingCode ? '修改字典项' : '新增字典项'"
      width="440px"
    >
      <el-form label-width="80px">
        <el-form-item label="编码">
          <el-input v-model="form.paramCode" placeholder="如 6 / R_15" />
        </el-form-item>
        <el-form-item label="显示值">
          <el-input v-model="form.value" placeholder="如 已完成 / 15天计划" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="form.paramDesc" placeholder="可选" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit"
          >保存</el-button
        >
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.system-dict {
  padding: 12px 16px;
}

.system-dict__caveat {
  margin-bottom: 12px;
}

.system-dict__body {
  display: flex;
  gap: 12px;
}

.system-dict__types {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  min-width: 160px;
  padding: 8px 0;
}

.system-dict__types-title {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  padding: 4px 14px 8px;
}

.system-dict__type {
  align-items: center;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  padding: 8px 14px;

  &:hover {
    background: var(--el-fill-color-light);
  }

  &.is-active {
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
  }
}

.system-dict__count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.system-dict__main {
  flex: 1;
  min-width: 0;
}

.system-dict__bar {
  align-items: center;
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.system-dict__current {
  font-weight: 600;
  margin-right: auto;
}

.system-dict__icon {
  margin-right: 4px;
}
</style>
