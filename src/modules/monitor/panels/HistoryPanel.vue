<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import dayjs from "dayjs";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  selectAddChlorineSeries,
  selectBigUserHistoryPage,
  selectBigUserSeries,
  selectChlorineTanksByParent,
  selectCompStationSeries,
  selectDevicesByParent,
  selectPumpSeries,
  selectPumpsByParent,
  selectPressPointHistoryPage,
  selectPressPointSeries,
  selectPressureStationSeries,
  selectPressureStationsByParent,
  selectWellHistoryPage,
  selectWellSeries,
  selectWellTwoSeries,
  selectWorksHistoryPage,
  selectWorksSeries,
  selectWorksTwoSeries
} from "@/api/monitor";
import { showNumber } from "../types";
import {
  BIG_USER_CURVE_FIELDS,
  CHLORINE_CURVE_FIELDS,
  PRESS_POINT_CURVE_FIELDS,
  PUMP_CURVE_FIELDS,
  STATION_CURVE_FIELDS,
  WELL_CURVE_FIELDS,
  WORKS_CURVE_FIELDS,
  type CurveField
} from "../config/historyFields";
import TrendChart from "./TrendChart.vue";
import { toChartPoints, type ChartSeries } from "./chartSeries";
defineOptions({ name: "HistoryPanel" });
const props = defineProps<{
  kind:
    | "panorama"
    | "pumpRoom"
    | "chlorine"
    | "pressureStation"
    | "well"
    | "pressPoint"
    | "bigUser";
  code: string;
  initialField?: string;
  initialTargetCode?: string;
}>();
interface CurveTarget {
  code: string;
  name: string;
  fields: CurveField[];
}
const curveRange = ref<[Date, Date]>([
  dayjs().subtract(24, "hour").toDate(),
  dayjs().toDate()
]);
const tableRange = ref<[Date, Date]>([
  dayjs().startOf("day").toDate(),
  dayjs().endOf("day").toDate()
]);
const targets = ref<CurveTarget[]>([]);
const targetCode = ref("");
const fieldIndex = ref(0);
const worksCode = ref("");
const curveSeries = ref<ChartSeries[]>([]);
const curveState = ref<StateView>(loadingView());
const curveLoading = ref(false);
const rows = ref<Record<string, unknown>[]>([]);
const tableState = ref<StateView>(loadingView());
const tableLoading = ref(false);
const pageNo = ref(1);
const pageSize = ref(10);
const total = ref(0);
const hasTable = computed(() =>
  ["panorama", "well", "pressPoint", "bigUser"].includes(props.kind)
);
const currentTarget = computed(
  () => targets.value.find(item => item.code === targetCode.value) ?? null
);
const fieldOptions = computed(() => currentTarget.value?.fields ?? []);
const currentField = computed(
  () => fieldOptions.value[fieldIndex.value] ?? fieldOptions.value[0] ?? null
);
let curveController: AbortController | null = null;
let tableController: AbortController | null = null;
function fmtRange(which: "curve" | "table") {
  const [start, end] = which === "curve" ? curveRange.value : tableRange.value;
  return {
    startTime: dayjs(start).format("YYYY-MM-DD HH:mm:ss"),
    endTime: dayjs(end).format("YYYY-MM-DD HH:mm:ss")
  };
}
async function childCode(deviceType: string, signal: AbortSignal) {
  const outcome = await selectDevicesByParent(deviceType, props.code, signal);
  if (isFailure(outcome) || !Array.isArray(outcome.data)) return "";
  return outcome.data[0]?.code ?? "";
}
function businessEmpty(outcome: { kind: string; message: string }) {
  return outcome.kind === "business";
}
async function runQuery() {
  const target = currentTarget.value;
  const field = currentField.value;
  if (!target || !field) return;
  curveController?.abort();
  const ctl = new AbortController();
  curveController = ctl;
  curveState.value = loadingView();
  curveLoading.value = true;
  curveSeries.value = [];
  const { startTime, endTime } = fmtRange("curve");
  const base = { code: target.code, startTime, endTime };
  if (field.mode === "two") {
    const outcome =
      field.field === "waterLevel,outInstantFlow"
        ? await selectWellTwoSeries(
            { ...base, twoFieldName: "waterLevel,outInstantFlow" },
            ctl.signal
          )
        : await selectWorksTwoSeries(
            { ...base, twoFieldName: "outWaterPress,outInstantFlow" },
            ctl.signal
          );
    if (ctl.signal.aborted) return;
    if (isFailure(outcome)) {
      curveState.value = toStateView(outcome);
    } else {
      curveSeries.value = [
        { name: field.label, points: toChartPoints(outcome.data?.data0) },
        {
          name: field.secondLabel ?? "",
          points: toChartPoints(outcome.data?.data1)
        }
      ];
      curveState.value = { state: "ready", message: "", retryable: false };
    }
  } else if (field.mode === "press") {
    const outcome = await selectPressPointSeries(base, ctl.signal);
    if (ctl.signal.aborted) return;
    if (isFailure(outcome)) {
      curveState.value = toStateView(outcome);
    } else {
      curveSeries.value = [
        { name: field.label, points: toChartPoints(outcome.data?.press) }
      ];
      curveState.value = { state: "ready", message: "", retryable: false };
    }
  } else {
    const single = await loadSingleSeries(
      target,
      field,
      startTime,
      endTime,
      ctl.signal
    );
    if (ctl.signal.aborted) return;
    if (single === null) {
      curveState.value = { state: "ready", message: "", retryable: false };
    } else if (isFailure(single)) {
      curveState.value = businessEmpty(single)
        ? { state: "ready", message: "", retryable: false }
        : toStateView(single);
    } else {
      curveSeries.value = [
        { name: field.label, points: toChartPoints(single.data?.datas) }
      ];
      curveState.value = { state: "ready", message: "", retryable: false };
    }
  }
  curveLoading.value = false;
}
async function loadSingleSeries(
  target: CurveTarget,
  field: CurveField,
  startTime: string,
  endTime: string,
  signal: AbortSignal
) {
  switch (props.kind) {
    case "panorama":
      return selectWorksSeries(
        {
          code: target.code,
          startTime,
          endTime,
          fieldName: field.field,
          paraIndex: field.paraIndex ?? 1
        },
        signal
      );
    case "well":
      return selectWellSeries(
        {
          code: target.code,
          startTime,
          endTime,
          fieldName: field.field as
            | "waterLevel"
            | "outInstantFlow"
            | "outPress"
            | "electricPower"
        },
        signal
      );
    case "bigUser":
      return selectBigUserSeries(
        { bigUserID: target.code, startTime, endTime, fieldName: "flow" },
        signal
      );
    case "pumpRoom":
      return selectPumpSeries(
        {
          code: target.code,
          startTime,
          endTime,
          fieldName: "electricPower",
          paraIndex: 3
        },
        signal
      );
    case "chlorine":
      return selectAddChlorineSeries(
        {
          code: target.code,
          startTime,
          endTime,
          fieldName: field.field as
            | "dosage"
            | "chlorineTankLevel"
            | "outChlorine",
          paraIndex: field.paraIndex ?? 3
        },
        signal
      );
    case "pressureStation":
      return target.name.endsWith("读数")
        ? selectCompStationSeries(
            {
              code: target.code,
              startTime,
              endTime,
              fieldName: field.field as
                | "inWaterPress"
                | "outWaterPress"
                | "totalFlow"
                | "outInstantFlow",
              paraIndex: field.paraIndex ?? 1
            },
            signal
          )
        : selectPressureStationSeries(
            {
              code: target.code,
              startTime,
              endTime,
              fieldName: "electricPower",
              paraIndex: 3
            },
            signal
          );
    default:
      return null;
  }
}
async function loadPage() {
  if (!hasTable.value) return;
  tableController?.abort();
  const ctl = new AbortController();
  tableController = ctl;
  tableState.value = loadingView();
  tableLoading.value = true;
  const { startTime, endTime } = fmtRange("table");
  const page = { pageNo: pageNo.value, PageSize: pageSize.value };
  const outcome =
    props.kind === "panorama"
      ? await selectWorksHistoryPage(
          { code: worksCode.value, startTime, endTime, ...page },
          ctl.signal
        )
      : props.kind === "well"
        ? await selectWellHistoryPage(
            { code: props.code, startTime, endTime, ...page },
            ctl.signal
          )
        : props.kind === "pressPoint"
          ? await selectPressPointHistoryPage(
              { code: props.code, startTime, endTime, ...page },
              ctl.signal
            )
          : await selectBigUserHistoryPage(
              { bigUserID: props.code, startTime, endTime, ...page },
              ctl.signal
            );
  if (ctl.signal.aborted) return;
  const data = isFailure(outcome) ? null : outcome.data;
  rows.value = data?.dataList ?? [];
  total.value = data?.total ?? 0;
  tableState.value = isFailure(outcome)
    ? businessEmpty(outcome)
      ? { state: "ready", message: "", retryable: false }
      : toStateView(outcome)
    : { state: "ready", message: "", retryable: false };
  tableLoading.value = false;
}
function applyPick(list: CurveTarget[]) {
  const wanted = props.initialTargetCode;
  const targetCodeValue =
    wanted && list.some(item => item.code === wanted)
      ? wanted
      : (list[0]?.code ?? "");
  targetCode.value = targetCodeValue;
  const fields = list.find(item => item.code === targetCodeValue)?.fields ?? [];
  const index = fields.findIndex(item => item.field === props.initialField);
  fieldIndex.value = index >= 0 ? index : 0;
}
async function setup() {
  curveController?.abort();
  tableController?.abort();
  curveController = null;
  tableController = null;
  targets.value = [];
  curveSeries.value = [];
  rows.value = [];
  total.value = 0;
  pageNo.value = 1;
  worksCode.value = "";
  curveState.value = loadingView();
  tableState.value = loadingView();
  const ctl = new AbortController();
  const list: CurveTarget[] = [];
  if (props.kind === "panorama") {
    const worksCodeValue = await childCode("水厂", ctl.signal);
    if (ctl.signal.aborted) return;
    if (!worksCodeValue) {
      curveState.value = {
        state: "empty",
        message: "该水厂未配置水厂监测设备，没有历史数据可查。",
        retryable: true
      };
      tableState.value = curveState.value;
      return;
    }
    worksCode.value = worksCodeValue;
    list.push({
      code: worksCodeValue,
      name: "水厂读数",
      fields: WORKS_CURVE_FIELDS
    });
  } else if (props.kind === "well") {
    list.push({ code: props.code, name: "", fields: WELL_CURVE_FIELDS });
  } else if (props.kind === "pressPoint") {
    list.push({ code: props.code, name: "", fields: PRESS_POINT_CURVE_FIELDS });
  } else if (props.kind === "bigUser") {
    list.push({ code: props.code, name: "", fields: BIG_USER_CURVE_FIELDS });
  } else if (props.kind === "pumpRoom") {
    const parentCode = await childCode("配水泵", ctl.signal);
    if (ctl.signal.aborted) return;
    const outcome = parentCode
      ? await selectPumpsByParent(parentCode, ctl.signal)
      : null;
    if (ctl.signal.aborted) return;
    const pumps = outcome && !isFailure(outcome) ? (outcome.data ?? []) : [];
    for (const pump of pumps) {
      if (pump.code)
        list.push({
          code: pump.code,
          name: pump.deviceName || pump.code,
          fields: PUMP_CURVE_FIELDS
        });
    }
  } else if (props.kind === "chlorine") {
    const parentCode = await childCode("加氯罐", ctl.signal);
    if (ctl.signal.aborted) return;
    const outcome = parentCode
      ? await selectChlorineTanksByParent(parentCode, ctl.signal)
      : null;
    if (ctl.signal.aborted) return;
    const tanks = outcome && !isFailure(outcome) ? (outcome.data ?? []) : [];
    for (const tank of tanks) {
      if (tank.code)
        list.push({
          code: tank.code,
          name: tank.deviceName || tank.code,
          fields: CHLORINE_CURVE_FIELDS
        });
    }
  } else {
    const stationCode = await childCode("加压站", ctl.signal);
    if (ctl.signal.aborted) return;
    if (stationCode)
      list.push({
        code: stationCode,
        name: "加压站读数",
        fields: STATION_CURVE_FIELDS
      });
    const outcome = stationCode
      ? await selectPressureStationsByParent(stationCode, ctl.signal)
      : null;
    if (ctl.signal.aborted) return;
    const pumps = outcome && !isFailure(outcome) ? (outcome.data ?? []) : [];
    for (const pump of pumps) {
      if (pump.code)
        list.push({
          code: pump.code,
          name: pump.deviceName || pump.deviceName2 || pump.code,
          fields: PUMP_CURVE_FIELDS
        });
    }
  }
  targets.value = list;
  applyPick(list);
  if (!list.length) {
    curveState.value = {
      state: "empty",
      message: "未找到可查历史的设备。",
      retryable: true
    };
    return;
  }
  await Promise.all([runQuery(), loadPage()]);
}
function rowNumber(row: Record<string, unknown>, key: string) {
  const value = row[key];
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function rowTime(row: Record<string, unknown>) {
  const value = row["valueDate"];
  if (value === null || value === undefined || value === "") return "—";
  const ts = typeof value === "number" ? value : dayjs(String(value)).valueOf();
  return Number.isFinite(ts) ? dayjs(ts).format("YYYY-MM-DD HH:mm:ss") : "—";
}
function rowRunStatus(row: Record<string, unknown>) {
  const n = rowNumber(row, "pumpRunStatus");
  if (n === null) return "—";
  return n !== 0 ? "开" : "关";
}
function rowFaultStatus(row: Record<string, unknown>) {
  const value = row.failureStatus;
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "有" : "无";
  const n = Number(value);
  return Number.isFinite(n) ? (n !== 0 ? "有" : "无") : "—";
}
function rowText(row: Record<string, unknown>, key: string) {
  const value = row[key];
  return value === null || value === undefined || value === ""
    ? "—"
    : String(value);
}
function onTargetChange() {
  fieldIndex.value = 0;
  void runQuery();
}
function onFieldChange() {
  void runQuery();
}
function onTableQuery() {
  pageNo.value = 1;
  void loadPage();
}
function onPageChange(page: number) {
  pageNo.value = page;
  void loadPage();
}
function onSizeChange(size: number) {
  pageSize.value = size;
  pageNo.value = 1;
  void loadPage();
}
watch(
  () => [props.kind, props.code],
  () => void setup(),
  { immediate: true }
);
watch(
  () => [props.initialField, props.initialTargetCode],
  () => {
    if (!targets.value.length) return;
    applyPick(targets.value);
    void runQuery();
  }
);
onBeforeUnmount(() => {
  curveController?.abort();
  tableController?.abort();
});
</script>

<template>
  <div class="monitor-panel">
    <div class="monitor-panel__actions monitor-history-bar">
      <span class="monitor-history-bar__label">曲线区间</span>
      <el-date-picker
        v-model="curveRange"
        type="datetimerange"
        size="default"
        start-placeholder="开始时间"
        end-placeholder="结束时间"
        format="YYYY-MM-DD HH:mm:ss"
        value-format="x"
        :clearable="false"
        aria-label="曲线查询时间范围"
      />
      <el-select
        v-if="targets.length > 1"
        v-model="targetCode"
        style="width: 180px"
        aria-label="选择设备"
        @change="onTargetChange"
      >
        <el-option
          v-for="item in targets"
          :key="item.code"
          :value="item.code"
          :label="item.name"
        />
      </el-select>
      <el-select
        v-if="fieldOptions.length > 1"
        v-model="fieldIndex"
        style="width: 200px"
        aria-label="选择曲线字段"
        @change="onFieldChange"
      >
        <el-option
          v-for="(item, index) in fieldOptions"
          :key="item.field"
          :value="index"
          :label="item.label"
        />
      </el-select>
      <el-button type="primary" :loading="curveLoading" @click="runQuery">
        查询
      </el-button>
    </div>

    <L3State :view="curveState" min-height="240px" @retry="runQuery">
      <TrendChart
        v-if="curveSeries.some(item => item.points.length)"
        :title="`${currentField?.label ?? ''} 曲线`"
        :unit="currentField?.unit ?? ''"
        :series="curveSeries"
      />
      <el-empty v-else description="所选区间没有历史数据，不补空曲线。" />
    </L3State>

    <template v-if="hasTable">
      <h3 class="monitor-panel__section">历史记录</h3>
      <div class="monitor-panel__actions monitor-history-bar">
        <span class="monitor-history-bar__label">记录区间</span>
        <el-date-picker
          v-model="tableRange"
          type="datetimerange"
          size="default"
          start-placeholder="开始时间"
          end-placeholder="结束时间"
          format="YYYY-MM-DD HH:mm:ss"
          value-format="x"
          :clearable="false"
          aria-label="历史记录查询时间范围"
        />
        <el-button type="primary" :loading="tableLoading" @click="onTableQuery">
          查询
        </el-button>
      </div>
      <L3State :view="tableState" min-height="200px" @retry="loadPage">
        <el-table
          v-loading="tableLoading"
          :data="rows"
          size="small"
          border
          empty-text="所选区间没有历史记录"
        >
          <el-table-column
            v-if="kind === 'panorama'"
            label="采集时间"
            min-width="160"
          >
            <template #default="{ row }">{{ rowTime(row) }}</template>
          </el-table-column>
          <template v-else-if="kind === 'well'">
            <el-table-column label="采集时间" min-width="160">
              <template #default="{ row }">{{ rowTime(row) }}</template>
            </el-table-column>
            <el-table-column label="泵运行状态" min-width="100" align="center">
              <template #default="{ row }">{{ rowRunStatus(row) }}</template>
            </el-table-column>
            <el-table-column label="泵故障状态" min-width="100" align="center">
              <template #default="{ row }">{{ rowFaultStatus(row) }}</template>
            </el-table-column>
            <el-table-column label="水位（m）" min-width="100" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "waterLevel"), 2)
              }}</template>
            </el-table-column>
            <el-table-column
              label="出水瞬时流量（m³/h）"
              min-width="150"
              align="right"
            >
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "outInstantFlow"), 1)
              }}</template>
            </el-table-column>
            <el-table-column
              label="出水累计流量（m³）"
              min-width="140"
              align="right"
            >
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "totalFlow"), 1)
              }}</template>
            </el-table-column>
            <el-table-column label="压力（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "outPress"), 3)
              }}</template>
            </el-table-column>
            <el-table-column label="耗电量（W）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "electricPower"), 1)
              }}</template>
            </el-table-column>
          </template>
          <template v-else-if="kind === 'pressPoint'">
            <el-table-column label="采集时间" min-width="160">
              <template #default="{ row }">{{ rowTime(row) }}</template>
            </el-table-column>
            <el-table-column label="压力（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "press"), 3)
              }}</template>
            </el-table-column>
            <el-table-column label="下限（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "lower_Limit"), 3)
              }}</template>
            </el-table-column>
            <el-table-column label="上限（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "upper_Limit"), 3)
              }}</template>
            </el-table-column>
          </template>
          <template v-else>
            <el-table-column label="采集时间" min-width="160">
              <template #default="{ row }">{{ rowTime(row) }}</template>
            </el-table-column>
            <el-table-column label="表编码" min-width="120">
              <template #default="{ row }">{{ rowText(row, "code") }}</template>
            </el-table-column>
            <el-table-column label="安装地址" min-width="160">
              <template #default="{ row }">{{
                rowText(row, "address")
              }}</template>
            </el-table-column>
            <el-table-column label="水表口径" min-width="100">
              <template #default="{ row }">{{
                rowText(row, "meterKJ")
              }}</template>
            </el-table-column>
            <el-table-column label="水表型号" min-width="100">
              <template #default="{ row }">{{
                rowText(row, "meterType")
              }}</template>
            </el-table-column>
            <el-table-column
              label="瞬时流量（m³/h）"
              min-width="130"
              align="right"
            >
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "flow"), 2)
              }}</template>
            </el-table-column>
            <el-table-column
              label="累计流量（m³）"
              min-width="120"
              align="right"
            >
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "totalFlow"), 1)
              }}</template>
            </el-table-column>
            <el-table-column label="压力（MPa）" min-width="110" align="right">
              <template #default="{ row }">{{
                showNumber(rowNumber(row, "press"), 3)
              }}</template>
            </el-table-column>
          </template>
          <el-table-column
            v-if="kind === 'panorama'"
            label="清水池1#（m）"
            min-width="110"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "poolLevel1"), 2)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="清水池2#（m）"
            min-width="110"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "poolLevel2"), 2)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="清水池3#（m）"
            min-width="110"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "poolLevel3"), 2)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="进水累计流量（m³/h）"
            min-width="150"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "inTotalFlow"), 1)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="进水瞬时流量（m³/h）"
            min-width="150"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "inInstantFlow"), 1)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="进水浊度（NTU）"
            min-width="120"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "inTurbidity"), 2)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="出水瞬时流量（m³/h）"
            min-width="150"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "outInstantFlow"), 1)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="配水压力（MPa）"
            min-width="120"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "outWaterPress"), 3)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="出水浊度（NTU）"
            min-width="120"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "outTurbidity"), 2)
            }}</template>
          </el-table-column>
          <el-table-column
            v-if="kind === 'panorama'"
            label="出水余氯（mg/L）"
            min-width="120"
            align="right"
          >
            <template #default="{ row }">{{
              showNumber(rowNumber(row, "outChlorine"), 2)
            }}</template>
          </el-table-column>
        </el-table>
        <el-pagination
          class="monitor-history-page"
          layout="total, sizes, prev, pager, next"
          :total="total"
          :current-page="pageNo"
          :page-size="pageSize"
          :page-sizes="[10, 20, 30, 50, 100]"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </L3State>
    </template>

    <p class="monitor-panel__note">
      曲线区间默认最近 24 小时，记录区间默认当日；空值显示为「—」。
      <template v-if="!hasTable">
        泵房/加氯/加压站只有曲线，没有历史分页表。
      </template>
    </p>
  </div>
</template>

<style scoped lang="scss">
.monitor-history-bar {
  align-items: center;
}

.monitor-history-bar__label {
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.monitor-history-page {
  justify-content: flex-end;
  margin-top: 8px;
}
</style>
