import { defineStore } from "pinia";
import { dictOptions } from "@/api/dict";
import { isFailure } from "@/api/adapters/envelope";
import { store } from "../utils";
export const DICT_TYPES = [
  "TASKSTATUS",
  "EVENTLEVEL",
  "EVENTSOURCE",
  "ROUTING_TYPE"
] as const;
export type DictTypeCode = (typeof DICT_TYPES)[number];
const FALLBACK: Record<string, Record<string, string>> = {
  TASKSTATUS: {
    "-4": "未完成",
    "-1": "已拒单",
    "0": "未分配",
    "1": "未执行",
    "2": "已接单",
    "3": "已执行",
    "4": "已完成",
    "5": "已确认"
  },
  EVENTLEVEL: { "1": "普通", "2": "急", "3": "紧急" },
  EVENTSOURCE: {
    "1": "设备报警",
    "2": "漏控信息",
    "3": "客服系统",
    "4": "巡检数据上报"
  },
  ROUTING_TYPE: { R_3: "3天计划", R_7: "周计划" }
};
interface DictState {
  options: Record<string, Record<string, string>>;
  loaded: boolean;
}
export const useDictStore = defineStore("l3-dict", {
  state: (): DictState => ({
    options: {},
    loaded: false
  }),
  getters: {
    optionsOf:
      state =>
      (type: string): Record<string, string> =>
        state.options[type] || FALLBACK[type] || {},
    label:
      state =>
      (type: string, code: string): string => {
        const table = state.options[type] || FALLBACK[type] || {};
        return table[code] ?? code;
      },
    optionsArray:
      state =>
      (
        type: string
      ): Array<{
        value: string;
        label: string;
      }> => {
        const table = state.options[type] || FALLBACK[type] || {};
        return Object.entries(table).map(([value, label]) => ({
          value,
          label
        }));
      }
  },
  actions: {
    async ensureLoaded() {
      if (this.loaded) return;
      await this.reload();
    },
    async reload() {
      const result: Record<string, Record<string, string>> = {};
      await Promise.all(
        DICT_TYPES.map(async type => {
          const outcome = await dictOptions(type);
          result[type] = isFailure(outcome)
            ? FALLBACK[type] || {}
            : outcome.data;
        })
      );
      this.options = result;
      this.loaded = true;
    }
  }
});
export function useDictStoreHook() {
  return useDictStore(store);
}
