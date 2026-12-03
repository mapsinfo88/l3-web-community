import { defineStore } from "pinia";
import {
  type userType,
  store,
  router,
  resetRouter,
  routerArrays
} from "../utils";
import { doLogin, doLogOut } from "@/api/user";
import { rearmAuthExpired } from "@/api/adapters/authEvents";
import { useMultiTagsStoreHook } from "./multiTags";
import {
  type DataInfo,
  getSession,
  setSession,
  clearSession
} from "@/utils/auth";
export const useUserStore = defineStore("l3-user", {
  state: (): userType => {
    const cached = getSession() ?? {};
    return {
      avatar: cached.avatar ?? "",
      username: cached.username ?? "",
      userId: cached.userId ?? "",
      nickname: cached.nickname ?? "",
      roles: cached.roles ?? [],
      permissions: cached.permissions ?? [],
      identityState: cached.identityState ?? "unknown",
      loggedAt: cached.loggedAt,
      isRemembered: false,
      loginDay: 7
    };
  },
  actions: {
    SET_SESSION(payload: DataInfo) {
      this.avatar = payload.avatar ?? "";
      this.username = payload.username ?? "";
      this.userId = payload.userId ?? "";
      this.nickname = payload.nickname ?? "";
      this.roles = payload.roles ?? [];
      this.permissions = payload.permissions ?? [];
      this.identityState = payload.identityState ?? "unknown";
      this.loggedAt = payload.loggedAt;
    },
    CLEAR_SESSION() {
      this.avatar = "";
      this.username = "";
      this.userId = "";
      this.nickname = "";
      this.roles = [];
      this.permissions = [];
      this.identityState = "unknown";
      this.loggedAt = undefined;
    },
    SET_ISREMEMBERED(bool: boolean) {
      this.isRemembered = bool;
    },
    SET_LOGINDAY(value: number) {
      this.loginDay = Number(value);
    },
    async loginByUsername(
      username: string,
      userpwd: string
    ): Promise<{
      ok: boolean;
      message: string;
    }> {
      const outcome = await doLogin(username, userpwd);
      if (!outcome.ok) {
        return { ok: false, message: outcome.message };
      }
      setSession(
        {
          username: outcome.data.username ?? username,
          userId: outcome.data.userId,
          nickname: outcome.data.username ?? username,
          roles: [],
          permissions: outcome.data.permissions ?? [],
          identityState: outcome.data.identityState
        },
        outcome.data.token,
        this.isRemembered
      );
      rearmAuthExpired();
      return { ok: true, message: outcome.message ?? "" };
    },
    async logOut() {
      await doLogOut().catch(() => undefined);
      this.CLEAR_SESSION();
      clearSession();
      useMultiTagsStoreHook().handleTags("equal", [...routerArrays]);
      resetRouter();
      router.push("/login");
    }
  }
});
export function useUserStoreHook() {
  return useUserStore(store);
}
