import { ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { isFailure } from "@/api/adapters/envelope";
import { routingPlanDetail, routingPlanUpdate } from "./api";
import {
  normalizeDetail,
  toUpdateForm,
  type RoutingPlanDetail,
  type RoutingPlanListItem
} from "./types";
import {
  planEditDiff,
  planEditBlockReason,
  planTimeRangeError
} from "./config";
export function usePlanRowEdit(options: { loadList: () => Promise<void> }) {
  const { loadList } = options;
  const editingId = ref("");
  const editDraft = ref<RoutingPlanDetail>(normalizeDetail(null, ""));
  const editOriginal = ref<RoutingPlanDetail>(normalizeDetail(null, ""));
  const editLoadingId = ref("");
  const editBusy = ref(false);
  const isEditing = (id: string): boolean => editingId.value === id;
  async function startEdit(row: RoutingPlanListItem) {
    const blocked = planEditBlockReason(row.status);
    if (blocked) {
      ElMessage.warning(blocked);
      return;
    }
    if (editingId.value && editingId.value !== row.routingPlanId) {
      ElMessage.info("已切换到另一条计划，上一行未保存的改动已放弃");
    }
    editLoadingId.value = row.routingPlanId;
    const outcome = await routingPlanDetail(row.routingPlanId);
    editLoadingId.value = "";
    if (isFailure(outcome)) {
      ElMessage.error(`加载计划失败：${outcome.message}`);
      return;
    }
    const detail = normalizeDetail(outcome.data, row.routingPlanId);
    editOriginal.value = { ...detail };
    Object.assign(editDraft.value, detail);
    editingId.value = row.routingPlanId;
  }
  function cancelEdit() {
    editingId.value = "";
  }
  async function saveEdit(): Promise<boolean> {
    const id = editingId.value;
    if (!id) return false;
    const rangeError = planTimeRangeError(
      editDraft.value.planBeginTimeString,
      editDraft.value.planEndTimeString
    );
    if (rangeError) {
      ElMessage.warning(rangeError);
      return false;
    }
    const changes = planEditDiff(editOriginal.value, editDraft.value);
    if (changes.length === 0) {
      ElMessage.info("没有改动，已退出编辑");
      editingId.value = "";
      return false;
    }
    const payload = toUpdateForm(editDraft.value);
    if (!payload.routingPlanId) {
      ElMessage.warning("缺少计划主键，无法保存");
      return false;
    }
    try {
      await ElMessageBox.confirm(
        `将修改计划 ${payload.routingPlanId}：\n\n` +
          changes.map(c => `  · ${c}`).join("\n") +
          `\n\n保存后计划回到「已申请」状态，` +
          `需再点「提交」进入审批。`,
        "确认修改计划",
        {
          type: "warning",
          confirmButtonText: "确认保存",
          cancelButtonText: "取消"
        }
      );
    } catch {
      return false;
    }
    editBusy.value = true;
    try {
      const outcome = await routingPlanUpdate(payload);
      if (isFailure(outcome)) {
        ElMessage.error(`保存失败：${outcome.message}`);
        return false;
      }
      ElMessage.success(String(outcome.data || "修改成功"));
      editingId.value = "";
      await loadList();
      return true;
    } finally {
      editBusy.value = false;
    }
  }
  return {
    editingId,
    editDraft,
    editLoadingId,
    editBusy,
    isEditing,
    startEdit,
    cancelEdit,
    saveEdit
  };
}
