import { ElMessageBox } from "element-plus";
import { router } from "@/router";
import { clearSession } from "@/utils/auth";
import { onAuthExpired } from "@/api/adapters/authEvents";
let started = false;
export function startSessionWatch(): void {
  if (started) return;
  started = true;
  onAuthExpired(() => {
    clearSession();
    const current = router.currentRoute.value;
    if (current.path !== "/login") {
      router.replace({
        path: "/login",
        query: { redirect: current.fullPath }
      });
    }
    ElMessageBox.alert(
      "登录状态已失效，请重新登录后再继续操作。",
      "需要重新登录",
      { type: "warning", confirmButtonText: "去登录" }
    ).catch(() => undefined);
  });
}
export function safeRedirect(target: unknown): string | undefined {
  if (typeof target !== "string") return undefined;
  if (!target.startsWith("/") || target.startsWith("//")) return undefined;
  return target;
}
