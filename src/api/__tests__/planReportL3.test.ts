import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  callApi: vi.fn(),
  downloadFile: vi.fn(),
  saveBlob: vi.fn()
}));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
vi.mock("@/api/adapters/binary", () => ({
  downloadFile: mocks.downloadFile,
  saveBlob: mocks.saveBlob
}));
import {
  planReportEvents,
  planReportExport,
  type PlanReportEvent
} from "../planReport";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
const EVENTS_OP = "leak.reportEvents";
const EXPORT_OP = "leak.reportExport";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      const op = item?.get;
      if (op?.operationId === opId) return op;
    }
  }
  return undefined;
}
beforeEach(() => {
  mocks.callApi.mockReset();
  mocks.downloadFile.mockReset();
  mocks.saveBlob.mockReset();
});
describe("L3 上报事件 / 导出（leak.reportEvents · leak.reportExport）", () => {
  it("两条端点都在契约里，且 x-l3-origin 标为 new（净新增，不是迁老链）", () => {
    for (const opId of [EVENTS_OP, EXPORT_OP]) {
      const op = operation(opId);
      expect(op, `${opId} 应存在于契约`).toBeTruthy();
      expect(op["x-l3-origin"]).toBe("new");
      expect(op["x-l3-read-write"]).toBe("read");
    }
    expect(operation(EXPORT_OP).responses["200"].content).toBeTruthy();
  });
  it("两条端点都登记了请求策略（未登记的接口会落到只读默认值并告警）", () => {
    for (const opId of [EVENTS_OP, EXPORT_OP]) {
      expect(registeredOperations()).toContain(opId);
      expect(policyFor(opId).readonlyOp).toBe(true);
    }
  });
  it("导出不自动重试：失败让用户自己再点，不在后台重算整本工作簿", () => {
    expect(policyFor(EXPORT_OP).retries).toBe(0);
    expect(policyFor(EXPORT_OP).timeoutMs).toBeLessThan(60000);
  });
  it("事件查询带上 opId/path 与全部筛选参数", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: {
        dataList: [{ eventId: "e-1" }],
        pageNo: 2,
        pageSize: 10,
        total: 21,
        pages: 3
      },
      noData: false,
      shape: "object"
    });
    const outcome = await planReportEvents({
      domain: "leak",
      userId: "u-1",
      planMonth: 7,
      pageNo: 2,
      pageSize: 10
    });
    expect(outcome.ok).toBe(true);
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.opId).toBe(EVENTS_OP);
    expect(req.method).toBe("get");
    expect(req.path).toBe("/leak/report/events");
    expect(req.query).toEqual({
      pageNo: 2,
      pageSize: 10,
      userId: "u-1",
      planMonth: 7
    });
  });
  it("不传筛选就不塞空串（空串会被后端当成「筛这个空值」）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: {},
      noData: false,
      shape: "object"
    });
    await planReportEvents({
      domain: "leak",
      userId: "",
      planMonth: undefined
    });
    expect(mocks.callApi.mock.calls[0][0].query).toEqual({
      pageNo: 1,
      pageSize: 20
    });
  });
  it("缺字段的事件行按空数组补齐，total 缺失算 0，页面不因 null 崩", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { dataList: null, total: null },
      noData: false,
      shape: "object"
    });
    const outcome = await planReportEvents({ domain: "leak" });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.dataList).toEqual([]);
      expect(outcome.data.total).toBe(0);
      expect(outcome.data.pageNo).toBe(1);
      expect(outcome.data.pages).toBe(0);
    }
  });
  it("计划关联字段原样透传：后端给的 null / unavailable 不在前端被「补」成字符串", async () => {
    const row: PlanReportEvent = {
      eventId: "e-1",
      eventTime: "2016-07-22 02:36:17.807",
      leakPlanId: null,
      planLink: "unavailable"
    };
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { dataList: [row], total: 1, pageNo: 1, pageSize: 20, pages: 1 },
      noData: false,
      shape: "object"
    });
    const outcome = await planReportEvents({ domain: "leak" });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.dataList[0].leakPlanId).toBeNull();
      expect(outcome.data.dataList[0].planLink).toBe("unavailable");
    }
  });
  it("事件查询失败原样返回（401 等由页面走错误态，不当空表）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "envelope",
      status: 401
    });
    const outcome = await planReportEvents({ domain: "leak" });
    expect(outcome.ok).toBe(false);
  });
  it("导出走 Bearer + blob：opId/path/query 正确，落盘用服务端给的文件名", async () => {
    mocks.downloadFile.mockResolvedValue({
      ok: true,
      data: {
        blob: new Blob(["PK"], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }),
        filename: "测漏报表_7月.xlsx",
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        size: 2048
      },
      shape: "binary",
      noData: false
    });
    const outcome = await planReportExport({
      domain: "leak",
      deptId: "d-1",
      userId: "u-1",
      planMonth: 7
    });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data).toEqual({
        filename: "测漏报表_7月.xlsx",
        size: 2048
      });
    }
    const req = mocks.downloadFile.mock.calls[0][0];
    expect(req.opId).toBe(EXPORT_OP);
    expect(req.path).toBe("/leak/report/export");
    expect(req.query).toEqual({ deptId: "d-1", userId: "u-1", planMonth: 7 });
    expect(req.fallbackFilename).toBe("测漏报表_7月.xlsx");
    expect(mocks.saveBlob).toHaveBeenCalledTimes(1);
    expect(mocks.saveBlob.mock.calls[0][1]).toBe("测漏报表_7月.xlsx");
  });
  it("导出不分页：不往 query 里塞 pageNo/pageSize（契约没有这两个参数）", async () => {
    mocks.downloadFile.mockResolvedValue({
      ok: true,
      data: {
        blob: new Blob(["PK"]),
        filename: "a.xlsx",
        contentType: "x",
        size: 2
      },
      shape: "binary",
      noData: false
    });
    await planReportExport({ domain: "leak", planMonth: 12 });
    expect(mocks.downloadFile.mock.calls[0][0].query).toEqual({
      planMonth: 12
    });
    expect(mocks.downloadFile.mock.calls[0][0].fallbackFilename).toBe(
      "测漏报表_12月.xlsx"
    );
  });
  it("导出失败不落盘：401 时绝不能把错误体存成 .xlsx", async () => {
    mocks.downloadFile.mockResolvedValue({
      ok: false,
      kind: "auth",
      message: "登录状态已失效",
      shape: "envelope",
      status: 401
    });
    const outcome = await planReportExport({ domain: "leak" });
    expect(outcome.ok).toBe(false);
    expect(mocks.saveBlob).not.toHaveBeenCalled();
  });
  it("没有月份筛选时兜底文件名写「全部月份」，不写 undefined", async () => {
    mocks.downloadFile.mockResolvedValue({
      ok: true,
      data: {
        blob: new Blob(["PK"]),
        filename: "x.xlsx",
        contentType: "x",
        size: 2
      },
      shape: "binary",
      noData: false
    });
    await planReportExport({ domain: "leak" });
    expect(mocks.downloadFile.mock.calls[0][0].fallbackFilename).toBe(
      "测漏报表_全部月份.xlsx"
    );
  });
});
describe("equip 域同两条端点（0.1.0-equip4）", () => {
  const EQUIP_EVENTS_OP = "equip.reportEvents";
  const EQUIP_EXPORT_OP = "equip.reportExport";
  it("契约里有这两条，且同样是 x-l3-origin: new 的只读口", () => {
    for (const opId of [EQUIP_EVENTS_OP, EQUIP_EXPORT_OP]) {
      const op = operation(opId);
      expect(op, `${opId} 应存在于契约`).toBeTruthy();
      expect(op["x-l3-origin"]).toBe("new");
      expect(op["x-l3-read-write"]).toBe("read");
    }
  });
  it("两条都登记了请求策略，导出同样不自动重试", () => {
    for (const opId of [EQUIP_EVENTS_OP, EQUIP_EXPORT_OP]) {
      expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
      expect(policyFor(opId).readonlyOp).toBe(true);
    }
    expect(policyFor(EQUIP_EXPORT_OP).retries).toBe(0);
    expect(policyFor(EQUIP_EXPORT_OP).timeoutMs).toBeLessThan(60000);
  });
  it("domain=equip 时事件查询打 equip 的 opId/path，参数与 leak 同一套", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { dataList: [], pageNo: 1, pageSize: 20, total: 0, pages: 0 },
      noData: false,
      shape: "object"
    });
    await planReportEvents({
      domain: "equip",
      userId: "u-9",
      planMonth: 8,
      pageNo: 3,
      pageSize: 10
    });
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.opId).toBe(EQUIP_EVENTS_OP);
    expect(req.path).toBe("/equip/report/events");
    expect(req.query).toEqual({
      pageNo: 3,
      pageSize: 10,
      userId: "u-9",
      planMonth: 8
    });
  });
  it("equip 的事件行用 equipPlanId 键（照 wire 原样，不改名成 leakPlanId）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: {
        dataList: [
          { eventId: "e-9", equipPlanId: null, planLink: "unavailable" }
        ],
        total: 1,
        pageNo: 1,
        pageSize: 20,
        pages: 1
      },
      noData: false,
      shape: "object"
    });
    const outcome = await planReportEvents({ domain: "equip" });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.data.dataList[0].equipPlanId).toBeNull();
      expect(outcome.data.dataList[0].planLink).toBe("unavailable");
    }
  });
  it("domain=equip 的导出走 equip 的 path，兜底文件名换成本域标题", async () => {
    mocks.downloadFile.mockResolvedValue({
      ok: true,
      data: {
        blob: new Blob(["PK"]),
        filename: "设施维护报表统计.xlsx",
        contentType: "x",
        size: 2
      },
      shape: "binary",
      noData: false
    });
    await planReportExport({ domain: "equip", planMonth: 8 });
    const req = mocks.downloadFile.mock.calls[0][0];
    expect(req.opId).toBe(EQUIP_EXPORT_OP);
    expect(req.path).toBe("/equip/report/export");
    expect(req.query).toEqual({ planMonth: 8 });
    expect(req.fallbackFilename).toBe("设施维护报表统计_8月.xlsx");
    expect(mocks.saveBlob.mock.calls[0][1]).toBe("设施维护报表统计.xlsx");
  });
});
