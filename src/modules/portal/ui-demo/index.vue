<script setup lang="ts">
import { computed, ref } from "vue";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import RowDescriptions from "@/shared/workbench/RowDescriptions.vue";
import DetailDrawer from "@/shared/workbench/DetailDrawer.vue";
import L3State from "@/components/L3State";
import { registerStatusDomain } from "@/shared/workbench/status-registry";
import type { StateView } from "@/api/adapters/uiState";
import RiSearchLine from "~icons/ri/search-line";
import RiAddLine from "~icons/ri/add-line";
import RiEditLine from "~icons/ri/edit-line";
import RiDeleteBinLine from "~icons/ri/delete-bin-line";
import RiRefreshLine from "~icons/ri/refresh-line";
import RiCheckLine from "~icons/ri/check-line";
import RiCloseLine from "~icons/ri/close-line";
import RiEyeLine from "~icons/ri/eye-line";
import RiDownloadLine from "~icons/ri/download-line";
import RiMoreLine from "~icons/ri/more-line";
defineOptions({ name: "UiDemo" });
registerStatusDomain("ui-demo", {
  "0": { label: "未分配", tone: "info" },
  "1": { label: "未执行", tone: "primary" },
  "2": { label: "已接单", tone: "warning" },
  "3": { label: "已执行", tone: "success" },
  "4": { label: "已完成", tone: "success" },
  "-1": { label: "已拒单", tone: "danger" }
});
const keyword = ref("");
const statusFilter = ref("");
const dateRange = ref<string[]>([]);
const pageNo = ref(1);
const pageSize = ref(20);
const stateMode = ref<"ready" | "loading" | "empty">("ready");
const formUnit = ref("");
const formDate = ref("");
const formCount = ref(1);
const formSwitch = ref(true);
const formChecks = ref<string[]>(["A"]);
const formRadio = ref("high");
const dialogVisible = ref(false);
const drawerVisible = ref(false);
const view = computed<StateView>(() =>
  stateMode.value === "ready"
    ? { state: "ready", message: "", retryable: false }
    : stateMode.value === "loading"
      ? { state: "loading", message: "", retryable: false }
      : { state: "empty", message: "暂无数据", retryable: true }
);
const rows = [
  {
    code: "202611230001",
    name: "示例任务 A",
    amount: 12800,
    status: "1",
    updatedAt: "2026-11-23 10:00"
  },
  {
    code: "202611230002",
    name: "示例任务 B",
    amount: 9600,
    status: "3",
    updatedAt: "2026-11-23 09:30"
  },
  {
    code: "202611230003",
    name: "示例任务 C",
    amount: 0,
    status: "-1",
    updatedAt: "2026-11-22 17:20"
  }
];
const detail = {
  code: "202611230001",
  name: "示例任务 A",
  amount: 12800,
  status: "1",
  updatedAt: "2026-11-23 10:00"
};
const DETAIL_LABELS: Record<string, string> = {
  code: "单号",
  name: "名称",
  amount: "金额",
  status: "状态",
  updatedAt: "更新时间"
};
const STATUS_CODES = ["0", "1", "2", "3", "4", "-1"];
const STATUS_OPTIONS = [
  { value: "", label: "全部" },
  { value: "0", label: "未分配" },
  { value: "1", label: "未执行" },
  { value: "2", label: "已接单" },
  { value: "3", label: "已执行" },
  { value: "4", label: "已完成" },
  { value: "-1", label: "已拒单" }
];
const ICONS = [
  { icon: RiSearchLine, label: "查询" },
  { icon: RiAddLine, label: "新增" },
  { icon: RiEditLine, label: "编辑" },
  { icon: RiDeleteBinLine, label: "删除" },
  { icon: RiRefreshLine, label: "刷新" },
  { icon: RiCheckLine, label: "通过" },
  { icon: RiCloseLine, label: "关闭" },
  { icon: RiEyeLine, label: "查看" },
  { icon: RiDownloadLine, label: "导出" },
  { icon: RiMoreLine, label: "更多" }
];
const TOKENS = [
  { label: "text", token: "--l3-color-text" },
  { label: "secondary", token: "--l3-color-text-secondary" },
  { label: "primary", token: "--l3-color-primary" },
  { label: "success", token: "--l3-color-success" },
  { label: "warning", token: "--l3-color-warning" },
  { label: "danger", token: "--l3-color-danger" },
  { label: "bg", token: "--l3-color-bg" },
  { label: "bg-subtle", token: "--l3-color-bg-subtle" }
];
const SPACES = [
  { token: "--l3-space-1", label: "4" },
  { token: "--l3-space-2", label: "8" },
  { token: "--l3-space-3", label: "12" },
  { token: "--l3-space-4", label: "16" },
  { token: "--l3-space-6", label: "24" },
  { token: "--l3-space-8", label: "32" }
];
const RADII = [
  { token: "--l3-radius-sm", label: "sm 4px" },
  { token: "--l3-radius-md", label: "md 6px" },
  { token: "--l3-radius-pill", label: "pill 999px" }
];
const resetFilters = () => {
  keyword.value = "";
  statusFilter.value = "";
  dateRange.value = [];
};
</script>

<template>
  <div class="l3-page l3-controls">
    <WorkbenchHead
      title="统一 UI 示例"
      counts="方案基准页 · 令牌 / 按钮 / 表格 / 表单 / 弹层 / 图标 / 状态 / 分页"
    >
      <template #ops>
        <el-button type="primary" @click="dialogVisible = true">新增</el-button>
        <el-button @click="drawerVisible = true">查看详情</el-button>
      </template>
    </WorkbenchHead>

    <p class="wb-note">本页演示系统通用控件的样式基准，扩展页面时可参考。</p>

    <FilterBar>
      <label class="wb-filters__field">
        <span>关键词</span>
        <el-input
          v-model="keyword"
          clearable
          placeholder="输入关键字"
          class="ui-demo__w-keyword"
        >
          <template #prefix
            ><IconifyIconOffline :icon="RiSearchLine"
          /></template>
        </el-input>
      </label>
      <label class="wb-filters__field">
        <span>状态</span>
        <el-select
          v-model="statusFilter"
          class="ui-demo__w-status"
          placeholder="全部"
        >
          <el-option
            v-for="item in STATUS_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </label>
      <label class="wb-filters__field">
        <span>日期范围</span>
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          value-format="YYYY-MM-DD"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          class="ui-demo__w-date"
        />
      </label>
      <template #ops>
        <el-button type="primary">
          <IconifyIconOffline :icon="RiSearchLine" class="ui-demo__icon" />查询
        </el-button>
        <el-button @click="resetFilters">重置</el-button>
      </template>
    </FilterBar>
    <div class="wb-pills">
      <span class="wb-pill is-active"
        >全部 <span class="wb-pill__count">60</span></span
      >
      <span class="wb-pill">未执行 <span class="wb-pill__count">12</span></span>
      <span class="wb-pill">已接单 <span class="wb-pill__count">8</span></span>
    </div>

    <div class="wb-badges ui-demo__demo-label">
      <span class="wb-muted">状态徽标</span>
      <StatusTag
        v-for="code in STATUS_CODES"
        :key="code"
        domain="ui-demo"
        :value="code"
      />
    </div>

    <section class="l3-card ui-demo__section">
      <h3 class="l3-card__title">按钮 · 语义 / 尺寸 / 状态</h3>
      <div class="l3-actions">
        <span class="wb-muted">语义</span>
        <el-button type="primary">主操作</el-button>
        <el-button>次级</el-button>
        <el-button plain>空态重试</el-button>
        <el-button type="danger">删除</el-button>
        <el-button type="primary" link>行内编辑</el-button>
      </div>
      <div class="l3-actions">
        <span class="wb-muted">尺寸</span>
        <el-button size="large">大号 40px</el-button>
        <el-button>默认 32px</el-button>
        <el-button size="small">小号 24px</el-button>
      </div>
      <div class="l3-actions">
        <span class="wb-muted">状态</span>
        <el-button disabled>禁用</el-button>
        <el-button loading>加载中</el-button>
        <el-button class="l3-icon-btn" title="刷新">
          <IconifyIconOffline :icon="RiRefreshLine" />
        </el-button>
        <el-button type="danger" link>危险行内操作</el-button>
      </div>
    </section>

    <div class="wb-actions ui-demo__demo-label">
      <span class="wb-muted">动作图标</span>
      <el-button v-for="item in ICONS" :key="item.label" size="small" plain>
        <IconifyIconOffline :icon="item.icon" class="ui-demo__icon" />{{
          item.label
        }}
      </el-button>
    </div>

    <section class="l3-card ui-demo__section">
      <h3 class="l3-card__title">表格 · 选择 / 对齐 / 固定操作列</h3>
      <div class="wb-actions ui-demo__modes">
        <span class="wb-muted">空态切换</span>
        <el-button
          size="small"
          :type="stateMode === 'ready' ? 'primary' : undefined"
          @click="stateMode = 'ready'"
          >正常</el-button
        >
        <el-button
          size="small"
          :type="stateMode === 'loading' ? 'primary' : undefined"
          @click="stateMode = 'loading'"
          >加载</el-button
        >
        <el-button
          size="small"
          :type="stateMode === 'empty' ? 'primary' : undefined"
          @click="stateMode = 'empty'"
          >空态</el-button
        >
      </div>
      <L3State :view="view" min-height="180px" show-slot-on-empty>
        <el-table :data="rows" class="wb-table l3-table" size="small" border>
          <el-table-column type="selection" width="44" />
          <el-table-column type="index" label="序号" width="60" />
          <el-table-column prop="code" label="单号" min-width="160" />
          <el-table-column prop="name" label="名称" min-width="180" />
          <el-table-column
            prop="amount"
            label="金额"
            min-width="120"
            align="right"
            cell-class-name="l3-table__num"
          >
            <template #default="{ row }">
              ¥{{ Number(row.amount).toLocaleString() }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="120" align="center">
            <template #default="{ row }">
              <StatusTag domain="ui-demo" :value="row.status" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160" fixed="right" align="right">
            <template #default>
              <span class="l3-table__ops">
                <el-button type="primary" link size="small">编辑</el-button>
                <el-button type="danger" link size="small">删除</el-button>
              </span>
            </template>
          </el-table-column>
        </el-table>
      </L3State>
    </section>
    <PagerBar
      :total="60"
      :page-no="pageNo"
      :page-size="pageSize"
      @current-change="pageNo = $event"
      @size-change="pageSize = $event"
    />

    <section class="l3-card ui-demo__section">
      <h3 class="l3-card__title">表单控件 · 同高 / 同圆角 / 校验</h3>
      <el-form label-position="top" class="l3-form-grid">
        <el-form-item label="单号">
          <el-input v-model="keyword" clearable placeholder="输入单号">
            <template #prefix
              ><IconifyIconOffline :icon="RiSearchLine"
            /></template>
          </el-input>
        </el-form-item>
        <el-form-item label="所属单位" error="请选择所属单位">
          <el-select
            v-model="formUnit"
            placeholder="请选择"
            class="ui-demo__w-full"
          >
            <el-option label="一分队" value="1" />
            <el-option label="二分队" value="2" />
          </el-select>
        </el-form-item>
        <el-form-item label="生效日期">
          <el-date-picker
            v-model="formDate"
            type="date"
            placeholder="选择日期"
            value-format="YYYY-MM-DD"
            class="ui-demo__w-full"
          />
        </el-form-item>
        <el-form-item label="数量">
          <el-input-number
            v-model="formCount"
            :min="1"
            class="ui-demo__w-full"
          />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="formSwitch" />
        </el-form-item>
        <el-form-item label="复核项">
          <el-checkbox-group v-model="formChecks">
            <el-checkbox value="A">初核</el-checkbox>
            <el-checkbox value="B">复核</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="优先级">
          <el-radio-group v-model="formRadio">
            <el-radio value="high">高</el-radio>
            <el-radio value="normal">普通</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
    </section>

    <section class="l3-card ui-demo__section">
      <h3 class="l3-card__title">卡片 / 描述列表 / 弹层</h3>
      <RowDescriptions
        :row="detail"
        :labels="DETAIL_LABELS"
        status-key="status"
        status-domain="ui-demo"
      />
      <div class="l3-actions ui-demo__modes">
        <el-button type="primary" @click="dialogVisible = true">
          打开弹窗
        </el-button>
        <el-button @click="drawerVisible = true">打开抽屉</el-button>
      </div>
    </section>

    <div class="wb-pills ui-demo__tokens">
      <span class="wb-muted">令牌速查</span>
      <div
        v-for="item in TOKENS"
        :key="item.token"
        class="ui-demo__swatch"
        :style="{ background: `var(${item.token})` }"
      >
        {{ item.label }}
      </div>
    </div>
    <div class="wb-pills">
      <span
        v-for="item in SPACES"
        :key="item.token"
        class="ui-demo__space"
        :style="{ width: `var(${item.token})` }"
        :title="item.token"
      >
        <span>{{ item.label }}</span>
      </span>
    </div>
    <div class="wb-pills">
      <span
        v-for="item in RADII"
        :key="item.token"
        class="ui-demo__radius"
        :style="{ borderRadius: `var(${item.token})` }"
      >
        {{ item.label }}
      </span>
    </div>

    <el-dialog
      v-model="dialogVisible"
      class="l3-dialog"
      title="示例弹窗"
      width="480px"
    >
      <p class="wb-note">
        弹窗标题 14px/600，正文 13px/1.6；页脚右对齐，取消在左、确定在右。
      </p>
      <el-form label-position="top" class="l3-form-grid">
        <el-form-item label="名称">
          <el-input v-model="keyword" placeholder="输入名称" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="dialogVisible = false"
          >确定</el-button
        >
      </template>
    </el-dialog>

    <DetailDrawer
      v-model="drawerVisible"
      class="l3-drawer"
      title="示例抽屉"
      size="560px"
    >
      <p class="wb-note">
        抽屉与弹窗共用同一套控件规范，仅宽度与出现方向不同。
      </p>
      <RowDescriptions
        :row="detail"
        :labels="DETAIL_LABELS"
        status-key="status"
        status-domain="ui-demo"
      />
      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" @click="drawerVisible = false"
          >保存</el-button
        >
      </template>
    </DetailDrawer>
  </div>
</template>

<style scoped lang="scss">
.ui-demo {
  &__icon {
    margin-right: var(--l3-space-1);
  }

  &__demo-label {
    align-items: center;
  }

  &__modes {
    margin-top: var(--l3-space-2);
  }

  &__section + &__section {
    margin-top: var(--l3-space-6);
  }

  &__w-keyword {
    width: 200px;
  }

  &__w-status {
    width: 140px;
  }

  &__w-date {
    width: 240px;
  }

  &__w-full {
    width: 100%;
  }

  &__tokens {
    margin-top: var(--l3-space-6);
  }

  &__swatch {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 72px;
    height: 40px;
    color: var(--l3-color-text);
    font-size: var(--l3-font-caption);
    border: 1px solid var(--l3-color-border);
    border-radius: var(--l3-radius-md);
  }

  &__space {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 40px;
    color: var(--l3-color-text-secondary);
    font-size: var(--l3-font-caption);
    background: var(--l3-color-bg-hover);
    border-radius: var(--l3-radius-sm);

    span {
      transform: rotate(-90deg);
    }
  }

  &__radius {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 88px;
    height: 44px;
    color: var(--l3-color-text-secondary);
    font-size: var(--l3-font-caption);
    background: var(--l3-color-bg-hover);
    border: 1px solid var(--l3-color-border);
  }
}
</style>
