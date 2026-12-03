import { computed, reactive, ref } from "vue";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { routingInspectors } from "@/api/flow";
import { routingPlans } from "./api";
import { statusLabel } from "./status";
import {
  ROUTING_FILTER_STATUSES,
  emptySummary,
  type RoutingPlanListItem,
  type RoutingPlanPage,
  type RoutingPlanQuery,
  type RoutingPlanStatus,
  type RoutingPlanSummary
} from "./types";
import { PLAN_MONTH_OPTIONS, planTableEmptyText } from "./config";
export function usePlanList() {
  const filters = reactive<{
    planMonth: number | "";
    routingMan: string;
    routingType: string;
    status: RoutingPlanStatus | "";
    keyword: string;
  }>({
    planMonth: "",
    routingMan: "",
    routingType: "",
    status: "",
    keyword: ""
  });
  const selectedRows = ref<RoutingPlanListItem[]>([]);
  const rows = ref<RoutingPlanListItem[]>([]);
  const page = reactive<RoutingPlanPage>({
    dataList: [],
    pageNo: 1,
    pageSize: 20,
    total: 0,
    pages: 0,
    summary: emptySummary()
  });
  const summary = ref<RoutingPlanSummary>(emptySummary());
  const listView = ref<StateView>(loadingView());
  const loading = ref(false);
  const inspectorOptions = ref<
    {
      label: string;
      value: string;
    }[]
  >([]);
  const inspectorFailed = ref(false);
  let listCtl: AbortController | null = null;
  const monthOptions = PLAN_MONTH_OPTIONS;
  const pills = computed(() => [
    { key: "" as const, label: "全部", count: summary.value.total },
    ...ROUTING_FILTER_STATUSES.map(key => ({
      key,
      label: statusLabel(key),
      count: summary.value[key]
    }))
  ]);
  const countsLine = computed(() => {
    const s = summary.value;
    if (!s.total) return "暂无计划";
    return (
      `${s.total} 个计划 · 草稿 ${s.draft} · 待审批 ${s.pending} · ` +
      `已通过 ${s.approved} · 已生成 ${s.generated} · 已驳回 ${s.rejected}`
    );
  });
  function currentQuery(): RoutingPlanQuery {
    return {
      planMonth: filters.planMonth,
      routingMan: filters.routingMan,
      routingType: filters.routingType,
      status: filters.status,
      keyword: filters.keyword.trim(),
      pageNo: page.pageNo,
      pageSize: page.pageSize
    };
  }
  async function loadList() {
    listCtl?.abort();
    listCtl = new AbortController();
    loading.value = true;
    listView.value = loadingView();
    const outcome = await routingPlans(currentQuery(), listCtl.signal);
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
    summary.value = data.summary;
    page.dataList = data.dataList;
    page.pageNo = data.pageNo;
    page.pageSize = data.pageSize;
    page.total = data.total;
    page.pages = data.pages;
    listView.value = toStateView(outcome, data.dataList.length === 0);
  }
  const tableEmptyText = computed(() => planTableEmptyText(filters));
  async function loadInspectors() {
    const outcome = await routingInspectors();
    if (isFailure(outcome)) {
      inspectorFailed.value = true;
      inspectorOptions.value = [];
      return;
    }
    inspectorFailed.value = false;
    inspectorOptions.value = (outcome.data ?? [])
      .map(r => {
        const rec = (r ?? {}) as Record<string, unknown>;
        const name = String(rec.realName ?? rec.REALNAME ?? "").trim();
        return name ? { label: name, value: name } : null;
      })
      .filter(
        (
          x
        ): x is {
          label: string;
          value: string;
        } => x !== null
      );
  }
  function pickStatus(key: RoutingPlanStatus | "") {
    filters.status = key;
    page.pageNo = 1;
    void loadList();
  }
  function search() {
    page.pageNo = 1;
    void loadList();
  }
  function resetFilters() {
    filters.planMonth = "";
    filters.routingMan = "";
    filters.routingType = "";
    filters.status = "";
    filters.keyword = "";
    page.pageNo = 1;
    void loadList();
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
  function abort() {
    listCtl?.abort();
  }
  return {
    filters,
    rows,
    selectedRows,
    page,
    summary,
    listView,
    loading,
    inspectorOptions,
    inspectorFailed,
    monthOptions,
    pills,
    countsLine,
    tableEmptyText,
    loadList,
    loadInspectors,
    pickStatus,
    search,
    resetFilters,
    onPageChange,
    onSizeChange,
    abort
  };
}
