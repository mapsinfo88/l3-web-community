import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import {
  GIS_ENDPOINTS,
  deleteValvePlan,
  listValvePlans,
  pipeLayers,
  queryByRoad,
  readValvePlan,
  saveValvePlan,
  updateValveState,
  valvePage
} from "../gis";
import { isFailure } from "@/api/adapters/envelope";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
function locate(opId: string) {
  for (const doc of contractDocs) {
    for (const [rawPath, item] of Object.entries<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item ?? {})) {
        if (method !== "parameters" && op?.operationId === opId)
          return { rawPath, method, op };
      }
    }
  }
  return undefined;
}
const success = <T>(data: T) => ({
  ok: true,
  data,
  shape: "bare_json",
  noData: false
});
const keys = Object.keys(GIS_ENDPOINTS) as (keyof typeof GIS_ENDPOINTS)[];
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("八条 GIS 端点钉回契约", () => {
  it("operationId / 方法 / 路径逐条一致（path 不含 /vdms 前缀）", () => {
    expect(keys).toHaveLength(12);
    for (const key of keys) {
      const endpoint = GIS_ENDPOINTS[key];
      const found = locate(endpoint.opId);
      expect(found, `契约里没有 ${endpoint.opId}`).toBeTruthy();
      expect(found!.method).toBe(endpoint.method);
      expect(found!.rawPath).toBe(`/vdms${endpoint.path}`);
    }
  });
  it("策略表逐条已登记（超时与读写属性由 policy 负责）", async () => {
    const { policyFor } = await import("@/api/adapters/policy");
    expect(policyFor("gis.pipeLines").retries).toBeGreaterThan(0);
    expect(policyFor("gis.pipePoints").retries).toBeGreaterThan(0);
    expect(policyFor("gis.queryByRoad").retries).toBeGreaterThan(0);
    expect(policyFor("gis.queryByAttribute").retries).toBeGreaterThan(0);
    expect(policyFor("gis.statsPipes").timeoutMs).toBe(20000);
    expect(policyFor("gis.statsFacets").timeoutMs).toBe(15000);
    expect(policyFor("gis.updateValveState").retries).toBe(0);
    expect(policyFor("gis.saveValvePlan").retries).toBe(0);
    expect(policyFor("gis.deleteValvePlan").retries).toBe(0);
    expect(policyFor("gis.listValvePlans").readonlyOp).toBe(true);
    expect(policyFor("gis.readValvePlan").readonlyOp).toBe(true);
  });
});
describe("裸 GeoJSON 通道的形状守卫", () => {
  it("features 不是数组时拒绝交给地图", async () => {
    mocks.callApi.mockResolvedValue(success({ type: "FeatureCollection" }));
    const outcome = await pipeLayers();
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) expect(outcome.kind).toBe("parse");
  });
  it("空 FeatureCollection 是空态而不是错误", async () => {
    mocks.callApi.mockResolvedValue(
      success({ type: "FeatureCollection", features: [] })
    );
    const outcome = await pipeLayers();
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.noData).toBe(true);
  });
  it("正常图层原样返回", async () => {
    const fc = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: [
              [116.1, 39.9],
              [116.2, 39.9]
            ]
          },
          properties: { OBJECTID: 1 }
        }
      ]
    };
    mocks.callApi.mockResolvedValue(success(fc));
    const outcome = await pipeLayers();
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.data.features).toHaveLength(1);
  });
});
describe("包围盒只在四个值都有限时才发", () => {
  it.each([
    [[116.1, 39.9, NaN, 40], 0],
    [[116.1, 39.9, 116.3, 40], 1]
  ])("bbox %j → 请求带 query 的个数 %i", async ([a, b, c, d], expected) => {
    mocks.callApi.mockResolvedValue(
      success({ type: "FeatureCollection", features: [] })
    );
    await pipeLayers({ minX: a!, minY: b!, maxX: c!, maxY: d! });
    const query = mocks.callApi.mock.calls[0][0].query;
    expect(Object.keys(query ?? {}).length).toBe(expected * 4);
  });
});
describe("阀门读写", () => {
  it("分页缺省 1/10，成功判据由 interpret 按 code===0 走", async () => {
    mocks.callApi.mockResolvedValue(
      success({ dataList: [], pageNo: 1, pageSize: 10, total: 0, pages: 0 })
    );
    await valvePage();
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.query).toEqual({ pageNo: 1, pageSize: 10 });
  });
  it("状态写：objectid 走 path、onoff 走表单字段", async () => {
    mocks.callApi.mockResolvedValue(success(null));
    await updateValveState(12345, "关闭");
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.method).toBe("post");
    expect(req.path).toBe("/gis/valves/12345/state");
    expect(req.form).toEqual({ onoff: "关闭" });
  });
});
const emptyFc = () => ({ type: "FeatureCollection", features: [] });
const roadResult = (
  lines: unknown = emptyFc(),
  points: unknown = emptyFc()
) => ({
  road: "学院路",
  lines,
  points,
  roadGroups: [] as unknown[],
  summary: {
    lineCount: 0,
    pointCount: 0,
    valveCount: 0,
    totalLength: 0,
    roadCount: 0
  }
});
describe("按道路名查询（0.1.0-roadquery）", () => {
  it("空白关键词不发请求，直接给业务失败", async () => {
    const outcome = await queryByRoad("   ");
    expect(outcome.ok).toBe(false);
    expect(mocks.callApi).not.toHaveBeenCalled();
    if (isFailure(outcome)) expect(outcome.kind).toBe("business");
  });
  it("road 走 query 且先 trim，路径与 opId 钉回契约", async () => {
    mocks.callApi.mockResolvedValue(success(roadResult()));
    await queryByRoad("  学院路  ");
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.opId).toBe("gis.queryByRoad");
    expect(req.method).toBe("get");
    expect(req.path).toBe("/gis/query/byRoad");
    expect(req.query).toEqual({ road: "学院路" });
  });
  it("两份 FeatureCollection 缺一份即拒绝交给地图", async () => {
    mocks.callApi.mockResolvedValue(success(roadResult({ type: "oops" })));
    const outcome = await queryByRoad("学院路");
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) expect(outcome.kind).toBe("parse");
  });
  it("两份空 FC 是空态而不是错误", async () => {
    mocks.callApi.mockResolvedValue(success(roadResult()));
    const outcome = await queryByRoad("不存在的路名");
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.noData).toBe(true);
  });
});
const burstFeatures = () => ({
  edgeId: "13599",
  sourceNodeId: "JS15661",
  farNodeId: "JS6495",
  boundaryValves: [],
  affectedEdgeIds: ["13599"],
  stats: { affectedEdges: 1 },
  warnings: []
});
describe("预案四条（0.11.0-valveplan，批 B5）", () => {
  it("列表：plans 不是数组时拒绝渲染，而不是画一个空下拉", async () => {
    mocks.callApi.mockResolvedValue(success({ plans: "没有这条" }));
    const outcome = await listValvePlans();
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) expect(outcome.kind).toBe("parse");
  });
  it("列表：空表是空态（新库还没存过预案），不是错误", async () => {
    mocks.callApi.mockResolvedValue(success({ plans: [] }));
    const outcome = await listValvePlans();
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.noData).toBe(true);
      expect(outcome.data?.plans).toEqual([]);
    }
  });
  it("保存：只发 name/kind/features，可选 id 为空就不发", async () => {
    mocks.callApi.mockResolvedValue(
      success({ name: "爆管预案-1", createdAt: "2026-11-12 09:41:07" })
    );
    await saveValvePlan({
      name: "爆管预案-1",
      kind: "burst",
      edgeId: "13599",
      sourceNodeId: null,
      features: burstFeatures()
    });
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.opId).toBe("gis.saveValvePlan");
    expect(req.method).toBe("post");
    expect(req.path).toBe("/gis/analysis/plans");
    expect(req.json).toEqual({
      name: "爆管预案-1",
      kind: "burst",
      features: burstFeatures(),
      edgeId: "13599"
    });
  });
  it("读取：中文预案名必须编码进路径", async () => {
    mocks.callApi.mockResolvedValue(
      success({
        name: "爆管预案/一",
        kind: "burst",
        createdAt: "2026-11-12 09:41:07",
        features: burstFeatures()
      })
    );
    await readValvePlan("爆管预案/一");
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.method).toBe("get");
    expect(req.path).toBe(
      `/gis/analysis/plans/${encodeURIComponent("爆管预案/一")}`
    );
  });
  it("读取：features 不是对象时拒绝复原分析会话", async () => {
    mocks.callApi.mockResolvedValue(
      success({ name: "旧方案", kind: "valve", createdAt: "", features: [] })
    );
    const outcome = await readValvePlan("旧方案");
    expect(outcome.ok).toBe(false);
    if (isFailure(outcome)) expect(outcome.kind).toBe("parse");
  });
  it("删除：走 DELETE 且路径编码（策略里 retries 已由上面的用例钉住为 0）", async () => {
    mocks.callApi.mockResolvedValue(success({ name: "旧方案", deleted: 1 }));
    await deleteValvePlan("旧 方案");
    const req = mocks.callApi.mock.calls[0][0];
    expect(req.opId).toBe("gis.deleteValvePlan");
    expect(req.method).toBe("delete");
    expect(req.path).toBe(
      `/gis/analysis/plans/${encodeURIComponent("旧 方案")}`
    );
  });
});
