<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { SYSTEM_LABEL_DOMAIN } from "../status";
import {
  systemLoginLog,
  systemOperationLog,
  type LoginLogRow,
  type OperationLogRow
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import RiRefreshLine from "~icons/ri/refresh-line";
defineOptions({ name: "SystemLog" });
const tab = ref<"login" | "operation">("login");
const loginQuery = reactive({
  pageNo: 1,
  pageSize: 20,
  username: "",
  success: undefined as number | undefined,
  range: [] as string[]
});
const loginRows = ref<LoginLogRow[]>([]);
const loginTotal = ref(0);
const loginView = ref<StateView>(loadingView());
const loginLoading = ref(false);
const operQuery = reactive({
  pageNo: 1,
  pageSize: 20,
  username: "",
  module: "",
  action: "",
  range: [] as string[]
});
const operRows = ref<OperationLogRow[]>([]);
const operTotal = ref(0);
const operView = ref<StateView>(loadingView());
const operLoading = ref(false);
async function loadLogin() {
  loginLoading.value = true;
  loginView.value = loadingView();
  const outcome = await systemLoginLog({
    pageNo: loginQuery.pageNo,
    pageSize: loginQuery.pageSize,
    username: loginQuery.username.trim() || undefined,
    success: loginQuery.success,
    from: loginQuery.range?.[0] || undefined,
    to: loginQuery.range?.[1] || undefined
  });
  loginLoading.value = false;
  if (isFailure(outcome)) {
    loginRows.value = [];
    loginView.value = toStateView(outcome);
    return;
  }
  loginRows.value = outcome.data?.list ?? [];
  loginTotal.value = outcome.data?.total ?? 0;
  loginView.value = toStateView(outcome, loginRows.value.length === 0);
}
async function loadOperation() {
  operLoading.value = true;
  operView.value = loadingView();
  const outcome = await systemOperationLog({
    pageNo: operQuery.pageNo,
    pageSize: operQuery.pageSize,
    username: operQuery.username.trim() || undefined,
    module: operQuery.module.trim() || undefined,
    action: operQuery.action.trim() || undefined,
    from: operQuery.range?.[0] || undefined,
    to: operQuery.range?.[1] || undefined
  });
  operLoading.value = false;
  if (isFailure(outcome)) {
    operRows.value = [];
    operView.value = toStateView(outcome);
    return;
  }
  operRows.value = outcome.data?.list ?? [];
  operTotal.value = outcome.data?.total ?? 0;
  operView.value = toStateView(outcome, operRows.value.length === 0);
}
function searchLogin() {
  loginQuery.pageNo = 1;
  loadLogin();
}
function searchOperation() {
  operQuery.pageNo = 1;
  loadOperation();
}
function onLoginPage(page: number) {
  loginQuery.pageNo = page;
  loadLogin();
}
function onOperationPage(page: number) {
  operQuery.pageNo = page;
  loadOperation();
}
onMounted(loadLogin);
</script>

<template>
  <div class="l3-page l3-controls sys-log">
    <el-alert :closable="false" class="sys-log__caveat" type="info">
      <template #title>日志审计（登录 + 操作）</template>
      <p>
        登录成功与失败都会记录；操作日志记录系统管理页面的新增、修改、删除，
        不记录提交内容，重置口令等敏感信息不入库。
      </p>
    </el-alert>

    <el-tabs
      v-model="tab"
      @tab-change="tab === 'login' ? loadLogin() : loadOperation()"
    >
      <el-tab-pane label="登录日志" name="login">
        <div class="sys-log__bar">
          <el-input
            v-model="loginQuery.username"
            placeholder="登录名"
            clearable
            style="width: 160px"
            @keyup.enter="searchLogin"
          />
          <el-select
            v-model="loginQuery.success"
            placeholder="结果"
            clearable
            style="width: 110px"
          >
            <el-option label="成功" :value="1" />
            <el-option label="失败" :value="0" />
          </el-select>
          <el-date-picker
            v-model="loginQuery.range"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
          <el-button type="primary" @click="searchLogin">查询</el-button>
          <el-button :loading="loginLoading" @click="loadLogin">
            <IconifyIconOffline :icon="RiRefreshLine" class="sys-log__icon" />
            刷新
          </el-button>
          <span class="sys-log__count">{{ loginTotal }} 条</span>
        </div>

        <L3State
          :view="loginView"
          min-height="220px"
          show-slot-on-empty
          @retry="loadLogin"
        >
          <el-table
            class="l3-table"
            :data="loginRows"
            border
            size="small"
            row-key="id"
          >
            <el-table-column label="时间" width="160" prop="loginTime" />
            <el-table-column label="登录名" width="140" prop="username" />
            <el-table-column label="结果" width="80">
              <template #default="{ row }">
                <StatusTag
                  :domain="SYSTEM_LABEL_DOMAIN"
                  :value="row.success === 1 ? '成功' : '失败'"
                />
              </template>
            </el-table-column>
            <el-table-column label="原因" min-width="150" prop="reason">
              <template #default="{ row }">{{ row.reason || "—" }}</template>
            </el-table-column>
            <el-table-column label="IP" width="130" prop="ip" />
            <el-table-column
              label="浏览器"
              min-width="200"
              prop="userAgent"
              show-overflow-tooltip
            />
          </el-table>
        </L3State>

        <PagerBar
          :page-no="loginQuery.pageNo"
          :page-size="loginQuery.pageSize"
          :total="loginTotal"
          @current-change="onLoginPage"
        />
      </el-tab-pane>

      <el-tab-pane label="操作日志" name="operation">
        <div class="sys-log__bar">
          <el-input
            v-model="operQuery.username"
            placeholder="操作人"
            clearable
            style="width: 140px"
            @keyup.enter="searchOperation"
          />
          <el-input
            v-model="operQuery.module"
            placeholder="模块"
            clearable
            style="width: 130px"
            @keyup.enter="searchOperation"
          />
          <el-input
            v-model="operQuery.action"
            placeholder="动作"
            clearable
            style="width: 130px"
            @keyup.enter="searchOperation"
          />
          <el-date-picker
            v-model="operQuery.range"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
          />
          <el-button type="primary" @click="searchOperation">查询</el-button>
          <el-button :loading="operLoading" @click="loadOperation">
            <IconifyIconOffline :icon="RiRefreshLine" class="sys-log__icon" />
            刷新
          </el-button>
          <span class="sys-log__count">{{ operTotal }} 条</span>
        </div>

        <L3State
          :view="operView"
          min-height="220px"
          show-slot-on-empty
          @retry="loadOperation"
        >
          <el-table
            class="l3-table"
            :data="operRows"
            border
            size="small"
            row-key="id"
          >
            <el-table-column label="时间" width="160" prop="operTime" />
            <el-table-column label="操作人" width="120" prop="username" />
            <el-table-column label="模块" width="100" prop="module" />
            <el-table-column label="动作" width="120" prop="action" />
            <el-table-column
              label="对象"
              min-width="180"
              prop="target"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{ row.target || "—" }}</template>
            </el-table-column>
            <el-table-column label="结果" width="90">
              <template #default="{ row }">
                <StatusTag
                  :domain="SYSTEM_LABEL_DOMAIN"
                  :value="row.result === 'success' ? '成功' : '失败'"
                />
              </template>
            </el-table-column>
            <el-table-column label="耗时" width="80">
              <template #default="{ row }">{{
                row.costMs == null ? "—" : `${row.costMs}ms`
              }}</template>
            </el-table-column>
            <el-table-column label="IP" width="130" prop="ip" />
          </el-table>
        </L3State>

        <PagerBar
          :page-no="operQuery.pageNo"
          :page-size="operQuery.pageSize"
          :total="operTotal"
          @current-change="onOperationPage"
        />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<style scoped lang="scss">
.sys-log {
  padding: 12px 16px;
}

.sys-log__caveat {
  margin-bottom: 12px;
}

.sys-log__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.sys-log__count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: auto;
}

.sys-log__icon {
  margin-right: 4px;
}
</style>
