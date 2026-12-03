import { useUserStoreHook } from "@/store/modules/user";
import { storageLocal, isString, isIncludeAllChildren } from "@pureadmin/utils";
import { clearToken, getToken, setToken } from "@/utils/token";
export type IdentityState = "unknown" | "login-only" | "both-verified";
export interface DataInfo {
  avatar?: string;
  username?: string;
  userId?: string;
  nickname?: string;
  roles?: Array<string>;
  permissions?: Array<string>;
  loggedAt?: number;
  identityState?: IdentityState;
}
export const userKey = "l3-session";
export function getSession(): DataInfo | undefined {
  return storageLocal().getItem<DataInfo>(userKey) ?? undefined;
}
export function setSession(
  info: DataInfo,
  token: string,
  remember = false
): void {
  const payload: DataInfo = { ...info, loggedAt: Date.now() };
  storageLocal().setItem(userKey, payload);
  setToken(token, remember);
  useUserStoreHook().SET_SESSION(payload);
}
export function hasToken(): boolean {
  return getToken() !== undefined;
}
export function clearSession(): void {
  clearToken();
  storageLocal().removeItem(userKey);
  useUserStoreHook().CLEAR_SESSION();
}
export const hasPerms = (value: string | Array<string>): boolean => {
  if (!value) return false;
  const allPerms = "*:*:*";
  const { permissions } = useUserStoreHook();
  if (!permissions || permissions.length === 0) return false;
  if (permissions.length === 1 && permissions[0] === allPerms) return true;
  return isString(value)
    ? permissions.includes(value)
    : isIncludeAllChildren(value, permissions);
};
