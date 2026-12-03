import type { FailureKind, Outcome } from "./envelope";
import { isFailure } from "./envelope";
export type UiState =
  | "loading"
  | "ready"
  | "empty"
  | "error"
  | "denied"
  | "auth"
  | "canceled";
export interface StateView {
  state: UiState;
  message: string;
  kind?: FailureKind;
  retryable: boolean;
}
export const EMPTY_TEXT = "暂无数据";
export const AUTH_TEXT = "登录状态已失效，请重新登录后再继续操作。";
export const DENIED_TEXT = "当前账号无权访问该数据。";
/** 数据源缺表/缺数据是可重试的：补上数据后重进页面即可，不算权限或登录问题 */
const RETRYABLE: FailureKind[] = [
  "network",
  "http",
  "parse",
  "business",
  "datastore"
];
export function toStateView<T>(
  outcome: Outcome<T>,
  isEmpty = false
): StateView {
  if (isFailure(outcome)) {
    const kind = outcome.kind;
    if (kind === "auth")
      return { state: "auth", message: AUTH_TEXT, kind, retryable: false };
    if (kind === "permission")
      return { state: "denied", message: DENIED_TEXT, kind, retryable: false };
    if (kind === "canceled")
      return { state: "canceled", message: "", kind, retryable: false };
    return {
      state: "error",
      message: outcome.message || "请求未能完成",
      kind,
      retryable: RETRYABLE.includes(kind)
    };
  }
  if (outcome.noData || isEmpty)
    return { state: "empty", message: EMPTY_TEXT, retryable: true };
  return { state: "ready", message: outcome.message ?? "", retryable: false };
}
export const loadingView = (): StateView => ({
  state: "loading",
  message: "",
  retryable: false
});
