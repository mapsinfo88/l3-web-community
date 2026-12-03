import { describe, expect, it } from "vitest";
import type { MonitorAllData, RawDevice, RawWaterCell } from "@/api/monitor";
import type { AlarmSettingRecord } from "@/api/system";
import {
  anchorOf,
  asNumber,
  buildClustered,
  buildHeroes,
  buildOffmap,
  buildOverviewViewModel,
  buildStatusList,
  clusterScreenPoints,
  deviceCoord,
  formatMillis,
  isCategoryRow,
  isSuspect,
  runStateOf,
  staleOf
} from "../overviewViewModel";
const ANCHOR = Date.parse("2016-10-09T15:18:14Z");
const OLD = Date.parse("2016-08-11T08:00:00Z");
const DAY = 86400000;
function dev(
  code: string,
  deviceType: string,
  options: Partial<RawDevice> = {}
): RawDevice {
  return {
    code,
    deviceName: `设备${code}`,
    deviceType,
    lon: "116.20",
    lat: "39.92",
    levels: "1",
    isleaf: "1",
    ...options
  };
}
function well(
  code: string,
  value: number | null,
  valueDate: number | null
): RawWaterCell {
  return {
    code,
    deviceName: `水源井${code}`,
    deviceType: "水源井",
    outPress: value,
    valueDate
  };
}
const PLANTS = [
  dev("c13", "水厂"),
  dev("c24", "水厂"),
  dev("c16", "加压站"),
  dev("c23", "加压站")
];
const POINTS = Array.from({ length: 8 }, (_, i) =>
  dev(`c22${i + 1}`, "监测点")
);
const WELLS = [dev("w1", "水源井"), dev("w2", "水源井"), dev("w3", "水源井")];
const MONITOR_ALL: MonitorAllData = {
  水厂: [
    { code: "c24", outWaterPress: 0.35, valueDate: ANCHOR },
    { code: "c13", outWaterPress: null, valueDate: OLD }
  ],
  加压站: [{ code: "c23", outWaterPress: 1.2, valueDate: ANCHOR }],
  监测点: POINTS.map(point => ({
    code: point.code,
    press: 0.28,
    valueDate: ANCHOR
  }))
};
const SETTINGS: AlarmSettingRecord[] = [
  { alarmCode: "c24", lowerLimit: 1.02, upperLimit: 3.23 }
];
describe("数值与时刻", () => {
  it("null / 空串 / 非数值是 null，0 与字符串 0 都是 0", () => {
    expect(asNumber(null)).toBeNull();
    expect(asNumber(undefined)).toBeNull();
    expect(asNumber("")).toBeNull();
    expect(asNumber("abc")).toBeNull();
    expect(asNumber(0)).toBe(0);
    expect(asNumber("0")).toBe(0);
  });
  it("负值与超界值标疑似脏值，0 与 null 都不是脏值", () => {
    expect(isSuspect(-0.52)).toBe(true);
    expect(isSuspect(301.39)).toBe(true);
    expect(isSuspect(0)).toBe(false);
    expect(isSuspect(null)).toBe(false);
  });
  it("anchor 取接口返回行的最大时刻，没有时刻就是 null", () => {
    expect(anchorOf([{ valueDate: OLD }, { valueDate: ANCHOR }, {}])).toBe(
      ANCHOR
    );
    expect(anchorOf([])).toBeNull();
    expect(anchorOf([{ valueDate: "not-a-date" }])).toBeNull();
  });
  it("早于 anchor 1h 以上才算陈旧；没有 anchor 不判陈旧", () => {
    expect(staleOf(OLD, ANCHOR)).toBe(true);
    expect(staleOf(ANCHOR, ANCHOR)).toBe(false);
    expect(staleOf(ANCHOR - 60 * 60 * 1000, ANCHOR)).toBe(false);
    expect(staleOf(OLD, null)).toBe(false);
  });
  it("坐标越框一律不猜位置", () => {
    expect(deviceCoord(dev("x", "水厂"))).not.toBeNull();
    expect(
      deviceCoord(dev("x", "水厂", { lon: "39.54", lat: "39.92" }))
    ).toBeNull();
    expect(deviceCoord(dev("x", "水厂", { lon: null, lat: null }))).toBeNull();
  });
});
describe("类别行判据（I-10：水厂不可见回归）", () => {
  it("levels=2 但名称≠类型名的真设备（水厂 / 加压站）不算类别行", () => {
    expect(
      isCategoryRow(dev("c10", "水厂", { deviceName: "水厂", levels: "2" }))
    ).toBe(false);
    expect(
      isCategoryRow(
        dev("c16", "加压站", { deviceName: "燕堤加压站", levels: "2" })
      )
    ).toBe(false);
  });
  it("deviceName===deviceType 且类型为水源井 / 监测点才是组节点", () => {
    expect(
      isCategoryRow(dev("c11", "水源井", { deviceName: "水源井", levels: "2" }))
    ).toBe(true);
    expect(
      isCategoryRow(dev("c12", "监测点", { deviceName: "监测点", levels: "2" }))
    ).toBe(true);
  });
  it("真水厂进常显英雄集，组节点不进图", () => {
    const model = buildOverviewViewModel({
      level2: [
        dev("c10", "水厂", { deviceName: "水厂", levels: "2" }),
        dev("c11", "水源井", {
          deviceName: "水源井",
          levels: "2",
          lon: null,
          lat: null
        })
      ],
      subDevices: [],
      wells: [],
      monitorAll: { 水厂: [], 加压站: [], 监测点: [] },
      settings: [],
      settingsKnown: false
    });
    expect(model.heroes.map(hero => hero.code)).toContain("c10");
    expect(model.heroes.map(hero => hero.code)).not.toContain("c11");
  });
});
describe("常显层", () => {
  it("阈值接口 403（settingsKnown=false）不缩小英雄集，阈值写未知", () => {
    const heroes = buildHeroes(
      [...PLANTS, ...POINTS],
      MONITOR_ALL,
      [],
      false,
      ANCHOR
    );
    expect(heroes).toHaveLength(12);
    expect(heroes.every(hero => hero.thresholdKnown === false)).toBe(true);
    expect(heroes.every(hero => hero.threshold === null)).toBe(true);
  });
  it("c16 没有实时行也出标签，值显 null 而不是 0", () => {
    const heroes = buildHeroes(PLANTS, MONITOR_ALL, SETTINGS, true, ANCHOR);
    const c16 = heroes.find(hero => hero.code === "c16");
    expect(c16).toBeDefined();
    expect(c16?.hasReading).toBe(false);
    expect(c16?.value).toBeNull();
    expect(c16?.stale).toBe(false);
  });
  it("类型排序为 水厂 → 加压站 → 监测点，按 code 去重", () => {
    const heroes = buildHeroes(
      [...PLANTS, ...POINTS, dev("c24", "水厂")],
      MONITOR_ALL,
      SETTINGS,
      true,
      ANCHOR
    );
    expect(heroes.map(hero => hero.type)).toEqual([
      ...PLANTS.map(() => "水厂").slice(0, 2),
      ...PLANTS.map(() => "加压站").slice(2, 4),
      ...POINTS.map(() => "监测点")
    ]);
    expect(heroes.filter(hero => hero.code === "c24")).toHaveLength(1);
  });
  it("配了阈值的设备只做标注，不改变入选", () => {
    const heroes = buildHeroes(PLANTS, MONITOR_ALL, SETTINGS, true, ANCHOR);
    const c24 = heroes.find(hero => hero.code === "c24");
    expect(c24?.threshold).toEqual({ lower: 1.02, upper: 3.23 });
    expect(heroes).toHaveLength(4);
  });
  it("I-2：最新一行无值时回退取同 code 更早的有效值，并标 fallback / 陈旧", () => {
    const data: MonitorAllData = {
      水厂: [
        { code: "c24", outWaterPress: null, valueDate: ANCHOR },
        { code: "c24", outWaterPress: 0.42, valueDate: OLD }
      ],
      加压站: [],
      监测点: []
    };
    const heroes = buildHeroes([dev("c24", "水厂")], data, [], false, ANCHOR);
    expect(heroes[0].value).toBe(0.42);
    expect(heroes[0].hasReading).toBe(true);
    expect(heroes[0].fallback).toBe(true);
    expect(heroes[0].stale).toBe(true);
  });
  it("I-2：最新一行就有值时不标 fallback", () => {
    const data: MonitorAllData = {
      水厂: [
        { code: "c24", outWaterPress: 0.51, valueDate: ANCHOR },
        { code: "c24", outWaterPress: 0.42, valueDate: OLD }
      ],
      加压站: [],
      监测点: []
    };
    const heroes = buildHeroes([dev("c24", "水厂")], data, [], false, ANCHOR);
    expect(heroes[0].value).toBe(0.51);
    expect(heroes[0].fallback).toBe(false);
  });
});
describe("聚合 / 散点 / 无坐标", () => {
  it("类别行与无坐标行都不进图", () => {
    const devices = [
      ...WELLS,
      dev("cat", "水源井", {
        deviceName: "水源井",
        levels: "2",
        lon: null,
        lat: null
      }),
      dev("noc", "加氯罐", { lon: null, lat: null })
    ];
    expect(buildClustered(devices, new Set(), [], ANCHOR)).toHaveLength(3);
    const offmap = buildOffmap(devices);
    expect(offmap).toHaveLength(2);
    expect(offmap.find(g => g.type === "水源井")?.count).toBe(1);
    expect(offmap.find(g => g.type === "加氯罐")?.count).toBe(1);
  });
  it("井读数按 code 挂到点，null 不补 0，陈旧标出来", () => {
    const points = buildClustered(
      WELLS,
      new Set(),
      [well("w1", 0.28, ANCHOR), well("w2", null, OLD)],
      ANCHOR
    );
    expect(points.find(p => p.code === "w1")?.value).toBe(0.28);
    expect(points.find(p => p.code === "w1")?.stale).toBe(false);
    expect(points.find(p => p.code === "w2")?.value).toBeNull();
    expect(points.find(p => p.code === "w2")?.stale).toBe(true);
    expect(points.find(p => p.code === "w3")?.value).toBeNull();
  });
  it("屏幕距离聚合是纯函数，高 zoom 散开为单点", () => {
    const pts = [
      { x: 10, y: 10, item: "a" },
      { x: 14, y: 12, item: "b" },
      { x: 400, y: 400, item: "c" }
    ];
    const grouped = clusterScreenPoints(pts, 56, false);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].items).toEqual(["a", "b"]);
    expect(clusterScreenPoints(pts, 56, true)).toHaveLength(3);
    expect(pts[0].item).toBe("a");
  });
});
describe("整机装配", () => {
  it("计数、anchor、stale 全部按返回值算", () => {
    const model = buildOverviewViewModel({
      level2: PLANTS,
      subDevices: [
        ...POINTS,
        ...WELLS,
        dev("cat", "水源井", {
          deviceName: "水源井",
          levels: "2",
          lon: null,
          lat: null
        }),
        dev("noc", "配水泵", { lon: null, lat: null })
      ],
      wells: [well("w1", 0.28, ANCHOR), well("w2", -0.52, OLD)],
      monitorAll: MONITOR_ALL,
      settings: SETTINGS,
      settingsKnown: true
    });
    expect(model.heroes).toHaveLength(12);
    expect(model.clustered).toHaveLength(3);
    expect(model.mapCount).toBe(15);
    expect(model.offmapCount).toBe(1);
    expect(model.anchorMillis).toBe(ANCHOR);
    expect(model.clustered.find(p => p.code === "w2")?.suspect).toBe(true);
    expect(ANCHOR - OLD).toBeGreaterThan(DAY);
  });
  it("没有读数时刻时 anchor 为 null，曲线必须走空态", () => {
    const model = buildOverviewViewModel({
      level2: [],
      subDevices: [],
      wells: [],
      monitorAll: {},
      settings: [],
      settingsKnown: false
    });
    expect(model.anchorMillis).toBeNull();
    expect(model.mapCount).toBe(0);
  });
});
describe("设备运行状态", () => {
  const statusWell = (
    code: string,
    run: unknown,
    fault: unknown,
    date: unknown = null
  ) => ({
    code,
    deviceName: code,
    deviceType: "水源井",
    pumpRunStatus: run,
    failureStatus: fault,
    valueDate: date
  });
  const statusPump = (code: string, run: unknown, fault: unknown) => ({
    code,
    deviceName: code,
    deviceType: "配水泵",
    pumpRunStatus: run,
    failureStatus: fault,
    valueDate: null
  });
  it("故障优先于停止：run=0 且 fault=1 只计故障", () => {
    expect(runStateOf(statusWell("c1", 0, 1))).toBe("fault");
    expect(runStateOf(statusWell("c2", 1, 0))).toBe("run");
    expect(runStateOf(statusWell("c3", 0, 0))).toBe("stop");
    expect(runStateOf(statusWell("c4", null, null))).toBe("unknown");
  });
  it("failureStatus 是 boolean 时同样认（schema 声明 boolean，SQL 直出是 double）", () => {
    expect(runStateOf(statusWell("c1", 0, true))).toBe("fault");
    expect(runStateOf(statusWell("c2", 1, false))).toBe("run");
  });
  it("没有故障测点单独计数，不折叠成「无故障」", () => {
    const { summary } = buildStatusList({
      wells: [
        statusWell("c1", 1, 0),
        statusWell("c2", 1, null),
        statusWell("c3", 0, null)
      ],
      pumps: [],
      parentNameByCode: new Map(),
      anchor: null
    });
    expect(summary.fault).toBe(0);
    expect(summary.noFaultSensor).toBe(2);
    expect(summary.total).toBe(3);
  });
  it("清单顺序：故障 → 停止 → 未知 → 运行（异常永远在最前）", () => {
    const { devices, summary } = buildStatusList({
      wells: [
        statusWell("w1", 1, 0),
        statusWell("w2", 0, 0),
        statusWell("w3", null, null),
        statusWell("w4", 0, 1)
      ],
      pumps: [],
      parentNameByCode: new Map(),
      anchor: null
    });
    expect(devices.map(d => d.state)).toEqual([
      "fault",
      "stop",
      "unknown",
      "run"
    ]);
    expect(summary).toMatchObject({ fault: 1, stop: 1, unknown: 1, run: 1 });
  });
  it("同 code 只出现一次", () => {
    const { devices } = buildStatusList({
      wells: [statusWell("c1", 1, 0), statusWell("c1", 1, 0)],
      pumps: [],
      parentNameByCode: new Map(),
      anchor: null
    });
    expect(devices).toHaveLength(1);
  });
  it("时刻缺失时 valueDate 为 null，不补 now()", () => {
    const { summary, devices } = buildStatusList({
      wells: [statusWell("c1", 1, 0)],
      pumps: [],
      parentNameByCode: new Map(),
      anchor: ANCHOR
    });
    expect(devices[0].valueDate).toBeNull();
    expect(devices[0].stale).toBe(false);
    expect(summary.asOf).toBeNull();
  });
  it("早于 anchor 1 h 的状态标陈旧，asOf 取最大时刻", () => {
    const fresh = new Date(ANCHOR).toISOString();
    const old = new Date(OLD).toISOString();
    const { summary, devices } = buildStatusList({
      wells: [statusWell("c1", 1, 0, old), statusWell("c2", 1, 0, fresh)],
      pumps: [],
      parentNameByCode: new Map(),
      anchor: ANCHOR
    });
    expect(devices.find(d => d.code === "c1")?.stale).toBe(true);
    expect(devices.find(d => d.code === "c2")?.stale).toBe(false);
    expect(summary.asOf).toBe(formatMillis(ANCHOR));
  });
  it("泵带上归属水站名，井不带（井有坐标，能自己定位）", () => {
    const { devices } = buildStatusList({
      wells: [statusWell("c111", 1, 0)],
      pumps: [statusPump("c266", 0, 1)],
      parentNameByCode: new Map([["c266", "杨庄"]]),
      anchor: null
    });
    expect(devices.find(d => d.code === "c266")?.parentName).toBe("杨庄");
    expect(devices.find(d => d.code === "c111")?.parentName).toBe("");
  });
});
describe("井标签与台账真名对应（用户报错位回归）", () => {
  function ledgerWell(code: string, name: string): RawDevice {
    return dev(code, "水源井", { deviceName: name });
  }
  function cell(code: string, fields: Partial<RawWaterCell>): RawWaterCell {
    return {
      code,
      deviceName: "",
      deviceType: "水源井",
      valueDate: ANCHOR,
      ...fields
    };
  }
  it("交错台账顺序下 clustered.name 逐台等于台账 deviceName，不重编号", () => {
    const model = buildOverviewViewModel({
      level2: [],
      subDevices: [
        ledgerWell("c111", "1#"),
        ledgerWell("c210", "0#"),
        ledgerWell("c211", "1#"),
        ledgerWell("c112", "2#")
      ],
      wells: [
        cell("c210", { outPress: 0.35 }),
        cell("c112", { waterLevel: 63.2 })
      ],
      monitorAll: {},
      settings: [],
      settingsKnown: false
    });
    const points = model.clustered.filter(point => point.type === "水源井");
    expect(points.map(point => point.code)).toEqual([
      "c111",
      "c210",
      "c211",
      "c112"
    ]);
    expect(points.map(point => point.name)).toEqual(["1#", "0#", "1#", "2#"]);
  });
  it("标签第二行的字段名跟读数走，与事实卡 fieldLabel 同源", () => {
    const model = buildOverviewViewModel({
      level2: [],
      subDevices: [ledgerWell("c210", "0#"), ledgerWell("c112", "2#")],
      wells: [
        cell("c210", { outPress: 0.35 }),
        cell("c112", { waterLevel: 63.2 })
      ],
      monitorAll: {},
      settings: [],
      settingsKnown: false
    });
    const byCode = new Map(
      model.clustered.map(point => [point.code, point] as const)
    );
    expect(byCode.get("c210")?.fieldLabel).toBe("出水压力");
    expect(byCode.get("c210")?.value).toBe(0.35);
    expect(byCode.get("c112")?.fieldLabel).toBe("水位");
    expect(byCode.get("c112")?.value).toBe(63.2);
  });
});
