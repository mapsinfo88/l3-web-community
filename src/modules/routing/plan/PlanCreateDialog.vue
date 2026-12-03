<script setup lang="ts">
import { reactive, watch } from "vue";
import {
  ROUTING_TYPES,
  emptyPlanCreateDraft,
  type RoutingPlanCreateDraft
} from "./types";
const props = defineProps<{
  modelValue: boolean;
  errors: string[];
  busy: boolean;
  inspectorOptions: {
    label: string;
    value: string;
  }[];
}>();
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "submit", draft: RoutingPlanCreateDraft): void;
}>();
const draft = reactive<RoutingPlanCreateDraft>(emptyPlanCreateDraft());
watch(
  () => props.modelValue,
  visible => {
    if (visible) Object.assign(draft, emptyPlanCreateDraft());
  }
);
function submit() {
  emit("submit", { ...draft });
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    destroy-on-close
    title="添加巡检计划"
    width="660px"
    class="l3-dialog"
    @update:model-value="(value: boolean) => emit('update:modelValue', value)"
  >
    <el-form label-width="110px" :disabled="busy">
      <el-row :gutter="12">
        <el-col :span="12">
          <el-form-item label="计划巡检人员" required>
            <el-select
              v-model="draft.routingMan"
              filterable
              placeholder="选择巡检人"
              style="width: 100%"
            >
              <el-option
                v-for="p in inspectorOptions"
                :key="p.value"
                :label="p.label"
                :value="p.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="巡检类型" required>
            <el-select
              v-model="draft.routingType"
              placeholder="选择类型"
              style="width: 100%"
            >
              <el-option
                v-for="t in ROUTING_TYPES"
                :key="t.value"
                :label="t.label"
                :value="t.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划开始时间" required>
            <el-date-picker
              v-model="draft.planBeginTimeString"
              placeholder="yyyy-MM-dd"
              style="width: 100%"
              type="date"
              value-format="YYYY-MM-DD"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划结束时间" required>
            <el-date-picker
              v-model="draft.planEndTimeString"
              placeholder="yyyy-MM-dd"
              style="width: 100%"
              type="date"
              value-format="YYYY-MM-DD"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计划安排时间">
            <el-date-picker
              v-model="draft.planCreateTimeString"
              placeholder="缺省今天"
              style="width: 100%"
              type="date"
              value-format="YYYY-MM-DD"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="位置（区域）">
            <el-input v-model="draft.routingArea" placeholder="巡检区域" />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="巡检线路">
            <el-input
              v-model="draft.routingLine"
              placeholder="巡检线路（可空）"
            />
          </el-form-item>
        </el-col>
      </el-row>
      <p v-if="errors.length > 0" class="wb-note wb-note--warn">
        {{ errors.join("；") }}
      </p>
      <p class="wb-note">
        新增后计划为「草稿」，需再走「提交进入审批」；位置可先手工填写。
      </p>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button :loading="busy" type="primary" @click="submit">
        确定生成
      </el-button>
    </template>
  </el-dialog>
</template>
