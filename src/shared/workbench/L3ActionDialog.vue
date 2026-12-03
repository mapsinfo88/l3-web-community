<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: boolean;
    title: string;
    count: number;
    preview: string;
    hint?: string;
    judgmentNote?: string;
    error?: string;
    busy?: boolean;
    confirmLabel?: string;
    width?: string;
  }>(),
  {
    hint: "",
    judgmentNote: "",
    error: "",
    busy: false,
    confirmLabel: "确认",
    width: "600px"
  }
);
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "confirm"): void;
}>();
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    class="l3-dialog"
    :title="title"
    :width="width"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="wb-note wb-note--warn">
      将作用于 <strong>{{ count }}</strong> 条记录。
    </p>
    <p v-if="count > 1" class="wb-note">
      批量操作会一次提交，服务端按勾选顺序逐条处理。
    </p>
    <p v-if="judgmentNote" class="wb-note">{{ judgmentNote }}</p>

    <div v-if="$slots.fields" class="l3-action-dialog__fields">
      <slot name="fields" />
    </div>

    <div class="l3-action-dialog__preview">
      <span class="wb-muted">本次提交内容</span>
      <pre>{{ preview }}</pre>
    </div>

    <p v-if="error" class="l3-action-dialog__error">{{ error }}</p>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button :loading="busy" type="primary" @click="emit('confirm')">
        {{ confirmLabel }}
      </el-button>
    </template>
  </el-dialog>
</template>
