<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { ElMessageBox } from "element-plus";
import L3State from "@/components/L3State";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import { FLOW_LABEL_DOMAIN } from "./status";
import { flowAction } from "@/api/flow";
import type { RawRecord } from "@/api/flow";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { FLOW_DOMAINS, type DomainKey, type FlowAction } from "./config";
import {
  APPROVE_DECISIONS,
  buildActionForm,
  fieldValue,
  judgmentResult,
  manParamOf,
  requiredInputs,
  stringifyCell,
  textResult,
  type ActionInputs,
  type InputKey
} from "./actions";
defineOptions({ name: "FlowPlanWorkspace" });
const props = defineProps<{
  domain: DomainKey;
}>();
const domain = computed(() => FLOW_DOMAINS[props.domain]);
const show = (value: unknown) => {
  const text = stringifyCell(value);
  return text === "" ? "—" : text;
};
const actionInputs = reactive<ActionInputs>({
  planId: "",
  taskRowId: "",
  flowTaskId: "",
  man: "",
  approveReason: "",
  isSubmit: APPROVE_DECISIONS[0].value
});
const form = reactive<Record<string, string>>(
  Object.fromEntries(domain.value.fields.map(f => [f.key, ""]))
);
const IDLE_LIST: StateView = {
  state: "empty",
  message: "尚未取数",
  retryable: false
};
const detail = ref<RawRecord | null>(null);
const detailView = ref<StateView>({
  state: "empty",
  message: `输入${domain.value.planIdLabel}后取详情`,
  retryable: false
});
const saveResult = ref<{
  state: string;
  text: string;
} | null>(null);
const saving = ref(false);
const listRows = ref<RawRecord[]>([]);
const listParams = computed(() => domain.value.list.params ?? []);
const listQuery = reactive<Record<string, string>>(
  Object.fromEntries(
    (domain.value.list.params ?? []).map(p => [p.name, p.initial ?? ""])
  )
);
const listMissing = computed(() =>
  listParams.value.filter(p => !listQuery[p.name].trim())
);
const listIdle: StateView = {
  state: "empty",
  message:
    listParams.value.length === 0
      ? "尚未取数"
      : `填好${listParams.value.map(p => p.label).join("、")}后查询`,
  retryable: false
};
const listView = ref<StateView>(
  listParams.value.length === 0 ? loadingView() : listIdle
);
const judgmentOut = ref<{
  state: string;
  text: string;
} | null>(null);
const peopleSourceId = ref(domain.value.people.sources[0].id);
const peopleParam = ref("");
const peopleRows = ref<RawRecord[]>([]);
const peopleView = ref<StateView>(IDLE_LIST);
const actionOpId = ref(domain.value.actions[0].opId);
const actionOut = ref<{
  ok: boolean;
  text: string;
  raw: string;
} | null>(null);
const running = ref(false);
const selectedAction = computed<FlowAction>(
  () =>
    domain.value.actions.find(a => a.opId === actionOpId.value) ??
    domain.value.actions[0]
);
const neededInputs = computed(() =>
  requiredInputs(selectedAction.value, domain.value.planIdParam)
);
const actionForm = computed(() =>
  buildActionForm(selectedAction.value, domain.value.planIdParam, {
    ...actionInputs
  })
);
const missingInputs = computed(() =>
  neededInputs.value.filter(key => !actionInputs[key].trim())
);
const currentPeopleSource = computed(
  () =>
    domain.value.people.sources.find(s => s.id === peopleSourceId.value) ??
    domain.value.people.sources[0]
);
function inputLabel(key: InputKey): string {
  const d = domain.value;
  switch (key) {
    case "planId":
      return d.planIdLabel;
    case "taskRowId":
      return "任务行编号";
    case "flowTaskId":
      return "流程任务号";
    case "man":
      return `派工对象（${manParamOf(selectedAction.value, d.planIdParam)}）`;
    case "approveReason":
      return "审批意见";
    default:
      return "审批结论";
  }
}
async function loadList() {
  if (listMissing.value.length > 0) {
    listRows.value = [];
    listView.value = listIdle;
    return;
  }
  listView.value = loadingView();
  const query = Object.fromEntries(
    listParams.value.map(p => [p.name, listQuery[p.name].trim()])
  );
  const outcome = await domain.value.list.load(query);
  if (isFailure(outcome)) {
    listRows.value = [];
    listView.value = toStateView(outcome);
    return;
  }
  listRows.value = (
    Array.isArray(outcome.data) ? outcome.data : []
  ) as RawRecord[];
  listView.value = toStateView(outcome, listRows.value.length === 0);
}
async function loadDetail() {
  detailView.value = loadingView();
  detail.value = null;
  saveResult.value = null;
  const outcome = await domain.value.detail(actionInputs.planId.trim());
  if (isFailure(outcome)) {
    detailView.value = toStateView(outcome);
    return;
  }
  const record =
    outcome.data && typeof outcome.data === "object"
      ? (outcome.data as RawRecord)
      : null;
  detail.value = record;
  detailView.value = toStateView(outcome, record === null);
  for (const field of domain.value.fields)
    form[field.key] = fieldValue(record, field.key);
}
async function savePlan() {
  saving.value = true;
  saveResult.value = null;
  const payload: Record<string, string> = {
    [domain.value.planIdParam]: actionInputs.planId.trim()
  };
  for (const field of domain.value.fields)
    payload[field.key] = form[field.key] ?? "";
  const outcome = await domain.value.save(payload);
  saving.value = false;
  if (isFailure(outcome)) {
    saveResult.value = { state: "failed", text: outcome.message };
    return;
  }
  saveResult.value = textResult(outcome.data as string);
}
async function runJudgment() {
  judgmentOut.value = null;
  const outcome = await domain.value.judgment(actionInputs.flowTaskId.trim());
  if (isFailure(outcome)) {
    judgmentOut.value = { state: "unknown", text: outcome.message };
    return;
  }
  judgmentOut.value = judgmentResult(outcome.data as string);
}
async function loadPeople() {
  peopleView.value = loadingView();
  const outcome = await currentPeopleSource.value.load(
    peopleParam.value.trim()
  );
  if (isFailure(outcome)) {
    peopleRows.value = [];
    peopleView.value = toStateView(outcome);
    return;
  }
  peopleRows.value = (
    Array.isArray(outcome.data) ? outcome.data : []
  ) as RawRecord[];
  peopleView.value = toStateView(outcome, peopleRows.value.length === 0);
}
async function runAction() {
  const action = selectedAction.value;
  if (action.liveWrite) {
    try {
      await ElMessageBox.confirm(
        `${action.label} 会立即写入并推进流程，确认执行？`,
        "这是写操作",
        {
          type: "warning",
          confirmButtonText: "确认执行",
          cancelButtonText: "先不点"
        }
      );
    } catch {
      return;
    }
  }
  running.value = true;
  actionOut.value = null;
  const outcome = await flowAction(
    selectedAction.value.opId,
    selectedAction.value.path,
    actionForm.value
  );
  running.value = false;
  if (isFailure(outcome)) {
    actionOut.value = {
      ok: false,
      text: outcome.message,
      raw: outcome.raw ?? ""
    };
    return;
  }
  const record = outcome.data as RawRecord;
  actionOut.value = {
    ok: true,
    text: stringifyCell(record?.message ?? record?.msg ?? ""),
    raw: JSON.stringify(record)
  };
}
if (listParams.value.length === 0) loadList();
</script>

<template>
  <div class="l3-page l3-controls flow-plan">
    <el-alert :closable="false" class="flow-plan__caveat" type="info">
      <template #title>{{ domain.title }}｜端到端样板页</template>
      <p>{{ domain.caveat }}</p>
    </el-alert>

    <section class="flow-plan__block">
      <h3 class="flow-plan__section">{{ domain.list.label }}</h3>
      <div class="flow-plan__bar">
        <el-input
          v-for="param in listParams"
          :key="param.name"
          v-model="listQuery[param.name]"
          class="flow-plan__id"
          clearable
          :placeholder="`${param.name}（${param.label}）`"
        />
        <el-button
          :disabled="listParams.length > 0 && listMissing.length > 0"
          type="primary"
          @click="loadList"
        >
          查询
        </el-button>
        <el-button v-if="listParams.length === 0" @click="loadList">
          重新加载
        </el-button>
      </div>
      <p v-if="domain.list.needNote" class="flow-plan__hint">
        {{ domain.list.needNote }}
      </p>
      <L3State
        :view="listView"
        min-height="160px"
        show-slot-on-empty
        @retry="loadList"
      >
        <el-table
          class="l3-table"
          :data="listRows"
          border
          size="small"
          max-height="300"
        >
          <el-table-column
            v-for="column in domain.list.columns"
            :key="column.key"
            :label="column.label"
            :prop="column.key"
          >
            <template #default="{ row }">{{ show(row[column.key]) }}</template>
          </el-table-column>
        </el-table>
        <p v-if="listView.state === 'empty'" class="flow-plan__hint">
          {{ domain.list.emptyNote }}
        </p>
      </L3State>
    </section>

    <section class="flow-plan__block">
      <h3 class="flow-plan__section">{{ domain.planIdLabel }}详情与保存</h3>
      <div class="flow-plan__bar">
        <el-input
          v-model="actionInputs.planId"
          class="flow-plan__id"
          clearable
          :placeholder="domain.planIdParam"
        />
        <el-button
          :disabled="!actionInputs.planId.trim()"
          type="primary"
          @click="loadDetail"
        >
          取详情
        </el-button>
      </div>
      <L3State :view="detailView" min-height="120px" @retry="loadDetail">
        <template v-if="detail">
          <el-form label-position="top" class="flow-plan__form">
            <el-form-item
              v-for="field in domain.fields"
              :key="field.key"
              :label="field.label"
            >
              <el-input v-model="form[field.key]" />
            </el-form-item>
          </el-form>
          <div class="flow-plan__bar">
            <el-button :disabled="saving" type="success" @click="savePlan">
              保存
            </el-button>
            <StatusTag
              v-if="saveResult"
              :domain="FLOW_LABEL_DOMAIN"
              :value="saveResult.state === 'success' ? '成功' : '失败'"
              :label="
                saveResult.state === 'success'
                  ? '已保存'
                  : `保存失败：${show(saveResult.text)}`
              "
            />
          </div>
          <p class="flow-plan__hint">
            保存时按计划号是否为空自动区分新建与修改。
          </p>
        </template>
      </L3State>
    </section>

    <section class="flow-plan__block">
      <h3 class="flow-plan__section">流程节点判定</h3>
      <div class="flow-plan__bar">
        <el-input
          v-model="actionInputs.flowTaskId"
          class="flow-plan__id"
          clearable
          placeholder="taskId"
        />
        <el-button
          :disabled="!actionInputs.flowTaskId.trim()"
          @click="runJudgment"
        >
          判定
        </el-button>
        <StatusTag
          v-if="judgmentOut"
          :domain="FLOW_LABEL_DOMAIN"
          :value="
            judgmentOut.state === 'own'
              ? '判定-持有'
              : judgmentOut.state === 'none'
                ? '判定-未持有'
                : '判定-未知'
          "
          :label="`${
            judgmentOut.state === 'own'
              ? '当前用户持有该流程节点'
              : judgmentOut.state === 'none'
                ? '当前用户不持有该流程节点'
                : '未识别的返回'
          }（原话：${show(judgmentOut.text)}）`"
        />
      </div>
    </section>

    <section class="flow-plan__block">
      <h3 class="flow-plan__section">取人来源</h3>
      <div class="flow-plan__bar">
        <el-radio-group v-model="peopleSourceId" size="small">
          <el-radio-button
            v-for="source in domain.people.sources"
            :key="source.id"
            :value="source.id"
          >
            {{ source.label }}
          </el-radio-button>
        </el-radio-group>
        <el-input
          v-if="currentPeopleSource.param"
          v-model="peopleParam"
          class="flow-plan__id"
          :placeholder="`${currentPeopleSource.param}`"
        />
        <el-button @click="loadPeople">取数</el-button>
      </div>
      <p v-if="currentPeopleSource.note" class="flow-plan__hint">
        {{ currentPeopleSource.note }}
      </p>
      <L3State :view="peopleView" min-height="120px" show-slot-on-empty>
        <el-table
          class="l3-table"
          :data="peopleRows"
          border
          size="small"
          max-height="240"
        >
          <el-table-column
            v-for="column in domain.people.columns"
            :key="column.key"
            :label="column.label"
            :prop="column.key"
          >
            <template #default="{ row }">{{ show(row[column.key]) }}</template>
          </el-table-column>
        </el-table>
      </L3State>
    </section>

    <section class="flow-plan__block">
      <h3 class="flow-plan__section">流程推进动作</h3>
      <el-alert :closable="false" type="warning">
        这些动作会直接写入业务数据并推进流程实例，执行前请确认。
        引擎推进失败时整条回滚，不会留下半提交。
      </el-alert>
      <div class="flow-plan__bar">
        <el-select v-model="actionOpId" class="flow-plan__select">
          <el-option
            v-for="a in domain.actions"
            :key="a.opId"
            :label="`${a.label}（${a.opId}）`"
            :value="a.opId"
          />
        </el-select>
      </div>
      <el-form label-position="top" class="flow-plan__form">
        <el-form-item
          v-for="key in neededInputs"
          :key="key"
          :label="inputLabel(key)"
        >
          <el-select v-if="key === 'isSubmit'" v-model="actionInputs.isSubmit">
            <el-option
              v-for="d in APPROVE_DECISIONS"
              :key="d.value"
              :label="d.label"
              :value="d.value"
            />
          </el-select>
          <el-input v-else v-model="actionInputs[key]" />
        </el-form-item>
      </el-form>
      <div class="flow-plan__bar">
        <el-button
          :disabled="running || missingInputs.length > 0"
          type="danger"
          @click="runAction"
        >
          执行
        </el-button>
        <span v-if="missingInputs.length" class="flow-plan__hint">
          还缺：{{ missingInputs.map(inputLabel).join("、") }}
        </span>
      </div>
      <el-descriptions v-if="actionOut" :column="1" border size="small">
        <el-descriptions-item label="执行结果">
          {{ actionOut.ok ? "成功" : "失败" }}
        </el-descriptions-item>
        <el-descriptions-item v-if="actionOut.text" label="返回信息">
          {{ show(actionOut.text) }}
        </el-descriptions-item>
      </el-descriptions>
    </section>
  </div>
</template>

<style scoped lang="scss">
.flow-plan__caveat {
  margin-bottom: 12px;
}

.flow-plan__legacy {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.flow-plan__block {
  border-top: 1px solid var(--el-border-color-lighter);
  margin-top: 12px;
  padding-top: 8px;
}

.flow-plan__section {
  font-size: 14px;
  margin: 0 0 8px;
}

.flow-plan__bar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.flow-plan__form {
  display: grid;
  gap: 0 12px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.flow-plan__hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  margin: 4px 0;
}

.flow-plan__id {
  width: 220px;
}

.flow-plan__select {
  width: 320px;
}

.flow-plan__raw,
.flow-plan__pre {
  font-size: 12px;
  overflow-x: auto;
  white-space: pre-wrap;
}
</style>
