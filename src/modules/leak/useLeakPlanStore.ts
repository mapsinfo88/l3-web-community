import { defineStore } from "pinia";
import type { LeakPlanStatus } from "./types";
import type { WorkbenchMode } from "./status";
export type LeakWorkbenchMode = WorkbenchMode;
export const MODE_TITLE: Record<LeakWorkbenchMode, string> = {
  plan: "测漏计划",
  approve: "测漏审批",
  task: "测漏任务"
};
export interface LeakPlanFilterState {
  planMonth: number | "";
  deptId: string;
  userId: string;
  status: LeakPlanStatus | "";
  keyword: string;
  planMan: string;
}
const emptyFilters = (): LeakPlanFilterState => ({
  planMonth: "",
  deptId: "",
  userId: "",
  status: "",
  keyword: "",
  planMan: ""
});
export const MODE_DEFAULT_STATUS: Record<
  LeakWorkbenchMode,
  LeakPlanStatus | ""
> = {
  plan: "",
  approve: "pending",
  task: "generated"
};
export const useLeakPlanStore = defineStore("l3-leak-workbench", {
  state: () => ({
    mode: "plan" as LeakWorkbenchMode,
    filters: emptyFilters(),
    pageNo: 1,
    pageSize: 20,
    selectedId: ""
  }),
  actions: {
    setMode(mode: LeakWorkbenchMode) {
      this.mode = mode;
      this.filters.status = MODE_DEFAULT_STATUS[mode];
      this.pageNo = 1;
    },
    resetFilters() {
      this.filters = emptyFilters();
      this.filters.status = MODE_DEFAULT_STATUS[this.mode];
      this.pageNo = 1;
    },
    setPage(pageNo: number, pageSize: number) {
      this.pageNo = pageNo < 1 ? 1 : pageNo;
      this.pageSize = pageSize < 1 ? 20 : pageSize;
    },
    select(leakPlanId: string) {
      this.selectedId = leakPlanId;
    }
  }
});
