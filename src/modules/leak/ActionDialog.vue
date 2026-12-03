<script setup lang="ts">
import { computed, ref, watch } from "vue";
import L3ActionDialog from "@/shared/workbench/L3ActionDialog.vue";
import { ACTION_META, type LeakActionKey } from "./status";
const props = defineProps<{
  modelValue: boolean;
  action: LeakActionKey | null;
  planCount: number;
  preview: string;
  busy: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  confirm: [
    payload: {
      isSubmit?: string;
      approveReason?: string;
      leakManId?: string;
    }
  ];
}>();
const isSubmit = ref<"3" | "4">("3");
const approveReason = ref("");
const leakManId = ref("");
const error = ref("");
watch(
  () => props.modelValue,
  open => {
    if (!open) return;
    isSubmit.value = "3";
    approveReason.value = "";
    leakManId.value = "";
    error.value = "";
  }
);
const meta = computed(() => (props.action ? ACTION_META[props.action] : null));
const needsApprove = computed(() => props.action === "approve");
const needsMan = computed(() => props.action === "assign");
const title = computed(() =>
  meta.value ? `确认${meta.value.label}` : "确认写操作"
);
function submit() {
  if (!props.action) return;
  error.value = "";
  if (needsApprove.value) {
    if (isSubmit.value === "4" && !approveReason.value.trim()) {
      error.value = "退回必须填写审批意见";
      return;
    }
  }
  if (needsMan.value && !leakManId.value.trim()) {
    error.value = "派工必须填执行人账号";
    return;
  }
  emit("confirm", {
    isSubmit: needsApprove.value ? isSubmit.value : undefined,
    approveReason: needsApprove.value ? approveReason.value.trim() : undefined,
    leakManId: needsMan.value ? leakManId.value.trim() : undefined
  });
}
</script>

<template>
  <L3ActionDialog
    :model-value="modelValue"
    :title="title"
    :count="planCount"
    :preview="preview"
    :hint="meta?.hint ?? ''"
    :busy="busy"
    :error="error"
    :confirm-label="title"
    width="560px"
    @update:model-value="emit('update:modelValue', $event)"
    @confirm="submit"
  >
    <template #fields>
      <div v-if="needsApprove" class="l3-action-dialog__field">
        <span class="l3-action-dialog__label">审批结论</span>
        <el-radio-group v-model="isSubmit">
          <el-radio value="3">同意</el-radio>
          <el-radio value="4">退回</el-radio>
        </el-radio-group>
        <span class="l3-action-dialog__label">审批意见</span>
        <el-input
          v-model="approveReason"
          :rows="2"
          placeholder="退回时必填；同意可留空"
          type="textarea"
        />
      </div>

      <div v-if="needsMan" class="l3-action-dialog__field">
        <span class="l3-action-dialog__label">执行人 ID</span>
        <el-input
          v-model="leakManId"
          placeholder="执行人登录账号（可从班组名册查）"
        />
        <span class="l3-action-dialog__hint">
          派工后任务进入执行中，并通知执行人。
        </span>
      </div>
    </template>
  </L3ActionDialog>
</template>
