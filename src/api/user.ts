import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import type { IdentityState } from "@/utils/auth";
export interface LoginData {
  token: string;
  tokenType: string;
  expiresIn?: number;
  username?: string;
  userId?: string;
  permissions: string[];
  identityState: IdentityState;
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function readIdentityState(data: Record<string, unknown>): IdentityState {
  return data.dhccUser ? "both-verified" : "login-only";
}
export async function doLogin(
  username: string,
  userpwd: string,
  signal?: AbortSignal
): Promise<Outcome<LoginData>> {
  const outcome = await callApi<Record<string, unknown>>(
    {
      opId: "authBridge.doLogin",
      method: "post",
      path: "/auth/login/doLogin",
      form: { username, userpwd },
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data ?? {};
  const token = typeof data.token === "string" ? data.token : "";
  if (!token) {
    return {
      ok: false,
      kind: "parse",
      message: "登录响应里没有 token，无法建立凭证",
      shape: outcome.shape,
      status: 0
    };
  }
  const user = isRecord(data.user) ? data.user : undefined;
  const rawPerms = data.permissions;
  const permissions = Array.isArray(rawPerms)
    ? rawPerms.filter((v): v is string => typeof v === "string")
    : [];
  return {
    ...outcome,
    data: {
      token,
      tokenType: typeof data.tokenType === "string" ? data.tokenType : "Bearer",
      expiresIn:
        typeof data.expiresIn === "number" ? data.expiresIn : undefined,
      username: typeof user?.userName === "string" ? user.userName : username,
      userId:
        typeof user?.id === "string"
          ? user.id
          : typeof user?.id === "number"
            ? String(user.id)
            : undefined,
      permissions,
      identityState: readIdentityState(data)
    }
  };
}
export async function doLogOut(signal?: AbortSignal): Promise<Outcome<null>> {
  const outcome = await callApi<null>({
    opId: "authBridge.doLogOut",
    method: "post",
    path: "/auth/login/doLogOut",
    signal
  });
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: null, noData: true };
}
