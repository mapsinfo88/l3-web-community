import type { DeptNode, PostNode } from "@/api/system";
export interface DeptTreeNode extends DeptNode {
  children: DeptTreeNode[];
}
export interface PostFormValues {
  postId: string;
  postName: string;
  deptId: string;
  parentPostId: string;
  orderNo: string;
}
export const EMPTY_POST_FORM: PostFormValues = {
  postId: "",
  postName: "",
  deptId: "",
  parentPostId: "",
  orderNo: ""
};
export function buildDeptTree(nodes: DeptNode[]): DeptTreeNode[] {
  const byId = new Map<string, DeptTreeNode>();
  for (const node of nodes) {
    if (!node.id) continue;
    byId.set(node.id, { ...node, children: [] });
  }
  const roots: DeptTreeNode[] = [];
  for (const node of nodes) {
    if (!node.id) continue;
    const current = byId.get(node.id) as DeptTreeNode;
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent && parent !== current) parent.children.push(current);
    else roots.push(current);
  }
  const sort = (list: DeptTreeNode[]) => {
    list.sort(
      (a, b) =>
        (a.orderNo ?? 0) - (b.orderNo ?? 0) ||
        String(a.id).localeCompare(String(b.id))
    );
    for (const node of list) sort(node.children);
  };
  sort(roots);
  return roots;
}
export function flattenDepts(nodes: DeptTreeNode[]): DeptTreeNode[] {
  return nodes.flatMap(node => [node, ...flattenDepts(node.children)]);
}
export function formFromPost(row: PostNode): PostFormValues {
  return {
    postId: row.postId ?? "",
    postName: row.postName ?? "",
    deptId: row.deptId ?? "",
    parentPostId: row.parentPostId ?? "",
    orderNo:
      row.orderNo === undefined || row.orderNo === null
        ? ""
        : String(row.orderNo)
  };
}
export function validatePostForm(form: PostFormValues): string {
  if (!form.postName.trim()) return "岗位名称不能为空";
  if (!form.deptId) return "必须选择所属部门";
  if (form.orderNo.trim()) {
    const value = Number(form.orderNo);
    if (!Number.isInteger(value)) return "序号必须是整数";
  }
  if (form.parentPostId && form.parentPostId === form.postId)
    return "上级岗位不能是岗位自身";
  return "";
}
export function buildPostPayload(form: PostFormValues): PostNode {
  const payload: PostNode = {
    postName: form.postName.trim(),
    deptId: form.deptId,
    parentPostId: form.parentPostId || null
  };
  if (form.postId) payload.postId = form.postId;
  if (form.orderNo.trim()) payload.orderNo = Number(form.orderNo);
  return payload;
}
