<script setup lang="ts">
import { onMounted, computed, ref } from "vue";
import { ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import { configList, configSave, type ConfigItem } from "@/api/config";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiSaveLine from "~icons/ri/save-line";
defineOptions({ name: "SystemConfig" });
const rows = ref<ConfigItem[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const editingKey = ref<string | null>(null);
const draftValue = ref("");
const keyword = ref("");
const moduleNames: Record<string, string> = {
  auth: "认证安全",
  gateway: "网关",
  file: "文件上传",
  bpm: "流程引擎",
  gis: "管网管理",
  dispatch: "调度工单",
  monitor: "在线监测",
  routing: "巡检"
};
const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return rows.value;
  return rows.value.filter(
    r =>
      r.configKey.toLowerCase().includes(kw) ||
      (r.configDesc || "").toLowerCase().includes(kw)
  );
});
async function load() {
  loading.value = true;
  view.value = loadingView();
  const outcome = await configList();
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    view.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data || [];
  view.value = toStateView(outcome, rows.value.length === 0);
}
function startEdit(row: ConfigItem) {
  editingKey.value = row.configKey;
  draftValue.value = row.configValue;
}
async function save(row: ConfigItem) {
  const value = draftValue.value.trim();
  if (!value) {
    ElMessage.warning("参数值不能为空");
    return;
  }
  if (row.valueType === "int" && !/^-?\d+(\.\d+)?$/.test(value)) {
    ElMessage.warning("该参数为数值类型，请输入数字");
    return;
  }
  if (value === row.configValue) {
    editingKey.value = null;
    return;
  }
  const outcome = await configSave({
    configKey: row.configKey,
    configValue: value
  });
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data.result === "fail") {
    ElMessage.error(outcome.data.message || "保存失败");
    return;
  }
  ElMessage.success(row.hot ? "已保存，运行时生效" : "已保存，重启服务后生效");
  editingKey.value = null;
  await load();
}
onMounted(load);
</script>

<template>
  <div class="l3-page l3-controls sys-config">
    <el-alert :closable="false" class="sys-config__caveat" type="info">
      <template #title>系统参数</template>
      <p>
        标「运行时」的参数保存后立即生效；标「需重启」的（如登录有效期、上传大小上限）
        保存后需重启对应服务。密钥、部署地址等技术常量不在此管理。
      </p>
    </el-alert>

    <div class="sys-config__bar">
      <el-input
        v-model="keyword"
        placeholder="搜索参数键或说明"
        clearable
        style="width: 260px"
      />
      <el-button :loading="loading" @click="load">
        <IconifyIconOffline :icon="RiRefreshLine" class="sys-config__icon" />
        刷新
      </el-button>
      <span class="sys-config__count">{{ filtered.length }} 项参数</span>
    </div>

    <L3State :view="view" min-height="220px" show-slot-on-empty @retry="load">
      <el-table
        class="l3-table"
        :data="filtered"
        border
        size="small"
        row-key="configKey"
      >
        <el-table-column label="模块" width="110">
          <template #default="{ row }">{{
            moduleNames[row.module] || row.module || "—"
          }}</template>
        </el-table-column>
        <el-table-column label="参数键" min-width="240" prop="configKey" />
        <el-table-column label="当前值" width="180">
          <template #default="{ row }">
            <template v-if="editingKey === row.configKey">
              <el-input
                v-model="draftValue"
                size="small"
                @keyup.enter="save(row)"
              />
            </template>
            <template v-else>
              <code>{{ row.configValue }}</code>
            </template>
          </template>
        </el-table-column>
        <el-table-column label="说明" min-width="280" prop="configDesc">
          <template #default="{ row }">{{ row.configDesc || "—" }}</template>
        </el-table-column>
        <el-table-column label="生效" width="100">
          <template #default="{ row }">
            <StatusTag
              :domain="SYSTEM_LABEL_DOMAIN"
              :value="row.hot ? '运行时' : '需重启'"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="editingKey === row.configKey"
              link
              type="primary"
              @click="save(row)"
            >
              <IconifyIconOffline :icon="RiSaveLine" />
            </el-button>
            <el-button v-else link type="primary" @click="startEdit(row)"
              >编辑</el-button
            >
          </template>
        </el-table-column>
      </el-table>
    </L3State>
  </div>
</template>

<style scoped lang="scss">
.sys-config {
  padding: 12px 16px;
}

.sys-config__caveat {
  margin-bottom: 12px;
}

.sys-config__bar {
  align-items: center;
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.sys-config__count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: auto;
}

.sys-config__icon {
  margin-right: 4px;
}
</style>
