import { callApi } from "@/api/adapters/client";
import type { Outcome } from "@/api/adapters/envelope";
export interface DictType {
  paramType: string;
  typeName?: string;
  itemCount?: number;
}
export interface DictItem {
  paramType: string;
  paramCode: string;
  value: string;
  paramDesc?: string;
}
export interface DictWriteResult {
  result: "success" | "fail";
  message?: string;
}
export function dictTypes(signal?: AbortSignal): Promise<Outcome<DictType[]>> {
  return callApi<DictType[]>(
    {
      opId: "system.dict.types",
      method: "get",
      path: "/system/dict/types",
      signal
    },
    "array"
  );
}
export function dictItems(
  paramType: string,
  signal?: AbortSignal
): Promise<Outcome<DictItem[]>> {
  return callApi<DictItem[]>(
    {
      opId: "system.dict.items",
      method: "get",
      path: "/system/dict/items",
      query: { paramType },
      signal
    },
    "array"
  );
}
export function dictOptions(
  paramType: string,
  signal?: AbortSignal
): Promise<Outcome<Record<string, string>>> {
  return callApi<Record<string, string>>(
    {
      opId: "system.dict.options",
      method: "get",
      path: "/system/dict/options",
      query: { paramType },
      signal
    },
    "object"
  );
}
export function dictSave(form: {
  paramType: string;
  paramCode: string;
  value: string;
  paramDesc?: string;
}): Promise<Outcome<DictWriteResult>> {
  return callApi<DictWriteResult>(
    {
      opId: "system.dict.save",
      method: "post",
      path: "/system/dict/save",
      form
    },
    "object"
  );
}
export function dictUpdate(form: {
  paramType: string;
  oldCode: string;
  newCode: string;
  value: string;
  paramDesc?: string;
}): Promise<Outcome<DictWriteResult>> {
  return callApi<DictWriteResult>(
    {
      opId: "system.dict.update",
      method: "post",
      path: "/system/dict/update",
      form
    },
    "object"
  );
}
export function dictDelete(form: {
  paramType: string;
  paramCode: string;
}): Promise<Outcome<DictWriteResult>> {
  return callApi<DictWriteResult>(
    {
      opId: "system.dict.delete",
      method: "post",
      path: "/system/dict/delete",
      form
    },
    "object"
  );
}
