<script setup lang="ts">
import { computed } from "vue";
import type { FormField, FormSchema } from "@/api/metaForm";
const props = defineProps<{
  schema: FormSchema;
  modelValue: Record<string, string>;
  disabled?: boolean;
}>();
const emit = defineEmits<{
  (e: "update:modelValue", value: Record<string, string>): void;
}>();
const values = computed(() => props.modelValue ?? {});
function setValue(key: string, value: string) {
  emit("update:modelValue", { ...values.value, [key]: value });
}
function asArray(key: string): string[] {
  const raw = values.value[key];
  if (!raw) return [];
  return raw
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}
function onMultiChange(key: string, arr: string[]) {
  setValue(key, arr.join(","));
}
function countOf(key: string): number {
  const raw = values.value[key];
  if (!raw) return 0;
  return raw.split(";").filter(s => s.trim()).length;
}
function limitHint(f: FormField): string {
  const min = f.minCount ?? 0;
  const max = f.maxCount ?? 0;
  if (max > 0) return `已选 ${countOf(f.key)} 个，上限 ${max}`;
  return `已选 ${countOf(f.key)} 个，至少 ${min}`;
}
function locationText(key: string): string {
  return values.value[key] || "";
}
</script>

<template>
  <div class="l3-form-renderer">
    <el-form label-position="top" :disabled="disabled">
      <el-form-item
        v-for="field in schema.fields"
        :key="field.key"
        :label="field.label"
        :required="field.required === true"
        :error="undefined"
      >
        <el-input
          v-if="field.type === 'text'"
          :model-value="values[field.key] ?? ''"
          :type="field.multiline ? 'textarea' : 'text'"
          :rows="field.multiline ? 3 : undefined"
          :maxlength="field.maxLength"
          show-word-limit
          :placeholder="field.hint"
          @update:model-value="(v: string) => setValue(field.key, v)"
        />

        <el-input
          v-else-if="field.type === 'number'"
          :model-value="values[field.key] ?? ''"
          :placeholder="field.hint"
          @update:model-value="(v: string) => setValue(field.key, v)"
        >
          <template v-if="field.unit" #append>{{ field.unit }}</template>
        </el-input>

        <el-select
          v-else-if="field.type === 'select'"
          :model-value="values[field.key] ?? ''"
          clearable
          :placeholder="field.hint"
          @update:model-value="(v: string) => setValue(field.key, v ?? '')"
        >
          <el-option
            v-for="opt in field.options ?? []"
            :key="opt.value"
            :value="opt.value"
            :label="opt.label"
          />
        </el-select>

        <el-select
          v-else-if="field.type === 'multiselect'"
          :model-value="asArray(field.key)"
          multiple
          clearable
          :placeholder="field.hint"
          @update:model-value="
            (v: string[]) => onMultiChange(field.key, v ?? [])
          "
        >
          <el-option
            v-for="opt in field.options ?? []"
            :key="opt.value"
            :value="opt.value"
            :label="opt.label"
          />
        </el-select>

        <el-date-picker
          v-else-if="field.type === 'date' || field.type === 'datetime'"
          :model-value="values[field.key] ?? ''"
          :type="field.type === 'date' ? 'date' : 'datetime'"
          value-format="YYYY-MM-DD HH:mm:ss"
          :placeholder="field.hint"
          @update:model-value="(v: string) => setValue(field.key, v ?? '')"
        />

        <el-switch
          v-else-if="field.type === 'switch'"
          :model-value="values[field.key] === '1'"
          @update:model-value="
            (v: boolean) => setValue(field.key, v ? '1' : '0')
          "
        />

        <div
          v-else-if="field.type === 'photo' || field.type === 'video'"
          class="media"
        >
          <span>{{ limitHint(field) }}</span>
        </div>

        <div v-else-if="field.type === 'location'" class="location">
          <span>{{ locationText(field.key) || "未取点" }}</span>
          <span v-if="field.autoFillFromGps" class="hint"
            >进入页面自动取 GPS</span
          >
        </div>

        <template v-if="field.hint && field.type !== 'location'" #label>
          <span>{{ field.label }}</span>
          <span class="hint">{{ field.hint }}</span>
        </template>
      </el-form-item>
    </el-form>

    <div v-if="schema.fields.length === 0" class="empty">该表单还没有字段</div>
  </div>
</template>

<style scoped>
.l3-form-renderer {
  width: 100%;
}
.hint {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.media,
.location {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.empty {
  padding: 16px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
</style>
