import type { MenuNode } from "@/api/system";
import type { MenuTreeNode } from "../permission/config";
export function isTopLevelMenu(node?: MenuNode | null): boolean {
  if (!node) return false;
  const parentId = String(node.parentId ?? "").trim();
  return parentId === "" || parentId === "0" || parentId === "-1";
}
const TOP_LEVEL_RISK =
  "顶级菜单名参与模块写权限判定，删除后该模块的写入口会被锁死。";
export interface MenuDeletePrompt {
  title: string;
  message: string;
  confirmButtonText: string;
  cascade: boolean;
}
export function menuDeletePrompt(
  descendants: number,
  topLevel: boolean
): MenuDeletePrompt {
  const risk = topLevel ? `（${TOP_LEVEL_RISK}）` : "";
  if (descendants > 0) {
    return {
      title: "提示",
      message: `有下级菜单，不能执行删除${risk}；后端支持连 ${descendants} 个下级菜单及其授权一起删，确需这样删请再确认一次。`,
      confirmButtonText: "仍要级联删除",
      cascade: true
    };
  }
  return {
    title: "确认",
    message: `确认删除选中的记录？${risk}`,
    confirmButtonText: "删除",
    cascade: false
  };
}
export const MENU_ROOT_ID = "__menu_root__";
export function isVirtualRoot(menuId?: string | null): boolean {
  return String(menuId ?? "") === MENU_ROOT_ID;
}
export function wrapMenuTreeWithRoot(children: MenuTreeNode[]): MenuTreeNode[] {
  return [
    {
      menuId: MENU_ROOT_ID,
      menuName: "菜单",
      parentId: "",
      type: "1",
      children
    }
  ];
}
export const MENU_LIMITS = {
  menuName: 200,
  url: 500,
  icon: 200,
  description: 2000
} as const;
export interface MenuDraft {
  menuName?: string | null;
  url?: string | null;
  icon?: string | null;
  description?: string | null;
}
export function menuLengthIssue(draft: MenuDraft): string | null {
  const checks: Array<[string, string | null | undefined, number]> = [
    ["菜单名称", draft.menuName, MENU_LIMITS.menuName],
    ["链接", draft.url, MENU_LIMITS.url],
    ["图标", draft.icon, MENU_LIMITS.icon],
    ["备注", draft.description, MENU_LIMITS.description]
  ];
  for (const [label, value, max] of checks) {
    const length = String(value ?? "").trim().length;
    if (length > max) {
      return `${label}最多 ${max} 个字符（当前 ${length} 个）`;
    }
  }
  return null;
}
export function findSiblingDuplicate(
  nodes: MenuNode[],
  parentId: string,
  menuName: string,
  selfId?: string
): MenuNode | null {
  const parent = (parentId || "0").trim() || "0";
  const target = menuName.trim().toLowerCase();
  if (!target) return null;
  for (const node of nodes) {
    if (!node.menuId || node.menuId === selfId) continue;
    const nodeParent = String(node.parentId ?? "").trim() || "0";
    if (nodeParent !== parent) continue;
    if (
      String(node.menuName ?? "")
        .trim()
        .toLowerCase() === target
    ) {
      return node;
    }
  }
  return null;
}
export function filterParentCandidates(list: MenuTreeNode[]): MenuTreeNode[] {
  return list
    .filter(node => String(node.type ?? "") !== "0")
    .map(node => ({
      ...node,
      children: filterParentCandidates(node.children)
    }));
}
export function topLevelRiskWarning(
  current: MenuNode | null,
  next: {
    menuName: string;
    parentId: string;
  }
): string | null {
  if (!current || !isTopLevelMenu(current)) return null;
  const renamed =
    String(current.menuName ?? "").trim() !== next.menuName.trim();
  const movedOut = (next.parentId || "0").trim() !== "0";
  if (!renamed && !movedOut) return null;
  return `「${current.menuName}」是顶级菜单，它的名称参与模块写权限判定（AuthzRules 按名字匹配）。${renamed ? "改名" : "挪到别的上级"}后，该模块的写接口会对所有人返回 403，需要同步修改 AuthzRules 才能恢复。确认继续？`;
}
