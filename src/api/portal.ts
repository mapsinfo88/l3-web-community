import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import type { components } from "@/contracts-gen/portal";
export interface AuthMenuNode {
  code?: string;
  domainCode?: string;
  name?: string;
  menuId?: string;
  parentId?: string;
  url?: string;
  icon?: string;
  type?: string;
  disabled?: boolean;
  orderNo?: number;
  children?: AuthMenuNode[];
}
export async function authMenuList(
  signal?: AbortSignal
): Promise<Outcome<AuthMenuNode[]>> {
  const outcome = await callApi<AuthMenuNode[]>(
    {
      opId: "authBridge.menuList",
      method: "get",
      path: "/auth/menu/list",
      signal
    },
    "array"
  );
  if (isFailure(outcome)) return outcome;
  const list = Array.isArray(outcome.data) ? outcome.data : [];
  return { ...outcome, data: list, noData: list.length === 0 };
}
export type AuthTodoRow = components["schemas"]["AuthTodoRow"];
export async function authTodoList(
  signal?: AbortSignal
): Promise<Outcome<AuthTodoRow[]>> {
  const outcome = await callApi<AuthTodoRow[]>(
    {
      opId: "authBridge.todoList",
      method: "get",
      path: "/auth/todo/list",
      signal
    },
    "array"
  );
  if (isFailure(outcome)) return outcome;
  const list = Array.isArray(outcome.data) ? outcome.data : [];
  return { ...outcome, data: list, noData: list.length === 0 };
}
