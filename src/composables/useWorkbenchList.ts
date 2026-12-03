import { ref, type Ref } from "vue";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
export interface WorkbenchPage<T> {
  dataList: T[];
  total: number;
  pages: number;
}
export const WORKBENCH_PAGE_SIZE = 10;
export const WORKBENCH_PAGE_SIZES = [10, 20, 50, 100];
export interface WorkbenchListOptions<T> {
  fetch: (
    pageNo: number,
    pageSize: number,
    signal: AbortSignal
  ) => Promise<Outcome<WorkbenchPage<T>>>;
  pageSize?: number;
}
export function useWorkbenchList<T>(options: WorkbenchListOptions<T>) {
  const rows = ref<T[]>([]) as Ref<T[]>;
  const total = ref(0);
  const pages = ref(0);
  const pageNo = ref(1);
  const pageSize = ref(options.pageSize ?? WORKBENCH_PAGE_SIZE);
  const loading = ref(false);
  const listView = ref<StateView>(loadingView());
  const checkedRows = ref<T[]>([]) as Ref<T[]>;
  const tableRef = ref<{
    clearSelection: () => void;
  } | null>(null);
  let ctl: AbortController | null = null;
  let seq = 0;
  async function loadList() {
    ctl?.abort();
    ctl = new AbortController();
    const current = ++seq;
    loading.value = true;
    listView.value = loadingView();
    const outcome = await options.fetch(
      pageNo.value,
      pageSize.value,
      ctl.signal
    );
    if (current !== seq) return;
    loading.value = false;
    if (isFailure(outcome)) {
      rows.value = [];
      total.value = 0;
      pages.value = 0;
      listView.value = toStateView(outcome);
      return;
    }
    rows.value = outcome.data.dataList;
    total.value = outcome.data.total;
    pages.value = outcome.data.pages;
    listView.value = toStateView(outcome, outcome.data.dataList.length === 0);
  }
  function search() {
    pageNo.value = 1;
    void loadList();
  }
  function onPageChange(value: number) {
    pageNo.value = value;
    void loadList();
  }
  function onSizeChange(value: number) {
    pageSize.value = value;
    pageNo.value = 1;
    void loadList();
  }
  function onSelectionChange(list: T[]) {
    checkedRows.value = list;
  }
  function clearChecked() {
    checkedRows.value = [];
    tableRef.value?.clearSelection();
  }
  function abort() {
    ctl?.abort();
  }
  return {
    rows,
    total,
    pages,
    pageNo,
    pageSize,
    loading,
    listView,
    checkedRows,
    tableRef,
    loadList,
    search,
    onPageChange,
    onSizeChange,
    onSelectionChange,
    clearChecked,
    abort
  };
}
