import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
function detailOutcome<T>(outcome: Outcome<T>): Outcome<T | null> {
  if (isFailure(outcome)) {
    if (outcome.kind === "empty" && outcome.status === 200)
      return { ok: true, data: null, shape: "empty", noData: true };
    return outcome;
  }
  const data = outcome.data;
  if (data === null || data === undefined)
    return { ...outcome, data: null, noData: true };
  return Object.keys(data).length === 0
    ? { ...outcome, data: null, noData: true }
    : outcome;
}
export interface AlarmSettingRecord {
  settingId?: number;
  alarmCode?: string;
  alarmName?: string;
  alarmItem?: string;
  upperLimit?: number;
  lowerLimit?: number;
}
export function alarmSettingList(
  signal?: AbortSignal
): Promise<Outcome<AlarmSettingRecord[]>> {
  return callApi<AlarmSettingRecord[]>(
    {
      opId: "system.alarmSetting.list",
      method: "get",
      path: "/alarmSetting/selectAlarmSettingList",
      signal
    },
    "array"
  );
}
export async function alarmSettingGet(
  alarmSettingId: number,
  signal?: AbortSignal
): Promise<Outcome<AlarmSettingRecord | null>> {
  const outcome = await callApi<AlarmSettingRecord>(
    {
      opId: "system.alarmSetting.get",
      method: "get",
      path: "/alarmSetting/getAlarmSettingById",
      query: { alarmSettingId },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data ?? {};
  const found = Object.keys(data).length > 0;
  return {
    ...outcome,
    data: found ? data : null,
    noData: !found
  };
}
export async function alarmSettingSave(
  form: Record<string, string>
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.alarmSetting.saveOrUpdate",
      method: "post",
      path: "/alarmSetting/saveOrUpdateAlarmSetting",
      form
    },
    "object"
  );
}
export async function alarmSettingDelete(
  settingIdString: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.alarmSetting.delete",
      method: "post",
      path: "/alarmSetting/daleteAlarmSetting",
      query: { settingIdString }
    },
    "object"
  );
}
export interface DeptNode {
  id?: string;
  name?: string;
  parentId?: string | null;
  orderNo?: number | null;
  disabled?: boolean;
}
export interface SystemUser {
  userId?: string;
  username?: string;
  realName?: string;
  phone?: string | null;
  mobile?: string | null;
  email?: string | null;
  sex?: string | null;
  deptId?: string | null;
  disabled?: boolean;
}
export interface SystemUserPage {
  total: number;
  list: SystemUser[];
}
export interface SystemUserQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  userName?: string;
  realName?: string;
  sex?: string;
}
export interface RoleNode {
  roleId?: string;
  roleName?: string;
  permissions?: string[];
}
export interface RoleInfo {
  roleId?: string;
  roleName?: string;
  alias?: string | null;
  description?: string | null;
  state?: string | null;
  orderNo?: number | null;
}
export interface UserProfile {
  userId?: string;
  realName?: string;
  phone?: string | null;
  avatarUrl?: string | null;
}
export function systemDeptTree(
  signal?: AbortSignal
): Promise<Outcome<DeptNode[]>> {
  return callApi<DeptNode[]>(
    {
      opId: "system.dept.tree",
      method: "get",
      path: "/system/dept/tree",
      signal
    },
    "array"
  );
}
export interface DeptDTO {
  id?: string;
  code?: string | null;
  name: string;
  parentId?: string | null;
  orderNo?: number | null;
  description?: string | null;
  deptType?: string | null;
  districtId?: string | null;
  abbreviation?: string | null;
  deptLevel?: number | null;
  disabled?: boolean;
}
export async function systemDeptGet(
  deptId: string,
  signal?: AbortSignal
): Promise<Outcome<DeptDTO | null>> {
  return detailOutcome(
    await callApi<DeptDTO>(
      {
        opId: "system.dept.get",
        method: "get",
        path: "/system/dept/get",
        query: { id: deptId },
        signal
      },
      "object"
    )
  );
}
export function systemDeptSave(
  payload: DeptDTO
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.dept.save",
      method: "post",
      path: "/system/dept/save",
      json: { ...payload }
    },
    "object"
  );
}
export function systemDeptDisable(
  deptId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.dept.disable",
      method: "post",
      path: "/system/dept/disable",
      query: { deptId }
    },
    "object"
  );
}
export function systemDeptDelete(
  deptId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.dept.delete",
      method: "post",
      path: "/system/dept/delete",
      query: { deptId }
    },
    "object"
  );
}
export async function systemUserList(
  query: SystemUserQuery = {},
  signal?: AbortSignal
): Promise<Outcome<SystemUserPage>> {
  const params: Record<string, unknown> = {};
  if (query.page) params.page = query.page;
  if (query.pageSize) params.pageSize = query.pageSize;
  if (query.keyword?.trim()) params.keyword = query.keyword.trim();
  if (query.userName?.trim()) params.userName = query.userName.trim();
  if (query.realName?.trim()) params.realName = query.realName.trim();
  if (query.sex?.trim()) params.sex = query.sex.trim();
  const outcome = await callApi<SystemUserPage>(
    {
      opId: "system.user.list",
      method: "get",
      path: "/system/user/list",
      query: params,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data ?? ({} as SystemUserPage);
  return {
    ...outcome,
    data: {
      total: typeof data.total === "number" ? data.total : 0,
      list: Array.isArray(data.list) ? data.list : []
    }
  };
}
export function systemUserSave(
  payload: SystemUser
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.user.save",
      method: "post",
      path: "/system/user/save",
      json: { ...payload }
    },
    "object"
  );
}
export function systemUserDisable(
  userId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.user.disable",
      method: "post",
      path: "/system/user/disable",
      query: { userId }
    },
    "object"
  );
}
export function systemUserEnable(
  userId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.user.enable",
      method: "post",
      path: "/system/user/enable",
      query: { userId }
    },
    "object"
  );
}
export function systemUserResetPwd(
  userId: string,
  newPassword: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.user.resetPwd",
      method: "post",
      path: "/system/user/resetPwd",
      form: { userId, newPassword }
    },
    "object"
  );
}
export function systemUserUnlock(
  username: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.user.unlock",
      method: "post",
      path: "/system/user/unlock",
      form: { username }
    },
    "object"
  );
}
export function systemUserDelete(
  userId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.user.delete",
      method: "post",
      path: "/system/user/delete",
      query: { userId }
    },
    "object"
  );
}
export function systemRoleTree(
  signal?: AbortSignal
): Promise<Outcome<RoleNode[]>> {
  return callApi<RoleNode[]>(
    {
      opId: "system.role.tree",
      method: "get",
      path: "/system/role/tree",
      signal
    },
    "array"
  );
}
export function systemRoleList(
  signal?: AbortSignal
): Promise<Outcome<RoleInfo[]>> {
  return callApi<RoleInfo[]>(
    {
      opId: "system.role.list",
      method: "get",
      path: "/system/role/list",
      signal
    },
    "array"
  );
}
export async function systemProfileGet(
  signal?: AbortSignal
): Promise<Outcome<UserProfile | null>> {
  const outcome = await callApi<UserProfile>(
    {
      opId: "system.profile.get",
      method: "get",
      path: "/system/profile/get",
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data ?? ({} as UserProfile);
  const found = Object.keys(data).length > 0;
  return { ...outcome, data: found ? data : null, noData: !found };
}
export function systemProfileUpdate(payload: {
  realName?: string;
  phone?: string | null;
}): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.profile.update",
      method: "post",
      path: "/system/profile/update",
      json: { ...payload }
    },
    "object"
  );
}
export function systemProfileChangePwd(payload: {
  userpwdOld: string;
  userpwdNew: string;
  userpwdReal: string;
}): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.profile.changePwd",
      method: "post",
      path: "/system/profile/changePwd",
      json: {
        userpwdOld: payload.userpwdOld,
        userpwdNew: payload.userpwdNew,
        userpwdReal: payload.userpwdReal
      }
    },
    "object"
  );
}
export interface PostNode {
  postId?: string;
  postName?: string;
  deptId?: string | null;
  parentPostId?: string | null;
  orderNo?: number;
  disabled?: boolean;
}
export interface GroupNode {
  groupId?: string;
  groupName?: string;
  groupType?: string | null;
  alias?: string | null;
  orderNo?: number | null;
  disabled?: boolean;
  memberCount?: number;
  menuCount?: number;
}
export interface GroupDTO {
  groupId?: string;
  groupName: string;
  groupType?: string | null;
  alias?: string | null;
  description?: string | null;
  orderNo?: number | null;
  disabled?: boolean;
  memberCount?: number;
  menuCount?: number;
}
export interface GroupMember {
  memberId?: string;
  memberName?: string;
  memberType?: string;
  postName?: string | null;
  deptName?: string | null;
}
export interface MenuNode {
  menuId?: string;
  menuName?: string;
  parentId?: string;
  type?: string | null;
  url?: string | null;
  icon?: string | null;
  orderNo?: number;
  description?: string | null;
  disabled?: boolean;
}
export interface MemberRef {
  groupId: string;
  memberId: string;
  memberType: string;
}
export function systemPostList(
  deptId?: string,
  signal?: AbortSignal
): Promise<Outcome<PostNode[]>> {
  return callApi<PostNode[]>(
    {
      opId: "system.post.list",
      method: "get",
      path: "/system/post/list",
      query: deptId ? { deptId } : undefined,
      signal
    },
    "array"
  );
}
export function systemPostSave(
  payload: PostNode
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.post.save",
      method: "post",
      path: "/system/post/save",
      json: { ...payload }
    },
    "object"
  );
}
export function systemPostDisable(
  postId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.post.disable",
      method: "post",
      path: "/system/post/disable",
      query: { postId }
    },
    "object"
  );
}
export function systemGroupList(
  query: {
    keyword?: string;
    groupType?: string;
  } = {},
  signal?: AbortSignal
): Promise<Outcome<GroupNode[]>> {
  const params: Record<string, string> = {};
  const trimmed = query.keyword?.trim();
  const type = query.groupType?.trim();
  if (trimmed) params.keyword = trimmed;
  if (type) params.groupType = type;
  return callApi<GroupNode[]>(
    {
      opId: "system.group.list",
      method: "get",
      path: "/system/group/list",
      query: Object.keys(params).length ? params : undefined,
      signal
    },
    "array"
  );
}
export async function systemGroupGet(
  groupId: string,
  signal?: AbortSignal
): Promise<Outcome<GroupDTO | null>> {
  return detailOutcome(
    await callApi<GroupDTO>(
      {
        opId: "system.group.get",
        method: "get",
        path: "/system/group/get",
        query: { groupId },
        signal
      },
      "object"
    )
  );
}
export function systemGroupSave(
  payload: GroupDTO
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.save",
      method: "post",
      path: "/system/group/save",
      json: { ...payload }
    },
    "object"
  );
}
export function systemGroupDisable(
  groupId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.disable",
      method: "post",
      path: "/system/group/disable",
      query: { groupId }
    },
    "object"
  );
}
export function systemGroupEnable(
  groupId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.enable",
      method: "post",
      path: "/system/group/enable",
      query: { groupId }
    },
    "object"
  );
}
export function systemGroupDelete(
  groupIds: string[]
): Promise<Outcome<Record<string, unknown>>> {
  const ids = groupIds.map(id => id.trim()).filter(Boolean);
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.delete",
      method: "post",
      path: "/system/group/delete",
      query: { groupIdString: ids.join(",") }
    },
    "object"
  );
}
export function systemGroupMembers(
  groupId: string,
  signal?: AbortSignal
): Promise<Outcome<GroupMember[]>> {
  return callApi<GroupMember[]>(
    {
      opId: "system.group.members",
      method: "get",
      path: "/system/group/members",
      query: { groupId },
      signal
    },
    "array"
  );
}
export function systemGroupMemberAdd(
  payload: MemberRef
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.member.add",
      method: "post",
      path: "/system/group/member/add",
      json: { ...payload }
    },
    "object"
  );
}
export function systemGroupMemberRemove(
  payload: MemberRef
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.member.remove",
      method: "post",
      path: "/system/group/member/remove",
      json: { ...payload }
    },
    "object"
  );
}
export interface MemberBatch {
  groupId: string;
  memberType: string;
  memberIds: string[];
}
export interface BatchAddResult {
  added: number;
  skipped: number;
  members?: GroupMember[];
}
export function systemGroupMemberBatchAdd(
  payload: MemberBatch
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.member.batchAdd",
      method: "post",
      path: "/system/group/member/batchAdd",
      json: { ...payload }
    },
    "object"
  );
}
export function batchFromOutcome(data: unknown): BatchAddResult | undefined {
  if (!data || typeof data !== "object") return undefined;
  const batch = (
    data as {
      batch?: unknown;
    }
  ).batch;
  if (!batch || typeof batch !== "object") return undefined;
  const b = batch as Record<string, unknown>;
  const added = Number(b.added ?? 0);
  const skipped = Number(b.skipped ?? 0);
  if (!Number.isFinite(added) || !Number.isFinite(skipped)) return undefined;
  return {
    added,
    skipped,
    members: Array.isArray(b.members) ? (b.members as GroupMember[]) : undefined
  };
}
export interface GroupUser {
  userId?: string;
  username?: string;
  realName?: string;
  email?: string | null;
  mobile?: string | null;
  phone?: string | null;
  sex?: string | null;
  disabled?: boolean;
}
export interface GroupUserPage {
  total: number;
  list: GroupUser[];
}
export function systemGroupUsers(
  query: {
    groupId: string;
    userName?: string;
    realName?: string;
    sex?: string;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal
): Promise<Outcome<GroupUserPage>> {
  const params: Record<string, string> = { groupId: query.groupId };
  const userName = query.userName?.trim();
  const realName = query.realName?.trim();
  const sex = query.sex?.trim();
  if (userName) params.userName = userName;
  if (realName) params.realName = realName;
  if (sex) params.sex = sex;
  if (query.page && query.page > 1) params.page = String(query.page);
  if (query.pageSize && query.pageSize !== 10) {
    params.pageSize = String(query.pageSize);
  }
  return callApi<GroupUserPage>(
    {
      opId: "system.group.users",
      method: "get",
      path: "/system/group/users",
      query: params,
      signal
    },
    "object"
  );
}
export function systemMenuTree(
  signal?: AbortSignal
): Promise<Outcome<MenuNode[]>> {
  return callApi<MenuNode[]>(
    {
      opId: "system.menu.tree",
      method: "get",
      path: "/system/menu/tree",
      signal
    },
    "array"
  );
}
export function systemMenuGet(
  menuId: string
): Promise<Outcome<MenuNode | null>> {
  return callApi<MenuNode | null>(
    {
      opId: "system.menu.get",
      method: "get",
      path: "/system/menu/get",
      query: { menuId }
    },
    "object"
  );
}
export function systemMenuSave(
  payload: MenuNode
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.menu.save",
      method: "post",
      path: "/system/menu/save",
      json: { ...payload }
    },
    "object"
  );
}
export function systemMenuDelete(
  menuId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.menu.delete",
      method: "post",
      path: "/system/menu/delete",
      query: { menuId }
    },
    "object"
  );
}
export function systemGroupMenus(
  groupId: string,
  signal?: AbortSignal
): Promise<Outcome<string[]>> {
  return callApi<string[]>(
    {
      opId: "system.group.menus",
      method: "get",
      path: "/system/group/menus",
      query: { groupId },
      signal
    },
    "array"
  );
}
export function systemGroupMenusSave(
  groupId: string,
  menuIds: string[]
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.group.menus.save",
      method: "post",
      path: "/system/group/menus/save",
      json: { groupId, menuIds }
    },
    "object"
  );
}
export interface LoginLogRow {
  id: string;
  username: string | null;
  userId: string | null;
  loginTime: string | null;
  ip: string | null;
  userAgent: string | null;
  success: number;
  reason: string | null;
}
export interface OperationLogRow {
  id: string;
  userId: string | null;
  username: string | null;
  operTime: string | null;
  module: string | null;
  action: string | null;
  target: string | null;
  method: string | null;
  uri: string | null;
  ip: string | null;
  result: string | null;
  statusCode: number | null;
  costMs: number | null;
}
export interface OnlineSessionRow {
  id: string;
  userId: string | null;
  username: string | null;
  loginTime: string | null;
  lastSeen: string | null;
  ip: string | null;
  userAgent: string | null;
}
export interface LogPageQuery {
  pageNo?: number;
  pageSize?: number;
  username?: string;
  from?: string;
  to?: string;
}
export interface LogPage<T> {
  total: number;
  list: T[];
}
export function systemLoginLog(
  query: LogPageQuery & {
    success?: number;
  },
  signal?: AbortSignal
): Promise<Outcome<LogPage<LoginLogRow>>> {
  return callApi<LogPage<LoginLogRow>>(
    {
      opId: "system.log.login",
      method: "get",
      path: "/system/log/login",
      query: { ...query },
      signal
    },
    "object"
  );
}
export function systemOperationLog(
  query: LogPageQuery & {
    module?: string;
    action?: string;
  },
  signal?: AbortSignal
): Promise<Outcome<LogPage<OperationLogRow>>> {
  return callApi<LogPage<OperationLogRow>>(
    {
      opId: "system.log.operation",
      method: "get",
      path: "/system/log/operation",
      query: { ...query },
      signal
    },
    "object"
  );
}
export function systemOnlineList(
  username?: string,
  signal?: AbortSignal
): Promise<Outcome<LogPage<OnlineSessionRow>>> {
  return callApi<LogPage<OnlineSessionRow>>(
    {
      opId: "system.online.list",
      method: "get",
      path: "/system/online/list",
      query: username ? { username } : {},
      signal
    },
    "object"
  );
}
export function systemOnlineKick(
  sessionId: string
): Promise<Outcome<Record<string, unknown>>> {
  return callApi<Record<string, unknown>>(
    {
      opId: "system.online.kick",
      method: "post",
      path: "/system/online/kick",
      form: { sessionId }
    },
    "object"
  );
}
