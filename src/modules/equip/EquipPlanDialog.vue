<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AreaMapDialog from "@/shared/gis/scope/AreaMapDialog.vue";
import { scopeSummary } from "@/shared/gis/scope/scope";
import IconLocation from "~icons/ri/map-pin-2-line";
import { MONTH_OPTIONS, equipScopeLabels } from "./config";
import { emptyEquipPlanDraft, type EquipPlanDraft } from "./actions";
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    mode: "create" | "edit";
    initial?: EquipPlanDraft | null;
    errors?: string[];
    busy: boolean;
  }>(),
  { initial: null, errors: () => [] }
);
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  submit: [draft: EquipPlanDraft];
}>();
const draft = reactive<EquipPlanDraft>(emptyEquipPlanDraft());
const mapVisible = ref(false);
const title = computed(() =>
  props.mode === "edit" ? "修改设施维护计划" : "添加设施维护计划"
);
const scopeText = computed(() => scopeSummary(draft.mapScope));
watch(
  () => props.modelValue,
  visible => {
    if (!visible) return;
    Object.assign(draft, props.initial ?? emptyEquipPlanDraft());
  }
);
function applyMap(payload: {
  area: string;
  line: string;
  mapScopeJson: string;
}) {
  if (payload.area) draft.equipArea = payload.area;
  if (payload.line) draft.equipLine = payload.line;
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
    :title="title"
    destroy-on-close
    width="680px"
    @update:model-value="(value: boolean) => emit('update:modelValue', value)"
  >
    <el-form label-width="112px">
      <el-form-item label="计划安排人员" required>
        <el-input
          v-model="draft.planMan"
          maxlength="50"
          placeholder="填写计划安排人员姓名"
        />
      </el-form-item>
      <el-form-item label="月份" required>
        <el-select
          v-model="draft.planMonth"
          placeholder="选择月份"
          style="width: 160px"
        >
          <el-option
            v-for="m in MONTH_OPTIONS"
            :key="m.value"
            :label="m.label"
            :value="m.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="计划开始时间">
        <el-date-picker
          v-model="draft.planBeginTimeString"
          placeholder="yyyy-MM-dd"
          style="width: 200px"
          type="date"
          value-format="YYYY-MM-DD"
        />
      </el-form-item>
      <el-form-item label="计划结束时间">
        <el-date-picker
          v-model="draft.planEndTimeString"
          placeholder="yyyy-MM-dd"
          style="width: 200px"
          type="date"
          value-format="YYYY-MM-DD"
        />
      </el-form-item>
      <el-form-item label="养护设施">
        <el-input
          v-model="draft.equipContent"
          :rows="2"
          maxlength="200"
          placeholder="如：闸门启闭机构润滑、阀门井排水"
          type="textarea"
        />
      </el-form-item>
      <el-form-item label="设施数量">
        <el-input
          v-model="draft.equipCount"
          maxlength="20"
          placeholder="如：6"
          style="width: 160px"
        />
      </el-form-item>
      <el-form-item label="养护区域 / 线路">
        <div class="equip-plan__area">
          <el-input
            v-model="draft.equipArea"
            :placeholder="equipScopeLabels.areaPlaceholder"
          />
          <el-input
            v-model="draft.equipLine"
            :placeholder="equipScopeLabels.linePlaceholder"
          />
          <el-button :icon="IconLocation" @click="mapVisible = true">
            在地图上标选
          </el-button>
        </div>
        <p class="equip-plan__scope">
          <span>地图范围：{{ scopeText || "未标选" }}</span>
          <el-button
            v-if="draft.mapScope"
            link
            size="small"
            type="info"
            @click="draft.mapScope = ''"
            >清除范围</el-button
          >
        </p>
      </el-form-item>
    </el-form>

    <el-alert
      v-if="errors.length"
      :closable="false"
      class="equip-plan__errors"
      type="error"
    >
      <p v-for="e in errors" :key="e">{{ e }}</p>
    </el-alert>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button :loading="busy" type="primary" @click="submit">
        确定生成
      </el-button>
    </template>

    <AreaMapDialog
      v-model:visible="mapVisible"
      :initial-area="draft.equipArea"
      :initial-line="draft.equipLine"
      :initial-scope="draft.mapScope"
      :labels="equipScopeLabels"
      @save="applyMap"
    />
  </el-dialog>
</template>

<style scoped lang="scss">
.equip-plan {
  &__area {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    width: 100%;
  }

  &__scope {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: 6px 0 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  &__errors {
    margin-top: 8px;
  }
}
</style>
