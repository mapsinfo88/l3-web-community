import type { DeptDTO } from "@/api/system";
import type { DeptTreeNode } from "./tree";
export const ROOT_PARENT_ID = "0";
export const DEPT_GATE = {
  noSelection: "请先选取机构！",
  hasChild: "该部门有下级部门，请先删除下级部门！",
  hasPost: "该部门有下属岗位，请先删除下属岗位！",
  confirm: "确认删除选中的记录？",
  alertTitle: "提示",
  confirmTitle: "确认"
} as const;
export const DRAFT_ID = "__dept_draft__";
export interface DeptFormValues {
  id: string;
  name: string;
  code: string;
  abbreviation: string;
  parentId: string;
  orderNo: string;
  description: string;
  deptType: string;
  districtId: string;
  disabled: boolean;
}
export const EMPTY_DEPT_FORM: DeptFormValues = {
  id: "",
  name: "",
  code: "",
  abbreviation: "",
  parentId: ROOT_PARENT_ID,
  orderNo: "",
  description: "",
  deptType: "",
  districtId: "",
  disabled: false
};
export function formFromDept(detail: DeptDTO): DeptFormValues {
  return {
    id: detail.id ?? "",
    name: detail.name ?? "",
    code: detail.code ?? "",
    abbreviation: detail.abbreviation ?? "",
    parentId: normalizeParentId(detail.parentId),
    orderNo: detail.orderNo === null ? "" : String(detail.orderNo ?? ""),
    description: detail.description ?? "",
    deptType: detail.deptType ?? "",
    districtId: detail.districtId ?? "",
    disabled: detail.disabled === true
  };
}
export function formForCreate(parentId: string): DeptFormValues {
  return {
    ...EMPTY_DEPT_FORM,
    id: "",
    parentId: normalizeParentId(parentId)
  };
}
export function normalizeParentId(parentId: string | null | undefined): string {
  if (!parentId || parentId === "-1") return ROOT_PARENT_ID;
  return parentId;
}
export function validateDeptForm(form: DeptFormValues): string {
  if (!form.name.trim()) return "部门名称不能为空";
  if (form.orderNo.trim() && !Number.isInteger(Number(form.orderNo)))
    return "排序必须是整数（留空则由后端按同级最大值 +1）";
  if (form.id && form.parentId === form.id) return "上级部门不能是部门自身";
  return "";
}
export function buildDeptPayload(form: DeptFormValues): DeptDTO {
  const payload: DeptDTO = {
    name: form.name.trim(),
    parentId: normalizeParentId(form.parentId),
    code: form.code.trim() || null,
    abbreviation: form.abbreviation.trim() || null,
    description: form.description.trim() || null,
    deptType: form.deptType.trim() || null,
    districtId: form.districtId.trim() || null,
    disabled: form.disabled
  };
  if (form.id) payload.id = form.id;
  if (form.orderNo.trim()) payload.orderNo = Number(form.orderNo);
  return payload;
}
export function parentOptions(
  tree: DeptTreeNode[],
  selfId = ""
): {
  value: string;
  label: string;
}[] {
  const walk = (
    nodes: DeptTreeNode[],
    depth: number,
    out: {
      value: string;
      label: string;
    }[]
  ) => {
    for (const node of nodes) {
      if (node.id !== selfId)
        out.push({
          value: node.id,
          label: `${"— ".repeat(depth)}${node.name || node.id}`
        });
      if (node.children?.length) walk(node.children, depth + 1, out);
    }
    return out;
  };
  return [{ value: ROOT_PARENT_ID, label: "—（根）" }, ...walk(tree, 0, [])];
}
export function enabledChildCount(node: DeptTreeNode): number {
  return (node.children ?? []).filter(child => child.disabled !== true).length;
}
export function isDraftRow(id: string): boolean {
  return id === DRAFT_ID;
}
export function attachDraft(
  tree: DeptTreeNode[],
  draft: DeptTreeNode | null
): DeptTreeNode[] {
  if (!draft) return tree;
  if (draft.parentId && draft.parentId !== ROOT_PARENT_ID) {
    const hit = findNode(tree, draft.parentId);
    if (hit) {
      (hit.children ??= []).push(draft);
      return tree;
    }
  }
  tree.push(draft);
  return tree;
}
export function findNode(
  tree: DeptTreeNode[],
  id: string
): DeptTreeNode | undefined {
  for (const node of tree) {
    if (node.id === id) return node;
    const child = node.children?.length
      ? findNode(node.children, id)
      : undefined;
    if (child) return child;
  }
  return undefined;
}
