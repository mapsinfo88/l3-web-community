import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import dayjs from "dayjs";
import {
  MONITOR_TYPES,
  selectAllWells,
  selectDevicesByLevel,
  selectDevicesByParent,
  selectMonitorAll,
  selectPumpsByParent,
  selectSubDevices,
  selectYunYing,
  type MonitorAllData,
  type MonitorType,
  type RawDevice,
  type RawWaterCell,
  type RawYunYing
} from "@/api/monitor";
import { authTodoList, type AuthTodoRow } from "@/api/portal";
import { selectLatestAlarmBatch, type RawAlarmRow } from "@/api/alarm";
import { alarmSettingList, type AlarmSettingRecord } from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import { loadBoundary, loadPipeLines } from "@/shared/gis/layers/layerData";
import type { RawFeatureCollection, RawPipeProperties } from "@/api/gis";
import { YUNYING_REFRESH_MS } from "../yunyingMetrics";
import {
  asText,
  buildOverviewViewModel,
  buildStatusList,
  formatMillis,
  readMillis,
  type RunStatusRow
} from "./overviewViewModel";
import type { AsOf, OverviewViewModel } from "./types";
export type BlockKey =
  | "devices"
  | "wells"
  | "monitor"
  | "yunying"
  | "todo"
  | "alarm"
  | "settings"
  | "boundary"
  | "pipes";
export type BlockState = "loading" | "ready" | "error" | "empty";
export interface BlockView {
  state: BlockState;
  message: string;
}
const BLOCK_KEYS: BlockKey[] = [
  "devices",
  "wells",
  "monitor",
  "yunying",
  "todo",
  "alarm",
  "settings",
  "boundary",
  "pipes"
];
function monitorParams(devices: readonly RawDevice[]): {
  types: MonitorType[];
  codesByType: string[][];
} {
  const allowed: MonitorType[] = [
    MONITOR_TYPES.waterWorks,
    MONITOR_TYPES.compStation,
    MONITOR_TYPES.pressPoint
  ];
  const grouped = new Map<MonitorType, string[]>();
  allowed.forEach(type => grouped.set(type, []));
  for (const device of devices) {
    const name = asText(device?.deviceType);
    const type = allowed.find(item => name.includes(item));
    const code = asText(device?.code);
    if (type && code) grouped.get(type)?.push(code);
  }
  const types = allowed.filter(type => (grouped.get(type)?.length ?? 0) > 0);
  return { types, codesByType: types.map(type => grouped.get(type) ?? []) };
}
export function useOverviewData() {
  const blocks = reactive<Record<BlockKey, BlockView>>(
    Object.fromEntries(
      BLOCK_KEYS.map(key => [key, { state: "loading", message: "" }])
    ) as Record<BlockKey, BlockView>
  );
  const level2 = ref<RawDevice[]>([]);
  const subDevices = ref<RawDevice[]>([]);
  const wells = ref<RawWaterCell[]>([]);
  const monitorAll = ref<MonitorAllData>({});
  const settings = ref<AlarmSettingRecord[]>([]);
  const settingsKnown = ref(false);
  const yunying = ref<RawYunYing | null>(null);
  const todos = ref<AuthTodoRow[]>([]);
  const alarms = ref<RawAlarmRow[]>([]);
  const boundary = ref<RawFeatureCollection<Record<string, unknown>> | null>(
    null
  );
  const pipes = ref<RawFeatureCollection<RawPipeProperties> | null>(null);
  const yunyingRefreshedAt = ref("");
  const yunyingRefreshError = ref("");
  const pumpRows = ref<RunStatusRow[]>([]);
  const pumpParentNames = ref<ReadonlyMap<string, string>>(new Map());
  const model = computed<OverviewViewModel>(() =>
    buildOverviewViewModel({
      level2: level2.value,
      subDevices: subDevices.value,
      wells: wells.value,
      monitorAll: monitorAll.value,
      settings: settings.value,
      settingsKnown: settingsKnown.value
    })
  );
  const asOf = computed<AsOf>(() => ({
    reading: formatMillis(model.value.anchorMillis),
    alarm: formatMillis(
      readMillis(
        (
          alarms.value[0] as {
            alarmTime?: unknown;
          }
        )?.alarmTime
      )
    ),
    ops: yunyingRefreshedAt.value || null
  }));
  const statusModel = computed(() =>
    buildStatusList({
      wells: wells.value,
      pumps: pumpRows.value,
      parentNameByCode: pumpParentNames.value,
      anchor: model.value.anchorMillis
    })
  );
  const pipeCount = computed(() => pipes.value?.features?.length ?? 0);
  const controllers = new Set<AbortController>();
  let yunyingTimer: ReturnType<typeof setInterval> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  function signal(): AbortSignal {
    const controller = new AbortController();
    controllers.add(controller);
    return controller.signal;
  }
  function fail(
    outcome:
      | {
          message?: string;
        }
      | unknown,
    fallback: string
  ) {
    const message = (
      outcome as {
        message?: string;
      }
    )?.message;
    return message || fallback;
  }
  function ok(key: BlockKey, count: number, emptyText: string) {
    blocks[key] = {
      state: count === 0 ? "empty" : "ready",
      message: count === 0 ? emptyText : ""
    };
  }
  async function loadDevices() {
    const [lvl, sub] = await Promise.all([
      selectDevicesByLevel(2, signal()),
      selectSubDevices(signal())
    ]);
    if (disposed) return;
    let count = 0;
    if (!isFailure(lvl) && Array.isArray(lvl.data)) {
      level2.value = lvl.data;
      count += lvl.data.length;
    } else
      blocks.devices = { state: "error", message: fail(lvl, "设备台账不可用") };
    if (!isFailure(sub) && Array.isArray(sub.data)) {
      subDevices.value = sub.data;
      count += sub.data.length;
    } else if (count === 0)
      blocks.devices = { state: "error", message: fail(sub, "设备台账不可用") };
    if (count > 0) ok("devices", count, "设备台账为空");
  }
  async function loadWells() {
    const outcome = await selectAllWells(signal());
    if (disposed) return;
    if (isFailure(outcome)) {
      blocks.wells = { state: "error", message: fail(outcome, "井读数不可用") };
      return;
    }
    wells.value = Array.isArray(outcome.data) ? outcome.data : [];
    ok("wells", wells.value.length, "井读数为空");
  }
  async function loadMonitorAll() {
    const devices = [...level2.value, ...subDevices.value];
    const { types, codesByType } = monitorParams(devices);
    if (types.length === 0) {
      blocks.monitor = {
        state: "empty",
        message: "台账里没有水厂 / 加压站 / 监测点，常显值显「—」"
      };
      return;
    }
    const outcome = await selectMonitorAll(types, codesByType, signal());
    if (disposed) return;
    if (isFailure(outcome) || !outcome.data) {
      blocks.monitor = {
        state: "error",
        message: fail(outcome, "常显读数不可用")
      };
      return;
    }
    monitorAll.value = outcome.data;
    ok("monitor", Object.values(outcome.data).flat().length, "常显读数为空");
  }
  async function loadPumpStatus() {
    const stations = level2.value.filter(device => {
      const type = asText(device.deviceType);
      return type === "水站" || type === "加压站";
    });
    if (stations.length === 0) {
      pumpRows.value = [];
      pumpParentNames.value = new Map();
      return;
    }
    const groupOwner = new Map<string, string>();
    await Promise.all(
      stations
        .filter(device => asText(device.deviceType) === "水站")
        .map(async station => {
          const code = asText(station.code);
          if (!code) return;
          const outcome = await selectDevicesByParent("配水泵", code, signal());
          if (isFailure(outcome) || !Array.isArray(outcome.data)) return;
          for (const group of outcome.data) {
            const groupCode = asText(group.code);
            if (groupCode)
              groupOwner.set(groupCode, asText(station.deviceName) || code);
          }
        })
    );
    const tasks: Array<
      Promise<{
        rows: RunStatusRow[];
        owner: string;
      }>
    > = [];
    const collect = (
      promise: ReturnType<typeof selectPumpsByParent>,
      owner: string
    ) =>
      promise.then(outcome => ({
        rows:
          isFailure(outcome) || !Array.isArray(outcome.data)
            ? []
            : (outcome.data as RunStatusRow[]),
        owner
      }));
    for (const [groupCode, owner] of groupOwner)
      tasks.push(
        collect(selectPumpsByParent(groupCode, signal(), "配水泵"), owner)
      );
    for (const station of stations) {
      if (asText(station.deviceType) !== "加压站") continue;
      const code = asText(station.code);
      if (!code) continue;
      tasks.push(
        collect(
          selectPumpsByParent(code, signal(), "加压泵"),
          asText(station.deviceName) || code
        )
      );
    }
    const results = await Promise.all(tasks);
    if (disposed) return;
    const rows: RunStatusRow[] = [];
    const names = new Map<string, string>();
    for (const result of results) {
      for (const row of result.rows) {
        rows.push(row);
        const code = asText(row.code);
        if (code && result.owner) names.set(code, result.owner);
      }
    }
    pumpRows.value = rows;
    pumpParentNames.value = names;
  }
  async function loadYunying(initial = false) {
    if (initial) blocks.yunying.state = "loading";
    const outcome = await selectYunYing(signal());
    if (disposed) return;
    const row =
      !isFailure(outcome) && Array.isArray(outcome.data)
        ? (outcome.data[0] ?? null)
        : null;
    if (row) {
      yunying.value = row;
      yunyingRefreshedAt.value = dayjs().format("HH:mm:ss");
      yunyingRefreshError.value = "";
      blocks.yunying = { state: "ready", message: "" };
    } else if (yunying.value) {
      yunyingRefreshError.value = isFailure(outcome)
        ? fail(outcome, "运营指标刷新失败")
        : "本次刷新存储过程没有返回数据，保留上次读数";
    } else {
      blocks.yunying = {
        state: "error",
        message: fail(outcome, "运营指标不可用")
      };
    }
  }
  async function loadTodo() {
    const outcome = await authTodoList(signal());
    if (disposed) return;
    if (isFailure(outcome)) {
      blocks.todo = {
        state: "error",
        message: fail(outcome, "待办接口不可用")
      };
      return;
    }
    todos.value = Array.isArray(outcome.data) ? outcome.data : [];
    ok(
      "todo",
      todos.value.length,
      "待办接口返回空列表（可能确实没待办，也可能引擎不可达）"
    );
  }
  async function loadAlarm() {
    const outcome = await selectLatestAlarmBatch(signal());
    if (disposed) return;
    if (isFailure(outcome)) {
      blocks.alarm = {
        state: "error",
        message: fail(outcome, "报警接口不可用")
      };
      return;
    }
    alarms.value = Array.isArray(outcome.data) ? outcome.data : [];
    ok("alarm", alarms.value.length, "最新批次没有报警行");
  }
  async function loadSettings() {
    const outcome = await alarmSettingList(signal());
    if (disposed) return;
    if (isFailure(outcome)) {
      settingsKnown.value = false;
      blocks.settings = { state: "error", message: "阈值未知" };
      return;
    }
    settings.value = Array.isArray(outcome.data) ? outcome.data : [];
    settingsKnown.value = true;
    ok("settings", settings.value.length, "没有配置阈值");
  }
  async function loadBoundaryData() {
    const outcome = await loadBoundary("gis/boundary/xianjie.json", signal());
    if (disposed) return;
    if (isFailure(outcome)) {
      blocks.boundary = {
        state: "error",
        message: fail(outcome, "区界不可用")
      };
      return;
    }
    boundary.value = outcome.data;
    ok("boundary", outcome.data?.features?.length ?? 0, "区界为空");
  }
  async function loadPipes() {
    blocks.pipes.state = "loading";
    const outcome = await loadPipeLines(undefined, signal());
    if (disposed) return;
    if (isFailure(outcome)) {
      blocks.pipes = { state: "error", message: fail(outcome, "管网不可用") };
      return;
    }
    pipes.value = outcome.data;
    ok("pipes", outcome.data?.features?.length ?? 0, "管网为空");
  }
  function schedulePipes() {
    const w = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: {
          timeout: number;
        }
      ) => number;
    };
    if (typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(() => void loadPipes(), { timeout: 1200 });
    } else {
      idleTimer = setTimeout(() => void loadPipes(), 300);
    }
  }
  function onVisibility() {
    if (document.hidden) return;
    void loadYunying();
  }
  async function refresh() {
    await loadDevices();
    await Promise.all([
      loadWells(),
      loadMonitorAll(),
      loadPumpStatus(),
      loadTodo(),
      loadAlarm()
    ]);
    void loadYunying();
  }
  onMounted(() => {
    void (async () => {
      const primary = Promise.all([
        loadDevices(),
        loadWells(),
        loadBoundaryData(),
        loadYunying(true),
        loadTodo(),
        loadAlarm(),
        loadSettings()
      ]);
      void primary.then(() => {
        if (!disposed) {
          void loadMonitorAll();
          void loadPumpStatus();
        }
      });
      await primary;
      if (!disposed) schedulePipes();
    })();
    yunyingTimer = setInterval(() => {
      if (!document.hidden) void loadYunying();
    }, YUNYING_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisibility);
  });
  onBeforeUnmount(() => dispose());
  function dispose() {
    if (disposed) return;
    disposed = true;
    controllers.forEach(controller => controller.abort());
    controllers.clear();
    if (yunyingTimer) clearInterval(yunyingTimer);
    if (idleTimer) clearTimeout(idleTimer);
    document.removeEventListener("visibilitychange", onVisibility);
  }
  return {
    blocks,
    model,
    statusModel,
    wells,
    todos,
    alarms,
    yunying,
    asOf,
    boundary,
    pipes,
    pipeCount,
    yunyingRefreshedAt,
    yunyingRefreshError,
    refresh,
    dispose
  };
}
