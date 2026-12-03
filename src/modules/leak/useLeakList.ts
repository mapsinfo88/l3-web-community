import { computed, reactive, ref } from "vue";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { leakPlans } from "./api";
import { statusLabel } from "./status";
import { LEAK_BADGE_KEYS, LEAK_MONTH_OPTIONS } from "./config";
import { useLeakPlanStore } from "./useLeakPlanStore";
import {
  LEAK_PLAN_STATUSES,
  type LeakPlanListItem,
  type LeakPlanPage,
  type LeakPlanQuery
} from "./types";
export function useLeakList() {
  const store = useLeakPlanStore();
  const rows = ref<LeakPlanListItem[]>([]);
  const page = reactive<LeakPlanPage>({
    dataList: [],
    pageNo: 1,
    pageSize: 20,
    total: 0,
    pages: 0
  });
  const listView = ref<StateView>(loadingView());
  const loading = ref(false);
  const checkedRows = ref<LeakPlanListItem[]>([]);
  const tableRef = ref<{
    clearSelection: () => void;
  } | null>(null);
  let listCtl: AbortController | null = null;
  const monthOptions = LEAK_MONTH_OPTIONS;
  const statusOptions = LEAK_PLAN_STATUSES.filter(s => s !== "unknown");
  const badges = computed(() =>
    LEAK_BADGE_KEYS.map(key => ({
      key,
      label: statusLabel(key),
      count: rows.value.filter(r => r.status === key).length
    }))
  );
  function currentQuery(): LeakPlanQuery {
    return {
      planMonth: store.filters.planMonth,
      deptId: store.filters.deptId.trim(),
      userId: store.filters.userId.trim(),
      status: store.filters.status,
      keyword: store.filters.keyword.trim(),
      planMan: store.filters.planMan.trim(),
      pageNo: page.pageNo,
      pageSize: page.pageSize
    };
  }
  async function loadList() {
    listCtl?.abort();
    listCtl = new AbortController();
    loading.value = true;
    listView.value = loadingView();
    const outcome = await leakPlans(currentQuery(), listCtl.signal);
    loading.value = false;
    if (isFailure(outcome)) {
      rows.value = [];
      page.total = 0;
      page.pages = 0;
      listView.value = toStateView(outcome);
      return;
    }
    const data = outcome.data;
    rows.value = data.dataList;
    Object.assign(page, data);
    store.setPage(page.pageNo, page.pageSize);
    listView.value = toStateView(outcome, data.dataList.length === 0);
  }
  function search() {
    page.pageNo = 1;
    void loadList();
  }
  function resetFilters() {
    store.resetFilters();
    search();
  }
  function onPageChange(value: number) {
    page.pageNo = value;
    void loadList();
  }
  function onSizeChange(value: number) {
    page.pageSize = value;
    page.pageNo = 1;
    void loadList();
  }
  function onSelectionChange(list: LeakPlanListItem[]) {
    checkedRows.value = list;
  }
  function clearChecked() {
    checkedRows.value = [];
    tableRef.value?.clearSelection();
  }
  function resetPaging() {
    page.pageNo = 1;
  }
  function abort() {
    listCtl?.abort();
  }
  return {
    rows,
    page,
    listView,
    loading,
    checkedRows,
    tableRef,
    monthOptions,
    statusOptions,
    badges,
    loadList,
    search,
    resetFilters,
    onPageChange,
    onSizeChange,
    onSelectionChange,
    clearChecked,
    resetPaging,
    abort
  };
}
