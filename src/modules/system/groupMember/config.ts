import type { GroupMember, RoleInfo } from "@/api/system";
const TYPE_LABELS: Record<string, string> = {
  U: "人员",
  R: "角色",
  G: "用户组",
  D: "部门"
};
export function memberTypeLabel(type?: string | null): string {
  if (!type) return "未知";
  return TYPE_LABELS[type] ?? `未知（${type}）`;
}
export function memberTypeTag(
  type?: string | null
): "success" | "warning" | "info" | "primary" {
  if (type === "U") return "success";
  if (type === "G") return "warning";
  if (type === "D") return "primary";
  return "info";
}
export function memberKey(row: GroupMember): string {
  return `${row.memberType ?? "?"}:${row.memberId ?? "?"}`;
}
export function groupOptionsFor(
  groups: {
    groupId?: string;
    groupName?: string;
  }[],
  currentGroupId: string
) {
  return groups.filter(
    group => group.groupId && group.groupId !== currentGroupId
  );
}
export function isRoleDisabled(role: RoleInfo): boolean {
  return role.state !== undefined && role.state !== "1";
}
export function roleOptionLabel(role: RoleInfo): string {
  const name = role.roleName ?? role.roleId ?? "";
  return isRoleDisabled(role) ? `${name}（停用）` : name;
}
export const MEMBER_TYPE_FILTERS: Array<{
  label: string;
  value: string;
}> = [
  { label: "全部", value: "" },
  { label: "人员（U）", value: "U" },
  { label: "角色（R）", value: "R" },
  { label: "用户组（G）", value: "G" },
  { label: "部门（D）", value: "D" }
];
export function filterMembersByType(
  members: GroupMember[],
  type: string
): GroupMember[] {
  const t = type?.trim().toUpperCase() ?? "";
  if (!t) return members;
  return members.filter(m => (m.memberType ?? "").toUpperCase() === t);
}
export function memberBatchPayload(
  groupId: string,
  memberType: string,
  memberIds: Array<string | undefined | null>
): {
  groupId: string;
  memberType: string;
  memberIds: string[];
} | null {
  const gid = groupId?.trim() ?? "";
  const type = memberType?.trim().toUpperCase() ?? "";
  if (!gid || !type) return null;
  const ids: string[] = [];
  for (const raw of memberIds ?? []) {
    const id = (raw ?? "").trim();
    if (id && !ids.includes(id)) ids.push(id);
  }
  if (!ids.length) return null;
  return { groupId: gid, memberType: type, memberIds: ids };
}
export function batchAddMessage(added: number, skipped: number): string {
  if (added && skipped)
    return `已加入 ${added} 个，跳过已在组内的 ${skipped} 个`;
  if (added) return `已加入 ${added} 个`;
  if (skipped) return `所选成员都已在组内（跳过 ${skipped} 个）`;
  return "没有可加入的成员";
}
