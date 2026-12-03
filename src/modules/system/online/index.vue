<script setup lang="ts">
import { onMounted, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import {
  systemOnlineKick,
  systemOnlineList,
  type OnlineSessionRow
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiLogoutBoxLine from "~icons/ri/logout-box-line";
defineOptions({ name: "SystemOnline" });
const rows = ref<OnlineSessionRow[]>([]);
const total = ref(0);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const keyword = ref("");
const kicking = ref<string | null>(null);
async function load() {
  loading.value = true;
  view.value = loadingView();
  const outcome = await systemOnlineList(keyword.value.trim() || undefined);
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    view.value = toStateView(outcome);
    return;
  }
  rows.value = outcome.data?.list ?? [];
  total.value = outcome.data?.total ?? 0;
  view.value = toStateView(outcome, rows.value.length === 0);
}
async function kick(row: OnlineSessionRow) {
  try {
    await ElMessageBox.confirm(
      `确定将「${row.username || row.userId}」强制下线吗？该账号已签发的令牌会立即失效，` +
        `如果踢的是自己，当前页面会掉线需要重新登录。`,
      "强制下线",
      {
        type: "warning",
        confirmButtonText: "强制下线",
        cancelButtonText: "取消"
      }
    );
  } catch {
    return;
  }
  kicking.value = row.id;
  const outcome = await systemOnlineKick(row.id);
  kicking.value = null;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data?.result === "fail") {
    ElMessage.error(String(outcome.data.message ?? "强制下线失败"));
    return;
  }
  ElMessage.success("已强制下线");
  load();
}
onMounted(load);
</script>

<template>
  <div class="l3-page l3-controls sys-online">
    <el-alert :closable="false" class="sys-online__caveat" type="info">
      <template #title>在线用户（会话级）</template>
      <p>
        每个登录会话一条记录，同一账号多处登录会并列显示。强制下线后会话立即失效，需重新登录。
      </p>
    </el-alert>

    <div class="sys-online__bar">
      <el-input
        v-model="keyword"
        placeholder="登录名"
        clearable
        style="width: 200px"
        @keyup.enter="load"
      />
      <el-button type="primary" @click="load">查询</el-button>
      <el-button :loading="loading" @click="load">
        <IconifyIconOffline :icon="RiRefreshLine" class="sys-online__icon" />
        刷新
      </el-button>
      <span class="sys-online__count">{{ total }} 个在线会话</span>
    </div>

    <L3State :view="view" min-height="220px" show-slot-on-empty @retry="load">
      <el-table class="l3-table" :data="rows" border size="small" row-key="id">
        <el-table-column label="登录名" width="160" prop="username" />
        <el-table-column label="登录时间" width="160" prop="loginTime" />
        <el-table-column label="最近活跃" width="160" prop="lastSeen">
          <template #default="{ row }">{{ row.lastSeen || "—" }}</template>
        </el-table-column>
        <el-table-column label="IP" width="140" prop="ip" />
        <el-table-column
          label="浏览器"
          min-width="220"
          prop="userAgent"
          show-overflow-tooltip
        />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button
              link
              type="danger"
              :loading="kicking === row.id"
              @click="kick(row)"
            >
              <IconifyIconOffline
                :icon="RiLogoutBoxLine"
                class="sys-online__icon"
              />
              强制下线
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </L3State>
  </div>
</template>

<style scoped lang="scss">
.sys-online {
  padding: 12px 16px;
}

.sys-online__caveat {
  margin-bottom: 12px;
}

.sys-online__bar {
  align-items: center;
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.sys-online__count {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin-left: auto;
}

.sys-online__icon {
  margin-right: 4px;
}
</style>
