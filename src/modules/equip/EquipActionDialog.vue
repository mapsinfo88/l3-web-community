<script setup lang="ts">
import { computed, ref, watch } from "vue";
import L3ActionDialog from "@/shared/workbench/L3ActionDialog.vue";
import { APPROVE_DECISIONS } from "@/modules/flow/actions";
import { equipGroupMembers, equipGroups, type EquipGroup } from "@/api/equip";
import { isFailure } from "@/api/adapters/envelope";
import type { RawList } from "@/api/flow";
import {
  EQUIP_ACTION_META,
  EQUIP_MSG_NEED_MAN,
  EQUIP_MSG_NEED_REASON,
  type EquipActionKey
} from "./actions";
const props = defineProps<{
  modelValue: boolean;
  action: EquipActionKey | null;
  count: number;
  form: Record<string, string>;
  busy: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  confirm: [
    payload: {
      isSubmit?: string;
      approveReason?: string;
      equipManId?: string;
    }
  ];
}>();
const isSubmit = ref("3");
const approveReason = ref("");
const groupId = ref("");
const equipManId = ref("");
const error = ref("");
const groups = ref<EquipGroup[]>([]);
const members = ref<RawList>([]);
const loadingGroups = ref(false);
const loadingMembers = ref(false);
const meta = computed(() =>
  props.action ? EQUIP_ACTION_META[props.action] : null
);
const needsApprove = computed(() => props.action === "approve");
const needsMan = computed(() => props.action === "assign");
const title = computed(() =>
  meta.value ? `确认${meta.value.label}` : "确认写操作"
);
const preview = computed(() => {
  const merged: Record<string, string> = { ...props.form };
  if (needsApprove.value) {
    merged.isSubmit = isSubmit.value;
    merged.approveReason = approveReason.value;
  }
  if (needsMan.value) merged.equipManId = equipManId.value;
  return new URLSearchParams(merged).toString();
});
const judgmentNote = computed(() => {
  if (!meta.value) return "";
  if (meta.value.judgment === "none") {
    return "流程已被他人办理时会提示失败。";
  }
  return `提交前先调${meta.value.judgment === "single" ? "" : "批量"}归属判定，判定不是 1 就中止。`;
});
async function loadGroups() {
  loadingGroups.value = true;
  const outcome = await equipGroups();
  loadingGroups.value = false;
  if (isFailure(outcome)) {
    error.value = `加载闸门班组失败：${outcome.message}`;
    return;
  }
  groups.value = outcome.data ?? [];
  if (groups.value.length === 0)
    error.value =
      "未找到闸门班组（GROUPTYPE=zhamenban），派工没有可选的人选来源";
}
async function onGroupChange(id: string) {
  equipManId.value = "";
  members.value = [];
  if (!id) return;
  loadingMembers.value = true;
  const outcome = await equipGroupMembers(id);
  loadingMembers.value = false;
  if (isFailure(outcome)) {
    error.value = `加载班组成员失败：${outcome.message}`;
    return;
  }
  members.value = (outcome.data as RawList) ?? [];
}
watch(
  () => props.modelValue,
  async open => {
    if (!open) return;
    isSubmit.value = "3";
    approveReason.value = "";
    groupId.value = "";
    equipManId.value = "";
    members.value = [];
    error.value = "";
    if (needsMan.value && groups.value.length === 0) await loadGroups();
  }
);
function memberLabel(m: unknown): string {
  const one = m as {
    realName?: string;
    userName?: string;
  };
  return `${one.realName ?? ""}（${one.userName ?? ""}）`;
}
function submit() {
  if (!props.action) return;
  error.value = "";
  if (needsApprove.value && !approveReason.value.trim()) {
    error.value = EQUIP_MSG_NEED_REASON;
    return;
  }
  if (needsMan.value && !equipManId.value) {
    error.value = EQUIP_MSG_NEED_MAN;
    return;
  }
  emit("confirm", {
    isSubmit: needsApprove.value ? isSubmit.value : undefined,
    approveReason: needsApprove.value ? approveReason.value.trim() : undefined,
    equipManId: needsMan.value ? equipManId.value : undefined
  });
}
</script>

<template>
  <L3ActionDialog
    :model-value="modelValue"
    :title="title"
    :count="count"
    :preview="preview"
    :hint="meta?.hint ?? ''"
    :judgment-note="judgmentNote"
    :busy="busy"
    :error="error"
    :confirm-label="title"
    width="600px"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="submit"
  >
    <template #fields>
      <div v-if="needsApprove" class="l3-action-dialog__field">
        <span class="l3-action-dialog__label">审批结论</span>
        <el-radio-group v-model="isSubmit">
          <el-radio
            v-for="d in APPROVE_DECISIONS"
            :key="d.value"
            :value="d.value"
          >
            {{ d.label }}
          </el-radio>
        </el-radio-group>
        <span class="l3-action-dialog__label"
          >审批意见（通过与退回都必填）</span
        >
        <el-input
          v-model="approveReason"
          :rows="2"
          placeholder="必填项：请填写审批原因！"
          type="textarea"
        />
      </div>

      <div v-if="needsMan" class="l3-action-dialog__field">
        <span class="l3-action-dialog__label">闸门班组</span>
        <el-select
          v-model="groupId"
          :loading="loadingGroups"
          placeholder="选择闸门班组"
          style="width: 100%"
          @change="onGroupChange"
        >
          <el-option
            v-for="g in groups"
            :key="g.groupId"
            :label="g.groupName"
            :value="g.groupId ?? ''"
          />
        </el-select>
        <span class="l3-action-dialog__label">设施维护人员</span>
        <el-select
          v-model="equipManId"
          :loading="loadingMembers"
          placeholder="选择班组成员"
          style="width: 100%"
        >
          <el-option
            v-for="(m, idx) in members"
            :key="String((m as any).id ?? idx)"
            :label="memberLabel(m)"
            :value="String((m as any).id ?? '')"
          />
        </el-select>
      </div>
    </template>
  </L3ActionDialog>
</template>
