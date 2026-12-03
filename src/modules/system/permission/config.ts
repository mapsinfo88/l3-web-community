import type { MenuNode } from "@/api/system";
export const PERMISSION_GROUP_TYPE = "0";
export function buildPermissionGroupsQuery(keyword: string): {
  keyword: string;
  groupType: string;
} {
  return { keyword: keyword.trim(), groupType: PERMISSION_GROUP_TYPE };
}
export interface MenuTreeNode extends MenuNode {
  children: MenuTreeNode[];
}
export function buildMenuTree(
  nodes: MenuNode[],
  options?: {
    hideDisabled?: boolean;
  }
): MenuTreeNode[] {
  const source =
    options?.hideDisabled === true
      ? nodes.filter(node => !node.disabled)
      : nodes;
  const byId = new Map<string, MenuTreeNode>();
  for (const node of source) {
    if (!node.menuId) continue;
    byId.set(node.menuId, { ...node, children: [] });
  }
  const roots: MenuTreeNode[] = [];
  for (const node of source) {
    if (!node.menuId) continue;
    const current = byId.get(node.menuId) as MenuTreeNode;
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent && parent !== current) parent.children.push(current);
    else roots.push(current);
  }
  sortLevel(roots);
  return roots;
}
function sortLevel(list: MenuTreeNode[]) {
  list.sort(
    (a, b) =>
      (a.orderNo ?? 0) - (b.orderNo ?? 0) ||
      String(a.menuId).localeCompare(String(b.menuId))
  );
  for (const node of list) sortLevel(node.children);
}
export function groupTypeLabel(type?: string | null): string {
  if (!type) return "未标注";
  if (type === "0" || type === "1") return `功能组（${type}）`;
  return `业务班组 · ${type}`;
}
