<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import { FLOW_LABEL_DOMAIN } from "../status";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { bpmAssigneeCandidates, type BpmCandidate } from "@/api/bpmDesign";
import {
  bpmAddSigner,
  bpmClaimTask,
  bpmCompleteTask,
  bpmRemindTask,
  bpmRuntimeTasks,
  bpmTaskDetail,
  bpmTransferTask,
  type BpmRuntimeTaskRow,
  type BpmTaskDetail,
  type BpmTaskForm,
  type BpmTaskScope
} from "@/api/bpmRuntime";
import { BPM_TASK_TABS, isFlowScope as isFlowScopeOf } from "./config";
defineOptions({ name: "BpmTasksPage" });
const TABS = BPM_TASK_TABS;
const scope = ref<BpmTaskScope>("todo");
const rows = ref<BpmRuntimeTaskRow[]>([]);
const view = ref<StateView>(loadingView());
const page = reactive({ pageNo: 1, pageSize: 20 });
const total = ref(0);
const loading = ref(false);
const isFlowScope = computed(() => isFlowScopeOf(scope.value));
const currentHint = computed(
  () => TABS.find(tab => tab.name === scope.value)?.hint ?? ""
);
async function load() {
  loading.value = true;
  view.value = loadingView();
  const outcome = await bpmRuntimeTasks(
    scope.value,
    page.pageNo,
    page.pageSize
  );
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    view.value = toStateView(outcome, true);
    return;
  }
  rows.value = outcome.data.dataList;
  total.value = outcome.data.total;
  view.value = toStateView(outcome, outcome.data.dataList.length === 0);
}
function onScopeChange() {
  page.pageNo = 1;
  void load();
}
function onPageChange(no: number) {
  page.pageNo = no;
  void load();
}
const completeVisible = ref(false);
const detail = ref<BpmTaskDetail | null>(null);
const detailLoading = ref(false);
const comment = ref("");
const submitting = ref(false);
async function loadTaskDetail(taskId: string) {
  detailLoading.value = true;
  const outcome = await bpmTaskDetail(taskId);
  detailLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  detail.value = outcome.data;
}
async function openComplete(row: BpmRuntimeTaskRow) {
  if (!row.taskId) return;
  completeVisible.value = true;
  detail.value = null;
  comment.value = "";
  await loadTaskDetail(row.taskId);
}
function openBusinessForm(form: BpmTaskForm) {
  const url = form.legacyUrl;
  if (!url) return;
  const target = window.open(url, "_blank", "noopener,noreferrer");
  if (!target) {
    ElMessage.warning("浏览器拦截了新窗口，请允许弹窗后重试");
    return;
  }
  ElMessage.info("已在新窗口打开业务表单，填完后回到本页提交办理意见");
}
async function submitComplete() {
  const task = detail.value;
  if (!task || !task.taskId) return;
  submitting.value = true;
  const outcome = await bpmCompleteTask(task.taskId, {
    comment: comment.value
  });
  submitting.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  if (outcome.data.waiting) {
    ElMessage.success(
      `已提交，会签还需 ${outcome.data.sign?.pending ?? "?"} 人办理`
    );
  } else {
    ElMessage.success(
      outcome.data.ended
        ? "已办理，流程结束"
        : `已办理，下一节点：${outcome.data.tasks[0]?.taskName ?? "已流转"}`
    );
  }
  completeVisible.value = false;
  await load();
}
async function claim(row: BpmRuntimeTaskRow) {
  if (!row.taskId) return;
  const outcome = await bpmClaimTask(row.taskId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已签收，任务已指派给你");
  await load();
}
const transferVisible = ref(false);
const transferTaskId = ref("");
const transferTarget = ref("");
const transferComment = ref("");
const candidates = ref<BpmCandidate[]>([]);
const candidateLoading = ref(false);
const transferring = ref(false);
function openTransfer(row: BpmRuntimeTaskRow) {
  if (!row.taskId) return;
  transferTaskId.value = row.taskId;
  transferTarget.value = "";
  transferComment.value = "";
  candidates.value = [];
  transferVisible.value = true;
  void searchUser("");
}
async function searchUser(keyword: string) {
  candidateLoading.value = true;
  const outcome = await bpmAssigneeCandidates("user", keyword);
  candidateLoading.value = false;
  if (isFailure(outcome)) {
    candidates.value = [];
    ElMessage.error(outcome.message);
    return;
  }
  candidates.value = outcome.data;
}
async function submitTransfer() {
  if (!transferTarget.value) {
    ElMessage.warning("请选择转办的目标办理人");
    return;
  }
  transferring.value = true;
  const outcome = await bpmTransferTask(
    transferTaskId.value,
    transferTarget.value,
    transferComment.value
  );
  transferring.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已转办");
  transferVisible.value = false;
  await load();
}
const addSignerVisible = ref(false);
const addSignerTaskId = ref("");
const addSignerTarget = ref("");
const addSignerComment = ref("");
const signerCandidates = ref<BpmCandidate[]>([]);
const signerLoading = ref(false);
const addingSigner = ref(false);
function openAddSigner() {
  const task = detail.value;
  if (!task?.taskId || !task.operable) return;
  addSignerTaskId.value = task.taskId;
  addSignerTarget.value = "";
  addSignerComment.value = "";
  signerCandidates.value = [];
  addSignerVisible.value = true;
  void searchSignerCandidates("");
}
async function searchSignerCandidates(keyword: string) {
  signerLoading.value = true;
  const outcome = await bpmAssigneeCandidates("user", keyword);
  signerLoading.value = false;
  if (isFailure(outcome)) {
    signerCandidates.value = [];
    ElMessage.error(outcome.message);
    return;
  }
  signerCandidates.value = outcome.data;
}
async function submitAddSigner() {
  if (!addSignerTarget.value) {
    ElMessage.warning("请选择要加签的人");
    return;
  }
  addingSigner.value = true;
  const outcome = await bpmAddSigner(
    addSignerTaskId.value,
    addSignerTarget.value,
    addSignerComment.value
  );
  addingSigner.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success(
    `已加签，会签共 ${outcome.data.sign?.total ?? "?"} 人，还需 ${outcome.data.sign?.pending ?? "?"} 人办理`
  );
  addSignerVisible.value = false;
  await loadTaskDetail(addSignerTaskId.value);
  await load();
}
async function remind(row: BpmRuntimeTaskRow) {
  if (!row.taskId) return;
  try {
    await ElMessageBox.confirm(
      `任务已超过 ${row.overdueDays ?? "?"} 天未办理，确认催办？\n催办会写入办理记录，不自动发消息。`,
      "任务催办",
      { type: "warning", confirmButtonText: "催办", cancelButtonText: "取消" }
    );
  } catch {
    return;
  }
  const outcome = await bpmRemindTask(row.taskId);
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message);
    return;
  }
  ElMessage.success("已催办，记录已写入办理历史");
  await load();
}
onMounted(load);
</script>

<template>
  <div class="l3-page l3-controls bpm-tasks">
    <header class="bpm-tasks__head">
      <div>
        <h2>任务中心</h2>
        <p>
          待办与已办都来自流程引擎的运行时任务；
          <strong>办理人由设计器的节点配置决定</strong
          >，未配办理人的节点对所有人可见（历史语义）。
          查询人一律取登录身份，页面不传办理人参数。
        </p>
      </div>
      <el-button :loading="loading" @click="load">刷新</el-button>
    </header>

    <el-tabs
      v-model="scope"
      class="bpm-tasks__tabs"
      @tab-change="onScopeChange"
    >
      <el-tab-pane
        v-for="tab in TABS"
        :key="tab.name"
        :label="tab.label"
        :name="tab.name"
      />
    </el-tabs>

    <div class="bpm-tasks__meta">
      <span>{{ currentHint }}</span>
      <span v-if="total > 0">共 {{ total }} 条</span>
    </div>

    <L3State :view="view" min-height="260px" @retry="load">
      <el-table
        v-if="!isFlowScope"
        class="l3-table"
        :data="rows"
        size="small"
        border
      >
        <el-table-column label="任务" min-width="150">
          <template #default="{ row }">
            <span>{{ row.taskName || "—" }}</span>
            <span v-if="row.taskDefKey" class="bpm-tasks__sub">
              {{ row.taskDefKey }}
            </span>
            <StatusTag
              v-if="row.overdue"
              class="bpm-tasks__overdue"
              :domain="FLOW_LABEL_DOMAIN"
              value="已超时"
              :label="`已超时 ${row.overdueDays} 天`"
            />
          </template>
        </el-table-column>
        <el-table-column label="所属流程" min-width="160">
          <template #default="{ row }">
            {{ row.processName || "—" }}
          </template>
        </el-table-column>
        <el-table-column label="业务键" min-width="140">
          <template #default="{ row }">
            {{ row.businessKey || "—" }}
          </template>
        </el-table-column>
        <el-table-column label="办理人" width="110">
          <template #default="{ row }">
            <StatusTag
              v-if="row.assignee"
              :domain="FLOW_LABEL_DOMAIN"
              value="办理人"
              :label="row.assignee"
            />
            <StatusTag v-else :domain="FLOW_LABEL_DOMAIN" value="未签收" />
          </template>
        </el-table-column>
        <el-table-column label="到达时间" width="160">
          <template #default="{ row }">
            {{ row.createTime || "—" }}
          </template>
        </el-table-column>
        <el-table-column v-if="scope === 'done'" label="办结时间" width="160">
          <template #default="{ row }">
            {{ row.endTime || "—" }}
          </template>
        </el-table-column>
        <el-table-column
          v-if="scope === 'todo'"
          label="操作"
          width="260"
          fixed="right"
        >
          <template #default="{ row }">
            <el-button link type="primary" @click="openComplete(row)">
              办理
            </el-button>
            <el-button v-if="!row.assignee" link @click="claim(row)">
              签收
            </el-button>
            <el-button link @click="openTransfer(row)">转办</el-button>
            <el-button
              v-if="row.overdue"
              link
              type="danger"
              @click="remind(row)"
            >
              催办
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-table v-else class="l3-table" :data="rows" size="small" border>
        <el-table-column label="流程" min-width="180">
          <template #default="{ row }">
            {{ row.processName || "—" }}
            <span class="bpm-tasks__sub">{{ row.processInstanceId }}</span>
          </template>
        </el-table-column>
        <el-table-column label="业务键" min-width="150">
          <template #default="{ row }">
            {{ row.businessKey || "—" }}
          </template>
        </el-table-column>
        <el-table-column label="发起时间" width="160">
          <template #default="{ row }">
            {{ row.createTime || "—" }}
          </template>
        </el-table-column>
        <el-table-column label="结束时间" width="160">
          <template #default="{ row }">
            {{ row.endTime || "—" }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="96">
          <template #default="{ row }">
            <StatusTag
              :domain="FLOW_LABEL_DOMAIN"
              :value="row.endTime ? '已结束' : '运行中'"
            />
          </template>
        </el-table-column>
      </el-table>
    </L3State>

    <PagerBar
      v-if="total > page.pageSize"
      :page-no="page.pageNo"
      :page-size="page.pageSize"
      :total="total"
      layout="prev, pager, next, total"
      @current-change="onPageChange"
    />

    <el-dialog
      v-model="completeVisible"
      title="办理任务"
      width="560px"
      append-to-body
    >
      <div v-if="detailLoading" class="bpm-tasks__loading">加载任务详情…</div>
      <template v-else-if="detail">
        <el-descriptions :column="1" size="small" border>
          <el-descriptions-item label="任务">
            {{ detail.taskName || "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="所属流程">
            {{ detail.processName || "—" }}
            <span v-if="detail.businessKey" class="bpm-tasks__sub">
              业务键 {{ detail.businessKey }}
            </span>
          </el-descriptions-item>
          <el-descriptions-item label="发起人">
            {{ detail.startUserId || "—" }}
            <span v-if="detail.startTime" class="bpm-tasks__sub">
              {{ detail.startTime }}
            </span>
          </el-descriptions-item>
          <el-descriptions-item label="当前办理人">
            <template v-if="detail.assignee">{{ detail.assignee }}</template>
            <template v-else-if="detail.candidates.length">
              候选组：{{
                detail.candidates
                  .map(item => item.groupName || item.groupId)
                  .join("、")
              }}
            </template>
            <template v-else>未指派（本流程节点未配置办理人）</template>
          </el-descriptions-item>
        </el-descriptions>

        <el-alert
          v-if="!detail.operable"
          class="bpm-tasks__alert"
          type="warning"
          :closable="false"
          title="该任务不在你的办理范围内"
          description="只能办理指派给自己、自己候选组的任务；请联系当前办理人或管理员。"
        />

        <div v-if="detail.form" class="bpm-tasks__form">
          <div class="bpm-tasks__form-head">
            <strong>业务表单</strong>
            <span class="bpm-tasks__sub">
              {{ detail.form.nodeName || detail.form.nodeId || "业务节点" }}
            </span>
          </div>
          <p class="bpm-tasks__form-tip">
            该节点绑定了业务表单，处理业务数据请在新窗口打开表单，
            填完回本页提交办理意见。
          </p>
          <el-button
            v-if="detail.form.legacyUrl"
            type="primary"
            plain
            @click="openBusinessForm(detail.form)"
          >
            打开业务表单
          </el-button>
          <span class="bpm-tasks__sub bpm-tasks__form-url">{{
            detail.form.legacyUrl
          }}</span>
        </div>
        <el-alert
          v-else
          class="bpm-tasks__alert"
          type="info"
          :closable="false"
          title="该任务没有绑定业务表单"
          description="该节点未配置业务表单，直接在此填写办理意见即可。"
        />

        <div
          v-if="detail.sign && detail.sign.total > 1"
          class="bpm-tasks__sign"
        >
          <h4>
            会签进度 {{ detail.sign.done }}/{{ detail.sign.total }}
            <span class="bpm-tasks__sub">
              {{
                detail.sign.mode === "ratio"
                  ? `${Math.round((detail.sign.ratio ?? 0) * 100)}% 通过（${detail.sign.required} 票）`
                  : "全部签完才推进"
              }}
            </span>
          </h4>
          <el-progress
            :percentage="
              Math.round(
                (detail.sign.done / Math.max(detail.sign.total, 1)) * 100
              )
            "
            :stroke-width="8"
          />
          <div
            v-for="(item, index) in detail.sign.signers"
            :key="`${item.taskId}-${index}`"
            class="bpm-tasks__signer"
          >
            <span class="bpm-tasks__signer-name">
              {{ item.signer || "未指派" }}
              <span v-if="item.signType === 'addsign'" class="bpm-tasks__sub">
                加签
              </span>
            </span>
            <StatusTag
              :domain="FLOW_LABEL_DOMAIN"
              :value="
                item.status === 'done'
                  ? '已签'
                  : item.status === 'skipped'
                    ? '已跳过'
                    : '待签'
              "
            />
            <span class="bpm-tasks__sub">{{ item.endTime || "" }}</span>
          </div>
        </div>

        <div v-if="detail.comments.length" class="bpm-tasks__comments">
          <h4>办理意见</h4>
          <div
            v-for="(item, index) in detail.comments"
            :key="`${item.time}-${index}`"
            class="bpm-tasks__comment"
          >
            <span class="bpm-tasks__comment-time">{{ item.time }}</span>
            <span class="bpm-tasks__comment-user">
              {{ item.userId || "系统" }}
            </span>
            <span>{{ item.message }}</span>
          </div>
        </div>

        <div class="bpm-tasks__field">
          <label>办理意见</label>
          <el-input
            v-model="comment"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="可选。写进流程历史，事后可追溯"
          />
        </div>
      </template>

      <template #footer>
        <el-button @click="completeVisible = false">取消</el-button>
        <el-button
          v-if="detail?.operable"
          :disabled="detailLoading"
          @click="openAddSigner"
        >
          加签
        </el-button>
        <el-button
          type="primary"
          :loading="submitting"
          :disabled="detailLoading || !detail || !detail.operable"
          @click="submitComplete"
        >
          提交办理
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="transferVisible"
      title="转办任务"
      width="480px"
      append-to-body
    >
      <div class="bpm-tasks__field">
        <label>目标办理人</label>
        <el-select
          v-model="transferTarget"
          filterable
          remote
          reserve-keyword
          :remote-method="searchUser"
          :loading="candidateLoading"
          placeholder="输入姓名或账号搜索"
          style="width: 100%"
        >
          <el-option
            v-for="item in candidates"
            :key="item.id"
            :label="
              item.name
                ? `${item.name}（${item.username || item.id}）`
                : item.id
            "
            :value="item.id"
          />
        </el-select>
      </div>
      <div class="bpm-tasks__field">
        <label>转办说明</label>
        <el-input
          v-model="transferComment"
          type="textarea"
          :rows="2"
          maxlength="200"
          show-word-limit
          placeholder="可选。会作为一条办理意见留痕"
        />
      </div>

      <template #footer>
        <el-button @click="transferVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="transferring"
          @click="submitTransfer"
        >
          确认转办
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="addSignerVisible"
      title="加签"
      width="480px"
      append-to-body
    >
      <p class="bpm-tasks__hint">
        加签后<strong>原办理人仍须办理</strong>，两人都办完流程才推进；加签会留一条办理意见。
      </p>
      <div class="bpm-tasks__field">
        <label>加签给</label>
        <el-select
          v-model="addSignerTarget"
          filterable
          remote
          reserve-keyword
          :remote-method="searchSignerCandidates"
          :loading="signerLoading"
          placeholder="输入姓名或账号搜索"
          style="width: 100%"
        >
          <el-option
            v-for="item in signerCandidates"
            :key="item.id"
            :label="
              item.name
                ? `${item.name}（${item.username || item.id}）`
                : item.id
            "
            :value="item.id"
          />
        </el-select>
      </div>
      <div class="bpm-tasks__field">
        <label>加签说明</label>
        <el-input
          v-model="addSignerComment"
          type="textarea"
          :rows="2"
          maxlength="200"
          show-word-limit
          placeholder="可选。例如：请财务复核金额"
        />
      </div>

      <template #footer>
        <el-button @click="addSignerVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="addingSigner"
          @click="submitAddSigner"
        >
          确认加签
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.bpm-tasks {
  padding: 16px 18px 28px;

  &__head {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    justify-content: space-between;

    h2 {
      margin: 0 0 6px;
      font-size: 18px;
    }

    p {
      max-width: 760px;
      margin: 0;
      color: var(--el-text-color-secondary);
      font-size: 12px;
      line-height: 1.7;
    }
  }

  &__tabs {
    margin-top: 10px;
  }

  &__meta {
    display: flex;
    gap: 12px;
    justify-content: space-between;
    margin-bottom: 8px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  &__sub {
    margin-left: 6px;
    color: var(--el-text-color-placeholder);
    font-size: 11px;
  }

  &__loading {
    padding: 20px 0;
    color: var(--el-text-color-secondary);
    font-size: 13px;
  }

  &__alert {
    margin-top: 12px;
  }

  &__form {
    margin-top: 12px;
    padding: 10px 12px;
    border: 1px solid var(--el-color-warning-light-5);
    border-radius: 6px;
    background: var(--el-color-warning-light-9);
  }

  &__form-head {
    display: flex;
    gap: 8px;
    align-items: baseline;
    font-size: 13px;
  }

  &__form-tip {
    margin: 6px 0 8px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.7;
  }

  &__form-url {
    display: inline-block;
    margin-left: 8px;
    word-break: break-all;
  }

  &__field {
    margin-top: 14px;

    label {
      display: block;
      margin-bottom: 6px;
      color: var(--el-text-color-regular);
      font-size: 12px;
    }
  }

  &__comments {
    margin-top: 14px;

    h4 {
      margin: 0 0 8px;
      font-size: 12px;
      color: var(--el-text-color-regular);
    }
  }

  &__comment {
    display: flex;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px dashed var(--el-border-color-lighter);
    font-size: 12px;
    line-height: 1.6;
  }

  &__comment-time {
    flex: 0 0 132px;
    color: var(--el-text-color-secondary);
  }

  &__comment-user {
    flex: 0 0 96px;
    color: var(--el-text-color-regular);
  }

  &__hint {
    margin: 0 0 10px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.7;
  }

  &__sign {
    margin-top: 14px;

    h4 {
      margin: 0 0 6px;
      font-size: 12px;
      color: var(--el-text-color-regular);
    }
  }

  &__overdue {
    margin-left: 6px;
  }

  &__signer {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 5px 0;
    border-bottom: 1px dashed var(--el-border-color-lighter);
    font-size: 12px;
  }

  &__signer-name {
    flex: 1;
  }
}
</style>
