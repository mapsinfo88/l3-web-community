import type { GroupUser } from "@/api/system";
export function sexLabel(sex?: string | null): string {
  if (sex === null || sex === undefined || sex === "") return "—";
  if (sex === "0") return "男";
  if (sex === "1") return "女";
  return String(sex);
}
export function statusLabel(disabled?: boolean): string {
  if (disabled === true) return "禁用";
  if (disabled === false) return "激活";
  return "—";
}
export const GROUP_USERS_PAGE_SIZES = [10, 15, 20, 30, 50, 100];
export function buildGroupUsersQuery(
  groupId: string,
  filters: {
    userName?: string;
    realName?: string;
    sex?: string;
  },
  page = 1,
  pageSize = 10
): {
  groupId: string;
  userName?: string;
  realName?: string;
  sex?: string;
  page: number;
  pageSize: number;
} {
  const userName = filters.userName?.trim();
  const realName = filters.realName?.trim();
  const sex = filters.sex?.trim();
  return {
    groupId: groupId?.trim() ?? "",
    ...(userName ? { userName } : {}),
    ...(realName ? { realName } : {}),
    ...(sex ? { sex } : {}),
    page: Math.max(1, page),
    pageSize: pageSize > 0 ? pageSize : 10
  };
}
export function groupUsersTitle(groupName?: string | null): string {
  const name = groupName?.trim();
  return name ? `【${name}】用户列表` : "用户列表";
}
export function groupUserKey(row: GroupUser, index: number): string {
  return row.userId || row.username || `row-${index}`;
}
