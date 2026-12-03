import { callApi } from "@/api/adapters/client";
import type { Outcome } from "@/api/adapters/envelope";
export interface ConfigItem {
  configKey: string;
  configValue: string;
  configDesc?: string;
  module?: string;
  valueType?: string;
  hot?: number;
  updatedBy?: string;
  updatedAt?: string;
}
export interface ConfigResult {
  result: "success" | "fail";
  message?: string;
}
export function configList(
  signal?: AbortSignal
): Promise<Outcome<ConfigItem[]>> {
  return callApi<ConfigItem[]>(
    {
      opId: "system.config.list",
      method: "get",
      path: "/system/config/list",
      signal
    },
    "array"
  );
}
export function configGet(
  configKey: string,
  signal?: AbortSignal
): Promise<Outcome<ConfigItem>> {
  return callApi<ConfigItem>(
    {
      opId: "system.config.get",
      method: "get",
      path: "/system/config/get",
      query: { configKey },
      signal
    },
    "object"
  );
}
export function configSave(form: {
  configKey: string;
  configValue: string;
}): Promise<Outcome<ConfigResult>> {
  return callApi<ConfigResult>(
    {
      opId: "system.config.save",
      method: "post",
      path: "/system/config/save",
      form
    },
    "object"
  );
}
