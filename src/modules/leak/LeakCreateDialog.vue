<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { emptyLeakCreateDraft, type LeakPlanCreateDraft } from "./types";
import { leakScopeLabels, leakScopeSummary } from "./scope";
import AreaMapDialog from "@/shared/gis/scope/AreaMapDialog.vue";
import IconLocation from "~icons/ri/map-pin-2-line";
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    errors: string[];
    busy: boolean;
    monthOptions: number[];
    mode?: "create" | "edit";
    initial?: LeakPlanCreateDraft | null;
  }>(),
  { mode: "create", initial: null }
);
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "submit", draft: LeakPlanCreateDraft): void;
}>();
const draft = reactive<LeakPlanCreateDraft>(emptyLeakCreateDraft());
const mapVisible = ref(false);
const title = computed(() =>
  props.mode === "edit" ? "修改测漏计划" : "添加测漏计划"
);
const scopeText = computed(() => leakScopeSummary(draft.mapScope));
watch(
  () => props.modelValue,
  visible => {
    if (visible) {
      Object.assign(
        draft,
        props.initial ? { ...props.initial } : emptyLeakCreateDraft()
      );
    }
  }
);
function applyMap(payload: {
  area: string;
  line: string;
  mapScopeJson: string;
}) {
  if (payload.area) draft.leakArea = payload.area;
  if (payload.line) draft.leakLine = payload.line;
  draft.mapScope = payload.mapScopeJson;
}
function submit() {
  emit("submit", { ...draft });
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    class="l3-dialog"
    destroy-on-close
    :title="title"
    width="680px"
    @update:model-value="(value: boolean) => emit('update:modelValue', value)"
  >
    <el-form label-width="110px">
      <el-form-item label="计划安排人员" required>
        <el-input
          v-model="draft.planMan"
          maxlength="50"
          placeholder="填写巡检人员姓名"
        />
      </el-form-item>
      <el-form-item label="月份" required>
        <el-select
          v-model="draft.planMonth"
          clearable
          placeholder="选择月份"
          style="width: 160px"
        >
          <el-option
            v-for="m in monthOptions"
            :key="m"
            :label="`${m} 月`"
            :value="m"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="计划开始时间" required>
        <el-date-picker
          v-model="draft.planBeginTimeString"
          placeholder="yyyy-MM-dd"
          style="width: 200px"
          type="date"
          value-format="YYYY-MM-DD"
        />
      </el-form-item>
      <el-form-item label="计划结束时间" required>
        <el-date-picker
          v-model="draft.planEndTimeString"
          placeholder="yyyy-MM-dd"
          style="width: 200px"
          type="date"
          value-format="YYYY-MM-DD"
        />
      </el-form-item>
      <el-form-item label="测漏区域">
        <div class="leak-dialog__area">
          <el-input
            v-model="draft.leakArea"
            maxlength="200"
            placeholder="如：杨庄片区（也可从地图选择）"
          />
          <el-button :icon="IconLocation" @click="mapVisible = true">
            地图选择
          </el-button>
        </div>
      </el-form-item>
      <el-form-item label="测漏线路">
        <el-input
          v-model="draft.leakLine"
          maxlength="200"
          placeholder="如：1 号线（地图选择会同时回填线路点）"
        />
      </el-form-item>
      <el-form-item label="地图范围">
        <div class="leak-dialog__scope">
          <span :class="{ 'leak-dialog__scope--empty': !draft.mapScope }">
            {{ scopeText }}
          </span>
          <el-button link type="primary" @click="mapVisible = true">
            {{ draft.mapScope ? "查看 / 重选" : "去地图选择" }}
          </el-button>
          <el-button
            v-if="draft.mapScope"
            link
            type="danger"
            @click="draft.mapScope = ''"
          >
            清除
          </el-button>
        </div>
      </el-form-item>
      <el-form-item label="测漏对象" required>
        <el-input
          v-model="draft.leakTarget"
          maxlength="200"
          placeholder="测漏对象，如：DN300 主管线"
        />
      </el-form-item>
      <el-form-item label="测漏内容">
        <el-input
          v-model="draft.leakContent"
          :rows="3"
          maxlength="500"
          placeholder="测漏工作内容说明（选填）"
          type="textarea"
        />
      </el-form-item>
    </el-form>

    <p v-if="mode === 'edit'" class="leak-dialog__note">
      修改时留空的项不会被清空；保存后计划回到「已申请」状态。
    </p>
    <p v-if="errors.length > 0" class="leak-dialog__errors">
      <span v-for="e in errors" :key="e">{{ e }}</span>
    </p>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button :loading="busy" type="primary" @click="submit">
        {{ mode === "edit" ? "保存修改" : "确定生成" }}
      </el-button>
    </template>

    <AreaMapDialog
      v-model:visible="mapVisible"
      :labels="leakScopeLabels"
      :initial-area="draft.leakArea"
      :initial-line="draft.leakLine"
      :initial-scope="draft.mapScope"
      @save="applyMap"
    />
  </el-dialog>
</template>

<style scoped lang="scss">
.leak-dialog__area {
  display: flex;
  gap: 8px;
  width: 100%;

  :deep(.el-input) {
    flex: 1;
  }
}

.leak-dialog__scope {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 13px;

  &--empty {
    color: var(--el-text-color-placeholder);
  }
}

.leak-dialog__note {
  margin: 0 0 8px 110px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--el-text-color-secondary);

  code {
    color: var(--el-color-primary);
  }
}

.leak-dialog__errors {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0 0 0 110px;
  color: var(--el-color-danger);
  font-size: 12px;
}
</style>
