<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import {
  alarmSettingDelete,
  alarmSettingGet,
  alarmSettingList,
  alarmSettingSave,
  type AlarmSettingRecord
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  EMPTY_ALARM_FORM,
  buildAlarmSaveForm,
  formFromRecord,
  idsParam,
  validateAlarmForm,
  type AlarmFormValues
} from "./form";
import RiAddLine from "~icons/ri/add-line";
import RiEditLine from "~icons/ri/edit-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiSaveLine from "~icons/ri/save-line";
defineOptions({ name: "SystemAlarmSetting" });
const rows = ref<AlarmSettingRecord[]>([]);
const listView = ref<StateView>(loadingView());
const loading = ref(false);
const selection = ref<AlarmSettingRecord[]>([]);
const dialogVisible = ref(false);
const editingId = ref<number | null>(null);
const opening = ref(false);
const saving = ref(false);
const form = reactive<AlarmFormValues>({ ...EMPTY_ALARM_FORM });
const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
async function loadList() {
  loading.value = true;
  listView.value = loadingView();
  const outcome = await alarmSettingList();
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  rows.value = Array.isArray(outcome.data) ? outcome.data : [];
  listView.value = toStateView(outcome, rows.value.length === 0);
}
function openCreate() {
  editingId.value = null;
  Object.assign(form, EMPTY_ALARM_FORM);
  dialogVisible.value = true;
}
async function openEdit() {
  if (selection.value.length !== 1) {
    ElMessage.warning("请先勾选一条记录");
    return;
  }
  const id = selection.value[0].settingId;
  if (typeof id !== "number") {
    ElMessage.warning("该行没有主键，无法编辑");
    return;
  }
  opening.value = true;
  const outcome = await alarmSettingGet(id);
  opening.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (!outcome.data) {
    ElMessage.warning("该记录已不存在，已刷新列表");
    await loadList();
    return;
  }
  editingId.value = id;
  Object.assign(form, formFromRecord(outcome.data));
  dialogVisible.value = true;
}
async function save() {
  const invalid = validateAlarmForm(form);
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  saving.value = true;
  const outcome = await alarmSettingSave(
    buildAlarmSaveForm(form, editingId.value)
  );
  saving.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  dialogVisible.value = false;
  ElMessage.success("操作成功");
  await loadList();
}
async function removeSelected() {
  const ids = selection.value
    .map(row => row.settingId)
    .filter((id): id is number => typeof id === "number");
  if (ids.length === 0) {
    ElMessage.warning("请至少勾选一项");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定要删除吗？已选 ${ids.length} 条，删除后不可恢复。`,
      "删除",
      {
        type: "warning",
        confirmButtonText: "删除",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  const outcome = await alarmSettingDelete(idsParam(ids));
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("删除成功");
  await loadList();
}
onMounted(loadList);
</script>

<template>
  <div class="l3-page l3-controls alarm-setting">
    <el-alert :closable="false" class="alarm-setting__caveat" type="info">
      <template #title>报警设置｜系统管理</template>
      <p>按编号顺序显示，不提供筛选与分页。</p>
    </el-alert>

    <section class="alarm-setting__block">
      <div class="alarm-setting__bar">
        <el-button type="primary" @click="openCreate">
          <IconifyIconOffline :icon="RiAddLine" class="alarm-setting__icon" />
          添加
        </el-button>
        <el-button
          :disabled="selection.length !== 1"
          :loading="opening"
          @click="openEdit"
        >
          <IconifyIconOffline :icon="RiEditLine" class="alarm-setting__icon" />
          编辑
        </el-button>
        <el-button
          :disabled="selection.length === 0"
          type="danger"
          @click="removeSelected"
        >
          <IconifyIconOffline
            :icon="RiDeleteBinLine"
            class="alarm-setting__icon"
          />
          删除
        </el-button>
        <el-button :disabled="loading" @click="loadList">
          <IconifyIconOffline
            :icon="RiRefreshLine"
            class="alarm-setting__icon"
          />
          刷新
        </el-button>
        <span class="alarm-setting__hint">
          已勾选 {{ selection.length }} 条；编辑只能选一条（老 edit() 同）
        </span>
      </div>

      <L3State
        :view="listView"
        min-height="200px"
        show-slot-on-empty
        @retry="loadList"
      >
        <el-table
          class="l3-table"
          :data="rows"
          border
          row-key="settingId"
          size="small"
          @selection-change="selection = $event"
        >
          <el-table-column type="selection" width="44" />
          <el-table-column label="报警对象编码" prop="alarmCode">
            <template #default="{ row }">{{ show(row.alarmCode) }}</template>
          </el-table-column>
          <el-table-column label="报警对象名称" prop="alarmName">
            <template #default="{ row }">{{ show(row.alarmName) }}</template>
          </el-table-column>
          <el-table-column label="报警项" prop="alarmItem">
            <template #default="{ row }">{{ show(row.alarmItem) }}</template>
          </el-table-column>
          <el-table-column label="报警上限制" prop="upperLimit">
            <template #default="{ row }">{{ show(row.upperLimit) }}</template>
          </el-table-column>
          <el-table-column label="报警下限制" prop="lowerLimit">
            <template #default="{ row }">{{ show(row.lowerLimit) }}</template>
          </el-table-column>
        </el-table>
      </L3State>
    </section>

    <el-dialog
      v-model="dialogVisible"
      :close-on-click-modal="false"
      :title="editingId === null ? '添加设置' : '修改设置'"
      width="min(560px, 94vw)"
    >
      <el-form label-width="120px" label-position="right">
        <el-form-item label="报警对象编码" required>
          <el-input
            v-model="form.alarmCode"
            :disabled="editingId !== null"
            placeholder="如 ALM001"
          />
        </el-form-item>
        <el-form-item label="报警对象名称" required>
          <el-input
            v-model="form.alarmName"
            :disabled="editingId !== null"
            placeholder="如 压力上限"
          />
        </el-form-item>
        <el-form-item label="报警项" required>
          <el-input
            v-model="form.alarmItem"
            :disabled="editingId !== null"
            placeholder="如 press / flow"
          />
        </el-form-item>
        <el-form-item label="报警上限制" required>
          <el-input
            v-model="form.upperLimit"
            placeholder="数字，须不小于下限"
          />
        </el-form-item>
        <el-form-item label="报警下限制" required>
          <el-input v-model="form.lowerLimit" placeholder="数字" />
        </el-form-item>
      </el-form>
      <p class="alarm-setting__hint">
        {{
          editingId === null
            ? "五项都必填；上限不能低于下限。"
            : "编码、名称、报警项在编辑时只读。"
        }}
      </p>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="saving" type="primary" @click="save">
          <IconifyIconOffline :icon="RiSaveLine" class="alarm-setting__icon" />
          确定生成
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.alarm-setting {
  padding: 12px 16px;
}

.alarm-setting__caveat {
  margin-bottom: 12px;
}

.alarm-setting__legacy,
.alarm-setting__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.alarm-setting__legacy {
  margin: 4px 0 0;
}

.alarm-setting__block {
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 12px;
}

.alarm-setting__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.alarm-setting__hint {
  margin: 4px 0;
}

.alarm-setting__icon {
  font-size: 14px;
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
