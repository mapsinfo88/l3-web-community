import type { SystemUser } from "@/api/system";
export interface UserFormValues {
  userId: string;
  username: string;
  realName: string;
  phone: string;
  mobile: string;
  email: string;
  sex: string;
  disabled: boolean;
  deptId: string;
}
export const EMPTY_USER_FORM: UserFormValues = {
  userId: "",
  username: "",
  realName: "",
  phone: "",
  mobile: "",
  email: "",
  sex: "",
  disabled: false,
  deptId: ""
};
export function formFromUser(user: SystemUser): UserFormValues {
  return {
    userId: user.userId ?? "",
    username: user.username ?? "",
    realName: user.realName ?? "",
    phone: user.phone ?? "",
    mobile: user.mobile ?? "",
    email: user.email ?? "",
    sex: user.sex ?? "",
    disabled: user.disabled === true,
    deptId: user.deptId ?? ""
  };
}
export function validateUserForm(form: UserFormValues): string {
  if (!form.username.trim()) return "请填写用户名";
  if (!form.realName.trim()) return "请填写姓名";
  return "";
}
export function buildUserPayload(form: UserFormValues): SystemUser {
  const payload: SystemUser = {
    username: form.username.trim(),
    realName: form.realName.trim(),
    phone: form.phone.trim() || null,
    mobile: form.mobile.trim() || null,
    email: form.email.trim() || null,
    sex: form.sex || null,
    disabled: form.disabled,
    deptId: form.deptId || null
  };
  if (form.userId) payload.userId = form.userId;
  return payload;
}
export function selectionPrompt(count: number, singleOnly: boolean): string {
  if (count === 0) return "请选择一条记录！";
  if (singleOnly && count > 1) return "只能选择一条记录！";
  return "";
}
export const DELETE_CONFIRM = {
  title: "确认",
  message: "确认删除选中的记录？"
} as const;
export function isAdminRow(row: SystemUser): boolean {
  return String(row.username ?? "").trim() === "Administrator";
}
