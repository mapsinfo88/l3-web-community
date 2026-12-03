import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  callApi: vi.fn(),
  downloadFile: vi.fn()
}));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
vi.mock("@/api/adapters/binary", () => ({
  downloadFile: mocks.downloadFile
}));
import {
  currentMonth,
  monthWindow,
  repairMonthDownload,
  repairMonthReport,
  REPAIR_KEYS,
  reportUsers,
  stopWaterMonthDownload,
  stopWaterMonthReport,
  STOP_WATER_KEYS
} from "../dispatchReport";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
import {
  countKeysFor,
  groupsFor,
  monthReportMeta,
  stopWaterGroups,
  summaryItems
} from "@/modules/dispatch/report/config";
const USERS_OP = "dispatch.report.users";
const REPAIR_INFO_OP = "dispatch.report.repairInfo";
const REPAIR_DOWNLOAD_OP = "dispatch.report.repairDownload";
const STOP_WATER_INFO_OP = "dispatch.report.stopWaterInfo";
const STOP_WATER_DOWNLOAD_OP = "dispatch.report.stopWaterDownload";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      const op = item?.get;
      if (op?.operationId === opId) return op;
    }
  }
  return undefined;
}
function contractPath(opId: string): string | undefined {
  for (const doc of contractDocs) {
    for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
      if (item?.get?.operationId === opId) return path;
    }
  }
  return undefined;
}
function contractProperties(opId: string): string[] {
  const schema =
    operation(opId)?.responses?.["200"]?.content?.["application/json"]
      ?.schema ?? {};
  return Object.keys(schema?.properties ?? {});
}
function contractParams(opId: string): string[] {
  return ((operation(opId)?.parameters ?? []) as any[])
    .map(param => param.name)
    .sort();
}
const okObject = (data: unknown) => ({
  ok: true,
  data,
  noData: false
});
beforeEach(() => {
  mocks.callApi.mockReset();
  mocks.downloadFile.mockReset();
});
describe("五条端点钉回契约", () => {
  it("operationId、路径与契约一致", () => {
    expect(contractPath(USERS_OP)).toBe("/vdms/dispatchReport/report/users");
    expect(contractPath(REPAIR_INFO_OP)).toBe(
      "/vdms/dispatchReport/report/repair/info"
    );
    expect(contractPath(REPAIR_DOWNLOAD_OP)).toBe(
      "/vdms/dispatchReport/report/repair/download"
    );
    expect(contractPath(STOP_WATER_INFO_OP)).toBe(
      "/vdms/dispatchReport/report/stopWater/info"
    );
    expect(contractPath(STOP_WATER_DOWNLOAD_OP)).toBe(
      "/vdms/dispatchReport/report/stopWater/download"
    );
  });
  it("只读 GET 且四个入参各自可选；users 是 verified，四条报表 corrected", () => {
    const all = [
      USERS_OP,
      REPAIR_INFO_OP,
      REPAIR_DOWNLOAD_OP,
      STOP_WATER_INFO_OP,
      STOP_WATER_DOWNLOAD_OP
    ];
    for (const opId of all) {
      const op = operation(opId);
      expect(op, `${opId} 不在契约里`).toBeTruthy();
      expect(op["x-l3-origin"], opId).toBe(
        opId === USERS_OP ? "verified" : "corrected"
      );
      expect(op["x-l3-read-write"], opId).toBe("read");
      expect((op.parameters ?? []).every((p: any) => p.required !== true)).toBe(
        true
      );
    }
    expect(contractParams(REPAIR_INFO_OP)).toEqual([
      "endTime",
      "startTime",
      "userId",
      "userName"
    ]);
    expect(contractParams(STOP_WATER_INFO_OP)).toEqual([
      "endTime",
      "startTime",
      "userId",
      "userName"
    ]);
    expect(contractParams(REPAIR_DOWNLOAD_OP)).toEqual([
      "endTime",
      "startTime",
      "userId"
    ]);
    expect(contractParams(STOP_WATER_DOWNLOAD_OP)).toEqual([
      "endTime",
      "startTime",
      "userId"
    ]);
  });
  it("五条都登记了只读策略；导出放宽超时、不重试、不合并", () => {
    for (const opId of [
      USERS_OP,
      REPAIR_INFO_OP,
      REPAIR_DOWNLOAD_OP,
      STOP_WATER_INFO_OP,
      STOP_WATER_DOWNLOAD_OP
    ]) {
      expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
      expect(policyFor(opId).readonlyOp, opId).toBe(true);
    }
    for (const opId of [USERS_OP, REPAIR_INFO_OP, STOP_WATER_INFO_OP]) {
      expect(policyFor(opId).timeoutMs).toBe(15000);
      expect(policyFor(opId).retries).toBeGreaterThan(0);
    }
    for (const opId of [REPAIR_DOWNLOAD_OP, STOP_WATER_DOWNLOAD_OP]) {
      expect(policyFor(opId).timeoutMs).toBe(30000);
      expect(policyFor(opId).retries).toBe(0);
      expect(policyFor(opId).dedupe).toBe(false);
    }
  });
});
describe("页面统计键必须来自契约", () => {
  it("抢修月报 18 个规范键都在 schema 里，且没用实际 SQL 不产出的管径 3..6", () => {
    const properties = contractProperties(REPAIR_INFO_OP);
    const pageKeys = countKeysFor("repair");
    expect(pageKeys).toHaveLength(18);
    const invented = pageKeys.filter(key => !properties.includes(key));
    expect(invented, `页面键不在契约里：${invented}`).toEqual([]);
    expect(pageKeys).not.toContain("countByDiameter3");
    expect(properties).toContain("countByDiameter3");
    expect(
      pageKeys.every(key => REPAIR_KEYS.some(([key2]) => key2 === key))
    ).toBe(true);
  });
  it("停水月报 22 个统计键都在 schema 里（schema 另含四个回填字段）", () => {
    const properties = contractProperties(STOP_WATER_INFO_OP);
    const pageKeys = countKeysFor("stopWater");
    expect(pageKeys).toHaveLength(22);
    expect(pageKeys.every(key => properties.includes(key))).toBe(true);
    expect(properties.filter(key => !pageKeys.includes(key)).sort()).toEqual([
      "endTime",
      "reportDate",
      "reportUser",
      "startTime"
    ]);
    expect(
      pageKeys.every(key => STOP_WATER_KEYS.some(([key2]) => key2 === key))
    ).toBe(true);
  });
  it("契约同时给规范拼写与老拼写时，页面只用规范键", () => {
    const properties = contractProperties(REPAIR_INFO_OP);
    for (const name of [
      "countByMaterial",
      "countByMaterial2",
      "countByMaterial3",
      "countByMaterial4",
      "countByMaterial5",
      "countByMaterial6"
    ]) {
      expect(properties).toContain(name);
    }
    for (const legacy of [
      "countByMateial",
      "countByMateia2",
      "countByMateia3",
      "countByMateia4",
      "countByMateia5",
      "countByMateia6"
    ]) {
      expect(properties).toContain(legacy);
      expect(countKeysFor("repair")).not.toContain(legacy);
    }
  });
  it("停水时长四档用非重叠标签", () => {
    const duration = stopWaterGroups.find(
      group => group.title === "按停水时长"
    );
    expect(duration?.items.map(item => item.label)).toEqual([
      "0 ≤ 时长 < 4 小时",
      "4 ≤ 时长 < 8 小时",
      "8 ≤ 时长 < 24 小时",
      "时长 ≥ 24 小时"
    ]);
    const labels = groupsFor("stopWater")
      .flatMap(group => group.items.map(item => item.label))
      .join(" ");
    for (const wrong of ["8-12 小时", "超过 14 小时", "4-8小时"]) {
      expect(labels).not.toContain(wrong);
    }
  });
  it("两张报表的标题与头部主指标分开配置", () => {
    expect(monthReportMeta.repair.title).toBe("抢修月报");
    expect(monthReportMeta.stopWater.title).toBe("停水/通水月报");
    expect(summaryItems.repair.map(item => item.key)).toEqual(["totalCount1"]);
    expect(summaryItems.stopWater.map(item => item.key)).toEqual([
      "totalCount1",
      "totalCount2",
      "totalCount3",
      "totalCount4"
    ]);
  });
});
describe("请求构建", () => {
  it("人员下拉走 array 判定，ID/REALNAME 大写键与 camelCase 都认，空 ID 丢弃", async () => {
    mocks.callApi.mockResolvedValue(
      okObject([
        { ID: "u-1", REALNAME: "张巡" },
        { id: "u-2", realName: "李检" },
        { ID: "", REALNAME: "脏数据" }
      ])
    );
    const outcome = await reportUsers();
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: USERS_OP,
        method: "get",
        path: "/dispatchReport/report/users",
        signal: undefined
      },
      "array"
    );
    expect(outcome).toMatchObject({
      ok: true,
      data: [
        { id: "u-1", realName: "张巡" },
        { id: "u-2", realName: "李检" }
      ]
    });
  });
  it("info 三个筛选独立下发，空串不下发；选了人同时带 userId 与 userName", async () => {
    mocks.callApi.mockResolvedValue(okObject({}));
    const controller = new AbortController();
    await repairMonthReport(
      {
        startTime: "2026-10-01",
        endTime: "2026-11-01",
        userId: "u-1",
        userName: "张巡"
      },
      controller.signal
    );
    expect(mocks.callApi).toHaveBeenLastCalledWith(
      {
        opId: REPAIR_INFO_OP,
        method: "get",
        path: "/dispatchReport/report/repair/info",
        query: {
          startTime: "2026-10-01",
          endTime: "2026-11-01",
          userId: "u-1",
          userName: "张巡"
        },
        signal: controller.signal
      },
      "object"
    );
    await repairMonthReport({
      startTime: "",
      endTime: "",
      userId: "",
      userName: ""
    });
    expect(mocks.callApi.mock.calls[1][0].query).toEqual({});
  });
  it("停水 info 走自己的路径；未选人时不下发 userId/userName（=查全部）", async () => {
    mocks.callApi.mockResolvedValue(okObject({}));
    await stopWaterMonthReport({ startTime: "2026-10-01" });
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: STOP_WATER_INFO_OP,
        method: "get",
        path: "/dispatchReport/report/stopWater/info",
        query: { startTime: "2026-10-01" },
        signal: undefined
      },
      "object"
    );
  });
});
describe("结果归一", () => {
  it("规范键优先；规范键缺失时用老拼写兜底；都缺补 0", async () => {
    mocks.callApi.mockResolvedValue(
      okObject({
        totalCount1: "107",
        countByDiameter1: 7,
        countByMaterial: 8,
        countByMateial: 999,
        countByMaterial2: null,
        countByMateia2: 5,
        countByReason1: "abc"
      })
    );
    const outcome = await repairMonthReport({});
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.counts.totalCount1).toBe(107);
      expect(outcome.data.counts.countByDiameter1).toBe(7);
      expect(outcome.data.counts.countByMaterial).toBe(8);
      expect(outcome.data.counts.countByMaterial2).toBe(5);
      expect(outcome.data.counts.countByMaterial3).toBe(0);
      expect(outcome.data.counts.countByReason1).toBe(0);
      expect(outcome.data.counts.countByReason9).toBe(0);
    }
  });
  it("空聚合回全 0 统计对象（rpt1 修正后不再空响应体）", async () => {
    mocks.callApi.mockResolvedValue(okObject({}));
    const repair = await repairMonthReport({});
    const stopWater = await stopWaterMonthReport({});
    expect(repair.ok).toBe(true);
    expect(stopWater.ok).toBe(true);
    if (repair.ok && stopWater.ok) {
      expect(Object.keys(repair.data.counts)).toHaveLength(18);
      expect(Object.keys(stopWater.data.counts)).toHaveLength(22);
      expect(
        Object.values(repair.data.counts).every(value => value === 0)
      ).toBe(true);
      expect(
        Object.values(stopWater.data.counts).every(value => value === 0)
      ).toBe(true);
    }
  });
  it("未传筛选时 startTime/endTime/reportUser 是 null；reportDate 缺省给破折号", async () => {
    mocks.callApi.mockResolvedValue(
      okObject({
        totalCount1: 1,
        startTime: null,
        endTime: null,
        reportUser: null
      })
    );
    const outcome = await stopWaterMonthReport({});
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.startTime).toBeNull();
      expect(outcome.data.endTime).toBeNull();
      expect(outcome.data.reportUser).toBeNull();
      expect(outcome.data.reportDate).toBe("—");
    }
  });
  it("回显字段原样带出（reportUser 是入参 userName 的回显）", async () => {
    mocks.callApi.mockResolvedValue(
      okObject({
        startTime: "2026-10-01",
        endTime: "2026-11-01",
        reportUser: "张巡",
        reportDate: "2026年11月2日"
      })
    );
    const outcome = await repairMonthReport({ userName: "张巡" });
    expect(outcome).toMatchObject({
      ok: true,
      data: {
        startTime: "2026-10-01",
        endTime: "2026-11-01",
        reportUser: "张巡",
        reportDate: "2026年11月2日"
      }
    });
  });
  it("业务失败原样透传，不吞成全 0 报表", async () => {
    mocks.callApi.mockResolvedValue({
      ok: false,
      kind: "business",
      message: "startTime 格式不合法",
      shape: "code_envelope",
      status: 200
    });
    const outcome = await repairMonthReport({ startTime: "2026/10/01" });
    expect(outcome).toMatchObject({ ok: false, kind: "business" });
  });
});
describe("导出走二进制通道", () => {
  it("不下发 userName（导出分支按 userId 回查真实姓名）", async () => {
    const onProgress = vi.fn();
    const controller = new AbortController();
    mocks.downloadFile.mockResolvedValue({
      ok: true,
      data: { blob: new Blob(["xls"]), filename: "抢修月报.xls" }
    });
    await repairMonthDownload(
      {
        startTime: "2026-10-01",
        endTime: "2026-11-01",
        userId: "u-1",
        userName: "张巡"
      },
      { signal: controller.signal, onProgress }
    );
    expect(mocks.downloadFile).toHaveBeenCalledWith({
      opId: REPAIR_DOWNLOAD_OP,
      path: "/dispatchReport/report/repair/download",
      query: {
        startTime: "2026-10-01",
        endTime: "2026-11-01",
        userId: "u-1"
      },
      fallbackFilename: "抢修月报.xls",
      signal: controller.signal,
      onProgress
    });
  });
  it("停水导出用停水路径与兜底文件名", async () => {
    mocks.downloadFile.mockResolvedValue({
      ok: true,
      data: { blob: new Blob(["xls"]), filename: "停水月报.xls" }
    });
    const outcome = await stopWaterMonthDownload({});
    expect(mocks.downloadFile).toHaveBeenCalledWith({
      opId: STOP_WATER_DOWNLOAD_OP,
      path: "/dispatchReport/report/stopWater/download",
      query: {},
      fallbackFilename: "停水月报.xls"
    });
    expect(outcome).toMatchObject({ ok: true });
  });
});
describe("月份区间 → 左开右开窗口", () => {
  it("单月覆盖整月：10 月 = 10-01 至 11-01（右端不含）", () => {
    expect(monthWindow(["2026-10", "2026-10"])).toEqual({
      startTime: "2026-10-01",
      endTime: "2026-11-01"
    });
  });
  it("跨月跨年正确进位", () => {
    expect(monthWindow(["2026-08", "2026-10"])).toEqual({
      startTime: "2026-08-01",
      endTime: "2026-11-01"
    });
    expect(monthWindow(["2026-11", "2026-12"])).toEqual({
      startTime: "2026-11-01",
      endTime: "2027-01-01"
    });
    expect(monthWindow(["2026-12", "2027-02"])).toEqual({
      startTime: "2026-12-01",
      endTime: "2027-03-01"
    });
  });
  it("没选月份/格式不对/月份越界/起止倒置都不下发窗口", () => {
    expect(monthWindow(null)).toEqual({});
    expect(monthWindow(undefined)).toEqual({});
    expect(monthWindow(["2026-1", "2026-10"])).toEqual({});
    expect(monthWindow(["2026-13", "2026-13"])).toEqual({});
    expect(monthWindow(["2026-10", "2026-09"])).toEqual({});
  });
  it("当前月份按本地时间补两位", () => {
    expect(currentMonth(new Date(2026, 0, 15))).toBe("2026-01");
    expect(currentMonth(new Date(2026, 11, 31))).toBe("2026-12");
  });
});
