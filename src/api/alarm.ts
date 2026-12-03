import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import type { components } from "@/contracts-gen/alarm";
export type RawAlarmRow = components["schemas"]["AlarmInfoRow"];
export async function selectLatestAlarmBatch(
  signal?: AbortSignal
): Promise<Outcome<RawAlarmRow[]>> {
  const outcome = await callApi<RawAlarmRow[]>(
    {
      opId: "alarm.selectAlarmInfoByMaxTime",
      method: "get",
      path: "/alarm/selectAlarmInfoByMaxTime.do",
      signal
    },
    "array"
  );
  if (isFailure(outcome)) return outcome;
  const list = Array.isArray(outcome.data) ? outcome.data : [];
  return { ...outcome, data: list, noData: list.length === 0 };
}
