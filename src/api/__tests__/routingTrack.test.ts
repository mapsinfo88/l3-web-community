import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import { routingHisTrack, type RoutingTrackRow } from "../routingReport";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
import {
  formatWireSecond,
  formatWireTime,
  normalizeTrackPoints,
  toTrackAnchors,
  trackStatusLabel,
  wireDate
} from "@/modules/routing/track/config";
const OP = "routing.hisTrack";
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
function contractRowColumns(): string[] {
  const schema =
    operation(OP)?.responses?.["200"]?.content?.["application/json"]?.schema ??
    {};
  return Object.keys(
    schema?.properties?.data?.properties?.dataList?.items?.properties ?? {}
  );
}
const emptyPage = () => ({
  ok: true,
  data: {
    dataList: [],
    pageNo: 1,
    pageSize: 20,
    total: 0,
    pages: 0
  },
  noData: false
});
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("hisTrack 端点钉回契约", () => {
  it("路径是契约里的 /vdms/routing/his-track.mvc GET", () => {
    expect(contractPath(OP)).toBe("/vdms/routing/his-track.mvc");
  });
  it("筛选项与分页参数和契约一致，pageSize 上限 200", () => {
    const params = operation(OP).parameters ?? [];
    expect(params.map((p: any) => p.name).sort()).toEqual([
      "dateEnd",
      "dateStart",
      "deptId",
      "pageNo",
      "pageSize",
      "routingMan"
    ]);
    const sizeParam = params.find((p: any) => p.name === "pageSize");
    expect(sizeParam?.schema?.maximum).toBe(200);
    expect(params.every((p: any) => p.required !== true)).toBe(true);
  });
  it("已登记只读策略（可受控重试/并发合并）", () => {
    expect(registeredOperations()).toContain(OP);
    const policy = policyFor(OP);
    expect(policy.readonlyOp).toBe(true);
    expect(policy.retries).toBeGreaterThan(0);
    expect(policy.dedupe).toBe(true);
  });
});
describe("请求构建与结果归一", () => {
  it("空筛选不下发；默认 pageNo=1 / pageSize=20；走 object 信封判定", async () => {
    mocks.callApi.mockResolvedValue(emptyPage());
    await routingHisTrack({ dateStart: "", dateEnd: "", deptId: "" });
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: OP,
        method: "get",
        path: "/routing/his-track.mvc",
        query: { pageNo: 1, pageSize: 20 },
        signal: undefined
      },
      "object"
    );
  });
  it("日期/部门/巡检员逐个下发（routingMan 是用户 ID）", async () => {
    mocks.callApi.mockResolvedValue(emptyPage());
    const controller = new AbortController();
    await routingHisTrack(
      {
        dateStart: "2026-10-01",
        dateEnd: "2026-10-31",
        deptId: "g-1",
        routingMan: "u-1",
        pageNo: 2,
        pageSize: 50
      },
      controller.signal
    );
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: OP,
      path: "/routing/his-track.mvc",
      query: {
        pageNo: 2,
        pageSize: 50,
        dateStart: "2026-10-01",
        dateEnd: "2026-10-31",
        deptId: "g-1",
        routingMan: "u-1"
      }
    });
  });
  it("data 缺字段归一为空列表/0，空结果不报错", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: {}, noData: false });
    const outcome = await routingHisTrack({});
    expect(outcome).toMatchObject({
      ok: true,
      data: { dataList: [], pageNo: 1, pageSize: 20, total: 0, pages: 0 }
    });
  });
  it("code!=0 原样透传，不吞成空态", async () => {
    mocks.callApi.mockResolvedValue({
      ok: false,
      kind: "business",
      message: "dateStart 格式不合法",
      shape: "code_envelope",
      status: 200
    });
    expect(await routingHisTrack({ dateStart: "2026/10/01" })).toMatchObject({
      ok: false,
      kind: "business"
    });
  });
});
describe("页面列集与契约字段", () => {
  it("列表字段（含 taskStatus/pointCount）都是契约 schema 声明的", async () => {
    const columns = contractRowColumns();
    const used: (keyof RoutingTrackRow)[] = [
      "taskId",
      "userName",
      "realName",
      "phone",
      "deptName",
      "taskStart",
      "planStart",
      "planEnd",
      "taskStatus",
      "pointCount"
    ];
    used.forEach(key =>
      expect(columns, `契约缺 ${key}`).toContain(key as string)
    );
  });
});
describe("轨迹点归一：大小写两种列名都认", () => {
  it("契约样例的大写列与老 JS 读的小写列都能取到点", () => {
    expect(
      normalizeTrackPoints([
        { X: "1.5", Y: "2.5", TIME: "2016-08-30 13:43:18.0" },
        { x: "3", y: "4", timeString: "2016-08-30 13:45:00" }
      ])
    ).toEqual([
      { x: 1.5, y: 2.5, time: "2016-08-30 13:43:18" },
      { x: 3, y: 4, time: "2016-08-30 13:45:00" }
    ]);
  });
  it("缺坐标/非数字改零的行丢弃，不编 0,0", () => {
    expect(
      normalizeTrackPoints([
        { X: "1", Y: "" },
        { X: "abc", Y: "2" },
        { y: 3 },
        { X: 4, Y: 5, TIME: "" }
      ])
    ).toEqual([{ x: 4, y: 5, time: "" }]);
  });
  it("嵌套数组也摊平（老接口两种包装都出现过）", () => {
    expect(
      normalizeTrackPoints([
        [{ X: "1", Y: "1", TIME: "t1" }],
        [{ X: "2", Y: "2", TIME: "t2" }]
      ])
    ).toHaveLength(2);
  });
});
describe("轨迹点上图：投影换算与 X/Y 换序", () => {
  const lngLat = (x: number, y: number) =>
    toTrackAnchors([{ x, y, time: "" }])[0];
  it("正常序（东坐标在前）直接落回城区", () => {
    const anchor = lngLat(487091.519, 306163.061);
    expect(anchor.placeable).toBe(true);
    expect(anchor.swapped).toBe(false);
    expect(anchor.lng).toBeCloseTo(116.2, 2);
    expect(anchor.lat).toBeCloseTo(39.921, 3);
  });
  it("北坐标写在 X 上的行自动换序纠正，结果与正常序一致", () => {
    const normal = lngLat(487007.835, 306272.129);
    const swapped = lngLat(306272.129, 487007.835);
    expect(swapped.placeable).toBe(true);
    expect(swapped.swapped).toBe(true);
    expect(swapped.lng).toBeCloseTo(normal.lng, 6);
    expect(swapped.lat).toBeCloseTo(normal.lat, 6);
  });
  it("两种顺序都越界的脏数据不上图，且不编位置", () => {
    const dirty = lngLat(68362.069, 337638.572);
    expect(dirty.placeable).toBe(false);
    expect(dirty.swapped).toBe(false);
  });
  it("index 与原始点序对齐（回放按它筛已走过的点）", () => {
    const anchors = toTrackAnchors([
      { x: 487091.519, y: 306163.061, time: "" },
      { x: 68362.069, y: 337638.572, time: "" },
      { x: 487084.668, y: 306155.967, time: "" }
    ]);
    expect(anchors.map(item => item.index)).toEqual([0, 1, 2]);
    expect(anchors.map(item => item.placeable)).toEqual([true, false, true]);
  });
});
describe("状态与时间文案", () => {
  it("只翻译契约写明的 3/4/-4，其余原样", () => {
    expect(trackStatusLabel("3")).toBe("已执行");
    expect(trackStatusLabel("4")).toBe("已完成");
    expect(trackStatusLabel("-4")).toBe("未完成");
    expect(trackStatusLabel("9")).toBe("9");
    expect(trackStatusLabel(null)).toBe("—");
  });
  it("带 +00:00 的 ISO 按本地墙钟还原（库里 17:03 → 96 线后端吐 09:03Z）", () => {
    const local = new Date("2016-09-01T09:03:31.800+00:00");
    const pad = (value: number) => String(value).padStart(2, "0");
    const day = `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`;
    const clock = `${pad(local.getHours())}:${pad(local.getMinutes())}`;
    expect(formatWireTime("2016-09-01T09:03:31.800+00:00")).toBe(
      `${day} ${clock}`
    );
    expect(formatWireSecond("2016-09-01T09:03:31.800+00:00")).toBe(
      `${day} ${clock}:${pad(local.getSeconds())}`
    );
    expect(wireDate("2016-09-01T09:03:31.800+00:00")).toBe(day);
  });
  it("不带偏移量的墙钟串原样截取，不做 Date 解析", () => {
    expect(formatWireTime("2016-09-01 09:03:31")).toBe("2016-09-01 09:03");
    expect(formatWireSecond("2016-09-01 09:03:31.0")).toBe(
      "2016-09-01 09:03:31"
    );
    expect(wireDate("2016-09-01 09:03:31")).toBe("2016-09-01");
    expect(formatWireTime(null)).toBe("—");
    expect(formatWireSecond("")).toBe("—");
    expect(wireDate("")).toBe("—");
  });
});
