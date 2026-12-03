import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import {
  isPointChecked,
  pointLabels,
  routingDayReport,
  routingMonthReport,
  type RoutingReportPoint
} from "../routingReport";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
import {
  currentMonth,
  dayColumns,
  eventColumns,
  inspectorOptions,
  monthColumns,
  todayDate
} from "@/modules/routing/report/config";
const DAY_OP = "routing.getRoutingDayReport";
const MONTH_OP = "routing.getRoutingMonthReport";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      const op = item?.get;
      if (op?.operationId === opId) return op;
    }
  }
  return undefined;
}
function contractColumns(opId: string, which: "rows" | "events"): string[] {
  const op = operation(opId);
  const schema =
    op?.responses?.["200"]?.content?.["application/json"]?.schema ?? {};
  const dataProps = schema?.properties?.data?.properties ?? {};
  return Object.keys(dataProps?.[which]?.items?.properties ?? {});
}
function contractSampleRow(opId: string, which: "rows" | "events"): string[] {
  const examples = operation(opId)?.responses?.["200"]?.content?.[
    "application/json"
  ]?.examples as Record<string, any>;
  for (const sample of Object.values(examples ?? {})) {
    const first = sample?.value?.data?.[which]?.[0];
    if (first) return Object.keys(first);
  }
  return [];
}
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("两条端点钉回契约", () => {
  it("operationId 与路径都是契约里的那两条 GET", () => {
    expect(operation(DAY_OP)).toBeTruthy();
    expect(operation(MONTH_OP)).toBeTruthy();
    const paths = new Set<string>();
    for (const doc of contractDocs) {
      for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
        if (item?.get?.operationId === DAY_OP) paths.add(path);
        if (item?.get?.operationId === MONTH_OP) paths.add(path);
      }
    }
    expect([...paths].sort()).toEqual([
      "/vdms/routing/report/day",
      "/vdms/routing/report/month"
    ]);
  });
  it("两条都登记了策略且按只读（可受控重试、并发合并）", () => {
    for (const opId of [DAY_OP, MONTH_OP]) {
      expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
      const policy = policyFor(opId);
      expect(policy.readonlyOp, `${opId} 应是只读`).toBe(true);
      expect(policy.retries, `${opId} 可受控重试`).toBeGreaterThan(0);
      expect(policy.dedupe, `${opId} 并发合并`).toBe(true);
    }
  });
  it("参数只有 routingMan 与日期/月份，且都不是必填", () => {
    for (const opId of [DAY_OP, MONTH_OP]) {
      const params = operation(opId).parameters ?? [];
      const names = params.map((p: any) => p.name).sort();
      expect(names).toEqual(
        opId === DAY_OP ? ["date", "routingMan"] : ["month", "routingMan"]
      );
      expect(
        params.every((p: any) => p.required !== true),
        `${opId} 有多余必填`
      ).toBe(true);
    }
  });
});
describe("页面列集必须来自契约", () => {
  it("日报主表的列都是契约 rows 的字段（线路列由 points 渲染）", () => {
    const columns = contractColumns(DAY_OP, "rows");
    expect(columns).not.toEqual([]);
    const invented = dayColumns
      .map(col => col.key)
      .filter(key => !columns.includes(key));
    expect(invented, `日报页面列不在契约里：${invented}`).toEqual([]);
    expect(columns).toContain("points");
  });
  it("月报主表四列都来自契约", () => {
    expect(monthColumns.map(col => col.key)).toEqual([
      "deptName",
      "routingMonth",
      "areaNum",
      "taskNum"
    ]);
    const invented = monthColumns
      .map(col => col.key)
      .filter(key => !contractColumns(MONTH_OP, "rows").includes(key));
    expect(invented).toEqual([]);
    expect(monthColumns.map(col => col.label)).toEqual([
      "部门名称",
      "月报日期",
      "巡检片区数量",
      "工作人数"
    ]);
  });
  it("两页的事件表列都来自契约 events", () => {
    for (const opId of [DAY_OP, MONTH_OP]) {
      const columns = contractColumns(opId, "events");
      const invented = eventColumns
        .map(col => col.key)
        .filter(key => !columns.includes(key));
      expect(invented, `${opId} 事件列不在契约里：${invented}`).toEqual([]);
    }
  });
  it("契约成功样例行给的列，页面都拿得到（样例与 schema 不脱节）", () => {
    for (const [opId, columns] of [
      [DAY_OP, contractSampleRow(DAY_OP, "rows")],
      [MONTH_OP, contractSampleRow(MONTH_OP, "rows")]
    ] as const) {
      expect(columns, `${opId} 样例没有行`).not.toEqual([]);
      const schemaColumns = contractColumns(opId, "rows");
      expect(
        columns.filter(key => !schemaColumns.includes(key)),
        `${opId} 样例给了契约 schema 之外的列`
      ).toEqual([]);
    }
  });
});
describe("请求的构建与结果归一", () => {
  it("空筛选项不下发（缺省值由服务端兜底，空串会被当成筛选条件）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { rows: [], events: [] },
      noData: false
    });
    await routingDayReport({ routingMan: "", date: "" });
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: DAY_OP,
        method: "get",
        path: "/routing/report/day",
        query: {},
        signal: undefined
      },
      "object"
    );
  });
  it("日报带人员与日期时逐个下发，走 object 信封判定", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { rows: [], events: [] },
      noData: false
    });
    const controller = new AbortController();
    await routingDayReport(
      { routingMan: "u-1001", date: "2026-11-01" },
      controller.signal
    );
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: DAY_OP,
        method: "get",
        path: "/routing/report/day",
        query: { routingMan: "u-1001", date: "2026-11-01" },
        signal: controller.signal
      },
      "object"
    );
  });
  it("月报的路径与 month 参数按 yyyyMM", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { rows: [], events: [] },
      noData: false
    });
    await routingMonthReport({ month: "202611" });
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: MONTH_OP,
      path: "/routing/report/month",
      query: { month: "202611" }
    });
  });
  it("月报选人时下发 routingMan（用户 ID）；留空不下发", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { rows: [], events: [] },
      noData: false
    });
    await routingMonthReport({ routingMan: "u-1001", month: "202611" });
    expect(mocks.callApi.mock.calls[0][0].query).toEqual({
      routingMan: "u-1001",
      month: "202611"
    });
    await routingMonthReport({ routingMan: "", month: "202611" });
    expect(mocks.callApi.mock.calls[1][0].query).toEqual({ month: "202611" });
  });
  it("data.rows / data.events 缺失时归一成空数组，页面不用防 undefined", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: {},
      noData: false
    });
    const outcome = await routingDayReport({});
    expect(outcome).toMatchObject({ ok: true, data: { rows: [], events: [] } });
  });
  it("日期格式错的 code=1 是业务失败，原样透传不吞成空态", async () => {
    mocks.callApi.mockResolvedValue({
      ok: false,
      kind: "business",
      message: "日期格式不合法：应为 yyyy-MM-dd",
      shape: "code_envelope",
      status: 200
    });
    const outcome = await routingDayReport({ date: "2026-1-1" });
    expect(outcome).toMatchObject({ ok: false, kind: "business" });
  });
});
describe("线路列的已检判据与字母", () => {
  const point = (
    overrides: Partial<RoutingReportPoint>
  ): RoutingReportPoint => ({
    x: 116.4,
    y: 39.9,
    hasSignIn: 0,
    signInTime: null,
    ...overrides
  });
  it("hasSignIn==1 或签到时间非空即已检", () => {
    expect(isPointChecked(point({ hasSignIn: 1 }))).toBe(true);
    expect(isPointChecked(point({ signInTime: "08:31" }))).toBe(true);
    expect(isPointChecked(point({ signInTime: "  " }))).toBe(false);
    expect(isPointChecked(point({}))).toBe(false);
  });
  it("字母按 points[] 下标给，与「已检 / 未检」两行同形", () => {
    const labels = pointLabels([
      point({ hasSignIn: 1 }),
      point({}),
      point({ signInTime: "09:05" })
    ]);
    expect(labels).toEqual({ checked: "A,C", unchecked: "B" });
  });
  it("空点集给空串，页面自己显破折号", () => {
    expect(pointLabels([])).toEqual({ checked: "", unchecked: "" });
  });
  it("第 27 个点起退化成序号（无约定，不猜新字母）", () => {
    const many = Array.from({ length: 27 }, () => point({ hasSignIn: 1 }));
    expect(pointLabels(many).checked.split(",")[26]).toBe("27");
  });
});
describe("人员下拉与首屏默认值", () => {
  it("下拉的 value 是用户 ID，不是姓名", () => {
    expect(
      inspectorOptions([
        { id: "u-1001", realName: "巡检员甲", userName: "ZW001" },
        { id: "u-1002", realName: "巡检员乙", userName: "ZW002" }
      ])
    ).toEqual([
      { value: "u-1001", label: "巡检员甲" },
      { value: "u-1002", label: "巡检员乙" }
    ]);
  });
  it("缺 id 的行丢掉，不拿姓名当值", () => {
    expect(
      inspectorOptions([{ realName: "巡检员甲" }, { id: "", realName: "乙" }])
    ).toEqual([]);
  });
  it("首屏默认今天与本月，格式就是契约的 pattern", () => {
    const now = new Date(2026, 10, 1);
    expect(todayDate(now)).toBe("2026-11-01");
    expect(currentMonth(now)).toBe("202611");
  });
});
