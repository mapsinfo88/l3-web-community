<script setup lang="ts">
import { ref, watch, onMounted } from "vue";
import FormRenderer from "@/components/FormRenderer/index.vue";
import { metaFormIds, metaFormSchema } from "@/api/metaForm";
import type { FormSchema } from "@/api/metaForm";
const formIds = ref<string[]>([]);
const selected = ref("");
const schema = ref<FormSchema | null>(null);
const values = ref<Record<string, string>>({});
const loading = ref(false);
const message = ref("");
async function loadIds() {
  loading.value = true;
  const out = await metaFormIds();
  loading.value = false;
  if (!out.ok) {
    message.value = `表单清单加载失败：${out.message}`;
    return;
  }
  formIds.value = out.data ?? [];
  if (!selected.value && formIds.value.length) {
    selected.value = formIds.value[0];
  }
  if (!formIds.value.length) {
    message.value = "服务端没有下发任何表单 Schema";
  }
}
async function loadSchema(id: string) {
  if (!id) return;
  loading.value = true;
  message.value = "";
  const out = await metaFormSchema(id);
  loading.value = false;
  if (!out.ok) {
    schema.value = null;
    message.value = `表单 ${id} 不可用：${out.message}`;
    return;
  }
  schema.value = out.data;
  values.value = {};
}
watch(selected, id => void loadSchema(id));
onMounted(() => void loadIds());
</script>

<template>
  <div class="form-preview">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="表单 Schema 只读预览"
      description="字段由服务端下发，本页不硬编码业务字段、不写库。这个页面只验证渲染效果，不能替代现场回填。"
    />

    <div class="form-preview__bar">
      <span>选择表单：</span>
      <el-select
        v-model="selected"
        filterable
        placeholder="请选择"
        style="width: 260px"
      >
        <el-option v-for="id in formIds" :key="id" :label="id" :value="id" />
      </el-select>
      <span v-if="schema" class="form-preview__meta">
        {{ schema.title }} · {{ schema.fields.length }} 个字段
      </span>
    </div>

    <el-alert
      v-if="message"
      type="warning"
      :closable="false"
      show-icon
      :title="message"
    />

    <el-card v-if="schema" v-loading="loading" class="form-preview__card">
      <FormRenderer v-model="values" :schema="schema" />
    </el-card>
    <el-empty v-else-if="!message" description="选择一张表单查看渲染效果" />

    <div v-if="schema" class="form-preview__values">
      <el-collapse>
        <el-collapse-item
          title="当前值（只读回显，验证值收集是否正确）"
          name="1"
        >
          <pre>{{ JSON.stringify(values, null, 2) }}</pre>
        </el-collapse-item>
      </el-collapse>
    </div>
  </div>
</template>

<style scoped>
.form-preview {
  padding: 16px;
}
.form-preview__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 16px 0;
  flex-wrap: wrap;
}
.form-preview__meta {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.form-preview__card {
  max-width: 760px;
}
.form-preview__values {
  max-width: 760px;
  margin-top: 12px;
}
.form-preview__values pre {
  margin: 0;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
