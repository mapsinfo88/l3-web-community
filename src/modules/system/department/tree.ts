import type { DeptNode } from "@/api/system";
export interface DeptTreeNode extends DeptNode {
  id: string;
  name: string;
  children?: DeptTreeNode[];
}
export function buildDeptTree(nodes: DeptNode[]): DeptTreeNode[] {
  const list = (Array.isArray(nodes) ? nodes : []).filter(
    (node): node is DeptTreeNode =>
      !!node && typeof node.id === "string" && node.id !== ""
  );
  const byId = new Map<string, DeptTreeNode>();
  for (const node of list) {
    if (!byId.has(node.id)) byId.set(node.id, { ...node });
  }
  const roots: DeptTreeNode[] = [];
  for (const node of byId.values()) {
    const parent =
      node.parentId && node.parentId !== node.id
        ? byId.get(node.parentId)
        : undefined;
    if (!parent) {
      roots.push(node);
      continue;
    }
    (parent.children ??= []).push(node);
  }
  const sort = (items: DeptTreeNode[]) => {
    items.sort((a, b) => Number(a.orderNo ?? 0) - Number(b.orderNo ?? 0));
    for (const item of items) if (item.children) sort(item.children);
  };
  sort(roots);
  return roots;
}
export function deptParentLabel(
  parentId: string | null | undefined,
  nameById: Map<string, string>
): string {
  if (!parentId || parentId === "0") return "—（根）";
  return nameById.get(parentId) ?? parentId;
}
