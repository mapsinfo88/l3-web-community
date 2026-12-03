<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { FLOW_LABEL_DOMAIN } from "../status";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  bpmAgentRules,
  bpmAssigneeCandidates,
  bpmDefinitionList,
  bpmDeleteAgentRule,
  bpmSaveAgentRule,
  bpmToggleAgentRule,
  type BpmAgentRuleRow,
  type BpmCandidate,
  type BpmDefinitionRow
} from "@/api/bpmDesign";
import {
  bpmAgentLogs,
  bpmAgentTasksFromMe,
  bpmAgentTasksToMe,
  bpmCompleteTask,
  type BpmAgentLogRow,
  type BpmAgentTaskRow
} from "@/api/bpmRuntime";
defineOptions({ name: "BpmAgentsPage" });
type TabKey = "rules" | "toMe" | "fromMe";
const tab = ref<TabKey>("rules");
const tabs: Array<{
  key: TabKey;
  label: string;
  hint: string;
}> = [
  {
    key: "rules",
    label: "代理授权",
    hint: "我给谁、在什么时间段、代理哪些流程"
  },
  {
    key: "toMe",
    label: "代理给我的任务",
    hint: "别人授权给我办理的待办；办理会记录代理留痕"
  },
  {
    key: "fromMe",
    label: "我代理出去的任务",
    hint: "我名下被委托出去的待办，以及代理人办过的记录"
  }
];
const rules = ref<BpmAgentRuleRow[]>([]);
const rulesView = ref<StateView>(loadingView());
const rulesLoading = ref(false);
const ruleBusy = ref(false);
const candidates = ref<BpmCandidate[]>([]);
const versions = ref<BpmDefinitionRow[]>([]);
const ruleDialog = reactive({
  visible: false,
  editing: null as BpmAgentRuleRow | null,
  agentUserIds: [] as string[],
  range: [] as string[],
  global: true,
  versionIds: [] as string[],
  enabled: true
});
const versionOptions = computed(() =>
  versions.value.map(row => ({
    value: row.versionId,
    label: `${row.subject || row.defId || row.versionId} v${row.version || "?"}`
  }))
);
async function loadRules() {
  rulesLoading.value = true;
  rulesView.value = loadingView();
  const outcome = await bpmAgentRules();
  rulesLoading.value = false;
  if (isFailure(outcome)) {
    rules.value = [];
    rulesView.value = toStateView(outcome);
    return;
  }
  rules.value = outcome.data;
  rulesView.value = toStateView(outcome, rules.value.length === 0);
}
async function ensureOptions() {
  if (candidates.value.length === 0) {
    const users = await bpmAssigneeCandidates("user");
    if (!isFailure(users)) candidates.value = users.data;
  }
  if (versions.value.length === 0) {
    const defs = await bpmDefinitionList({ pageNo: 1, pageSize: 200 });
    if (!isFailure(defs)) versions.value = defs.data.dataList;
  }
}
async function openRuleDialog(row?: BpmAgentRuleRow) {
  await ensureOptions();
  ruleDialog.editing = row ?? null;
  ruleDialog.agentUserIds = row ? [...row.agentUserIds] : [];
  ruleDialog.range =
    row?.startTime && row?.endTime ? [row.startTime, row.endTime] : [];
  ruleDialog.global = row ? row.global : true;
  ruleDialog.versionIds = row ? [...row.versionIds] : [];
  ruleDialog.enabled = row ? row.enabled : true;
  ruleDialog.visible = true;
}
async function submitRule() {
  if (ruleDialog.agentUserIds.length === 0) {
    ElMessage.error("至少选择一个代理人");
    return;
  }
  const range = ruleDialog.range;
  if (!range || range.length !== 2 || range.some(v => !v)) {
    ElMessage.error("请选择代理生效时间范围");
    return;
  }
  if (!ruleDialog.global && ruleDialog.versionIds.length === 0) {
    ElMessage.error("非全局代理必须选择至少一个流程版本");
    return;
  }
  ruleBusy.value = true;
  const outcome = await bpmSaveAgentRule({
    agentId: ruleDialog.editing?.agentId,
    agentUserIds: ruleDialog.agentUserIds,
    startTime: range[0],
    endTime: range[1],
    global: ruleDialog.global,
    versionIds: ruleDialog.versionIds,
    enabled: ruleDialog.enabled
  });
  ruleBusy.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ruleDialog.visible = false;
  ElMessage.success(ruleDialog.editing ? "代理规则已修改" : "代理规则已创建");
  await loadRules();
}
async function toggleRule(row: BpmAgentRuleRow) {
  const outcome = await bpmToggleAgentRule(row.agentId, !row.enabled);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success(outcome.data.enabled ? "规则已启用" : "规则已停用");
  await loadRules();
}
async function removeRule(row: BpmAgentRuleRow) {
  try {
    await ElMessageBox.confirm(
      `删除这条代理规则？代理人将立即失去办理权。\n代理人：${row.agentNames.join("、") || "—"}`,
      "删除代理规则",
      { type: "warning", confirmButtonText: "删除", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  const outcome = await bpmDeleteAgentRule(row.agentId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("代理规则已删除");
  await loadRules();
}
const toMe = ref<BpmAgentTaskRow[]>([]);
const toMeView = ref<StateView>(loadingView());
const toMeLoading = ref(false);
const completeDialog = reactive({
  visible: false,
  row: null as BpmAgentTaskRow | null,
  comment: "",
  busy: false
});
async function loadToMe() {
  toMeLoading.value = true;
  toMeView.value = loadingView();
  const outcome = await bpmAgentTasksToMe(1, 100);
  toMeLoading.value = false;
  if (isFailure(outcome)) {
    toMe.value = [];
    toMeView.value = toStateView(outcome);
    return;
  }
  toMe.value = outcome.data.dataList;
  toMeView.value = toStateView(outcome, toMe.value.length === 0);
}
function openComplete(row: BpmAgentTaskRow) {
  completeDialog.row = row;
  completeDialog.comment = "";
  completeDialog.visible = true;
}
async function submitComplete() {
  if (!completeDialog.row) return;
  completeDialog.busy = true;
  const outcome = await bpmCompleteTask(completeDialog.row.taskId, {
    comment: completeDialog.comment.trim() || "代理人办理"
  });
  completeDialog.busy = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data.waiting) {
    ElMessage.warning("会签未达标，流程仍停在当前节点");
  } else {
    ElMessage.success("已办理");
  }
  completeDialog.visible = false;
  await Promise.all([loadToMe(), loadRules()]);
}
const fromMe = ref<BpmAgentTaskRow[]>([]);
const fromMeView = ref<StateView>(loadingView());
const logs = ref<BpmAgentLogRow[]>([]);
const logsView = ref<StateView>(loadingView());
const fromMeLoading = ref(false);
async function loadFromMe() {
  fromMeLoading.value = true;
  fromMeView.value = loadingView();
  logsView.value = loadingView();
  const [tasks, history] = await Promise.all([
    bpmAgentTasksFromMe(1, 100),
    bpmAgentLogs("fromMe", 1, 100)
  ]);
  fromMeLoading.value = false;
  if (isFailure(tasks)) {
    fromMe.value = [];
    fromMeView.value = toStateView(tasks);
  } else {
    fromMe.value = tasks.data.dataList;
    fromMeView.value = toStateView(tasks, fromMe.value.length === 0);
  }
  if (isFailure(history)) {
    logs.value = [];
    logsView.value = toStateView(history);
  } else {
    logs.value = history.data.dataList;
    logsView.value = toStateView(history, logs.value.length === 0);
  }
}
function currentHint(): string {
  return tabs.find(item => item.key === tab.value)?.hint ?? "";
}
async function reloadCurrent() {
  if (tab.value === "rules") await loadRules();
  else if (tab.value === "toMe") await loadToMe();
  else await loadFromMe();
}
onMounted(async () => {
  await loadRules();
  void ensureOptions();
});
</script>

<template>
  <div class="l3-page l3-controls bpm-agents">
    <header class="ba-head">
      <div>
        <h2>流程代理</h2>
        <p>{{ currentHint() }}</p>
      </div>
      <el-button
        :loading="rulesLoading || toMeLoading || fromMeLoading"
        @click="reloadCurrent"
      >
        刷新
      </el-button>
    </header>

    <el-tabs v-model="tab" @tab-change="reloadCurrent">
      <el-tab-pane label="代理授权" name="rules">
        <div class="ba-toolbar">
          <el-button type="primary" @click="openRuleDialog()"
            >新建代理规则</el-button
          >
          <span class="ba-hint">
            代理不改变任务归属；停用或删除规则后，代理人立即失去办理权。
          </span>
        </div>

        <L3State :view="rulesView" min-height="260px" @retry="loadRules">
          <el-table
            class="l3-table"
            :data="rules"
            size="small"
            row-key="agentId"
          >
            <el-table-column label="代理人" min-width="150">
              <template #default="{ row }">
                {{ row.agentNames.join("、") || "—" }}
              </template>
            </el-table-column>
            <el-table-column label="代理范围" min-width="180">
              <template #default="{ row }">
                <StatusTag
                  v-if="row.global"
                  :domain="FLOW_LABEL_DOMAIN"
                  value="全部流程"
                />
                <template v-else>
                  <StatusTag
                    v-for="label in row.versionLabels"
                    :key="label"
                    class="ba-tag"
                    :domain="FLOW_LABEL_DOMAIN"
                    value="流程范围"
                    :label="label"
                  />
                  <span v-if="row.versionLabels.length === 0">—</span>
                </template>
              </template>
            </el-table-column>
            <el-table-column label="生效时间" min-width="200">
              <template #default="{ row }">
                {{ row.startTime || "—" }} ~ {{ row.endTime || "—" }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <StatusTag
                  v-if="!row.enabled"
                  :domain="FLOW_LABEL_DOMAIN"
                  value="已停用"
                />
                <StatusTag
                  v-else-if="row.activeNow"
                  :domain="FLOW_LABEL_DOMAIN"
                  value="生效中"
                />
                <StatusTag
                  v-else
                  :domain="FLOW_LABEL_DOMAIN"
                  value="未到生效时间"
                />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="210" align="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openRuleDialog(row)"
                  >编辑</el-button
                >
                <el-button link type="primary" @click="toggleRule(row)">
                  {{ row.enabled ? "停用" : "启用" }}
                </el-button>
                <el-button link type="danger" @click="removeRule(row)"
                  >删除</el-button
                >
              </template>
            </el-table-column>
          </el-table>
        </L3State>
      </el-tab-pane>

      <el-tab-pane label="代理给我的任务" name="toMe">
        <L3State :view="toMeView" min-height="260px" @retry="loadToMe">
          <el-table class="l3-table" :data="toMe" size="small" row-key="taskId">
            <el-table-column label="任务" min-width="160">
              <template #default="{ row }">
                {{ row.taskName || row.taskDefKey || "—" }}
              </template>
            </el-table-column>
            <el-table-column prop="processName" label="流程" min-width="140">
              <template #default="{ row }">{{
                row.processName || "—"
              }}</template>
            </el-table-column>
            <el-table-column prop="businessKey" label="业务键" min-width="180">
              <template #default="{ row }">{{
                row.businessKey || "—"
              }}</template>
            </el-table-column>
            <el-table-column
              prop="originalUserName"
              label="原办理人"
              width="110"
            >
              <template #default="{ row }">{{
                row.originalUserName || "—"
              }}</template>
            </el-table-column>
            <el-table-column prop="createTime" label="到达时间" width="160">
              <template #default="{ row }">{{
                row.createTime || "—"
              }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" align="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openComplete(row)"
                  >办理</el-button
                >
              </template>
            </el-table-column>
          </el-table>
        </L3State>
      </el-tab-pane>

      <el-tab-pane label="我代理出去的任务" name="fromMe">
        <div class="ba-section">当前待办（我名下，已委托给代理人）</div>
        <L3State :view="fromMeView" min-height="200px" @retry="loadFromMe">
          <el-table
            class="l3-table"
            :data="fromMe"
            size="small"
            row-key="taskId"
          >
            <el-table-column label="任务" min-width="160">
              <template #default="{ row }">
                {{ row.taskName || row.taskDefKey || "—" }}
              </template>
            </el-table-column>
            <el-table-column prop="processName" label="流程" min-width="140">
              <template #default="{ row }">{{
                row.processName || "—"
              }}</template>
            </el-table-column>
            <el-table-column label="代理人" min-width="120">
              <template #default="{ row }">
                {{ (row.agentNames || []).join("、") || "—" }}
              </template>
            </el-table-column>
            <el-table-column prop="createTime" label="到达时间" width="160">
              <template #default="{ row }">{{
                row.createTime || "—"
              }}</template>
            </el-table-column>
          </el-table>
        </L3State>

        <div class="ba-section">代理办理记录（别人代我办的）</div>
        <L3State :view="logsView" min-height="160px" @retry="loadFromMe">
          <el-table class="l3-table" :data="logs" size="small" row-key="id">
            <el-table-column label="任务" min-width="150">
              <template #default="{ row }">{{ row.taskName || "—" }}</template>
            </el-table-column>
            <el-table-column prop="processName" label="流程" min-width="130">
              <template #default="{ row }">{{
                row.processName || "—"
              }}</template>
            </el-table-column>
            <el-table-column prop="agentUserName" label="代理人" width="110">
              <template #default="{ row }">{{
                row.agentUserName || "—"
              }}</template>
            </el-table-column>
            <el-table-column
              prop="agentAllocationTime"
              label="代理时间"
              width="160"
            >
              <template #default="{ row }">{{
                row.agentAllocationTime || "—"
              }}</template>
            </el-table-column>
          </el-table>
        </L3State>
      </el-tab-pane>
    </el-tabs>

    <el-dialog
      v-model="ruleDialog.visible"
      :title="ruleDialog.editing ? '编辑代理规则' : '新建代理规则'"
      width="560px"
      :close-on-click-modal="!ruleBusy"
    >
      <el-form label-width="96px" @submit.prevent>
        <el-form-item label="代理人" required>
          <el-select
            v-model="ruleDialog.agentUserIds"
            multiple
            filterable
            placeholder="可多选；不能选自己"
            style="width: 100%"
          >
            <el-option
              v-for="item in candidates"
              :key="item.id"
              :label="`${item.name || item.username || item.id}${item.username ? `（${item.username}）` : ''}`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="生效时间" required>
          <el-date-picker
            v-model="ruleDialog.range"
            type="datetimerange"
            value-format="YYYY-MM-DD HH:mm:ss"
            start-placeholder="开始"
            end-placeholder="结束"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="代理范围">
          <el-switch v-model="ruleDialog.global" active-text="全部流程" />
        </el-form-item>
        <el-form-item v-if="!ruleDialog.global" label="流程版本" required>
          <el-select
            v-model="ruleDialog.versionIds"
            multiple
            filterable
            placeholder="选择被代理的流程版本"
            style="width: 100%"
          >
            <el-option
              v-for="item in versionOptions"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="ruleDialog.enabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="ruleBusy" @click="ruleDialog.visible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="ruleBusy" @click="submitRule">
          {{ ruleDialog.editing ? "保存" : "创建" }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="completeDialog.visible" title="代理办理" width="480px">
      <p class="ba-hint">
        任务：{{ completeDialog.row?.taskName || completeDialog.row?.taskId
        }}<br />
        原办理人：{{ completeDialog.row?.originalUserName || "—" }}
      </p>
      <el-input
        v-model="completeDialog.comment"
        type="textarea"
        :rows="3"
        maxlength="200"
        show-word-limit
        placeholder="办理意见（可选，默认「代理人办理」）"
      />
      <template #footer>
        <el-button
          :disabled="completeDialog.busy"
          @click="completeDialog.visible = false"
        >
          取消
        </el-button>
        <el-button
          type="primary"
          :loading="completeDialog.busy"
          @click="submitComplete"
        >
          确认办理
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.bpm-agents {
  padding: 16px;
}
.ba-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
}
.ba-head h2 {
  margin: 0 0 4px;
  font-size: 18px;
}
.ba-head p {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.ba-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}
.ba-hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.ba-tag {
  margin: 0 4px 4px 0;
}
.ba-section {
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
