import { describe, expect, it } from "vitest";
import type { RawFeature, RawPipeProperties, RawValvePlanRow } from "@/api/gis";
import {
  analyzeBurst,
  buildTopology,
  type BurstResult,
  type ValveRef
} from "@/shared/gis/analysis/topology";
import {
  dateStamp,
  decodeBurst,
  defaultPlanName,
  encodeBurst,
  failedValvesOf,
  planNameProblem,
  planRowsOfKind,
  planStaleness
} from "../valvePlan";
function valve(nodeId: string, over: Partial<ValveRef> = {}): ValveRef {
  return {
    nodeId,
    pointObjectId: `1${nodeId}`,
    pno: `FM-${nodeId}`,
    state: "open",
    failed: false,
    faulty: false,
    alreadyClosed: false,
    actionable: true,
    ...over
  };
}
const burst: BurstResult = {
  edgeId: "3",
  sourceNodeId: "A",
  farNodeId: "B",
  oneTimeValves: [],
  oneTimeComplete: false,
  boundaryValves: [valve("V1"), valve("V4")],
  ineffectiveValves: [valve("V9", { failed: true, actionable: false })],
  affectedEdgeIds: ["2", "3"],
  affectedNodeIds: ["A", "B", "V1"],
  isolatable: true,
  looped: false,
  stats: {
    affectedEdges: 2,
    affectedLengthM: 30,
    unknownLengthEdges: 0,
    boundaryValves: 2,
    valvesToClose: 2,
    alreadyClosedValves: 0,
    failedValves: 1
  },
  warnings: ["一次关阀不完整：两端并非都有可依赖的阀门。"]
};
function pipe(
  objectid: number,
  a: string,
  b: string
): RawFeature<RawPipeProperties> {
  return {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [116.17, 39.9],
        [116.18, 39.9]
      ]
    },
    properties: {
      OBJECTID: objectid,
      MATERIAL: null,
      D_S: null,
      ROAD: null,
      STATUS: null,
      S_POINT: a,
      E_POINT: b,
      LLENGTH: 10,
      S_DEEP: null,
      E_DEEP: null,
      S_H: null,
      E_H: null
    }
  };
}
describe("预案默认名与名字校验", () => {
  it("默认名是「爆管预案-<管段>-<本地日期>」", () => {
    expect(defaultPlanName("burst", "13599", new Date(2026, 10, 12))).toBe(
      "爆管预案-13599-20261112"
    );
    expect(defaultPlanName("valve", "13599", new Date(2026, 10, 12))).toBe(
      "关阀预案-13599-20261112"
    );
  });
  it("日期取本地，不用 toISOString（晚上存的不能标成第二天）", () => {
    const late = new Date(2026, 10, 12, 23, 30);
    expect(dateStamp(late)).toBe("20261112");
    expect(dateStamp(new Date(2026, 0, 5))).toBe("20260105");
  });
  it("没选管段时也给出可用的名字，不留空框", () => {
    expect(defaultPlanName("burst", null, new Date(2026, 10, 12))).toBe(
      "爆管预案-未选管段-20261112"
    );
  });
  it("空 / 超长 / 含斜杠就地挡下，正常名放行", () => {
    expect(planNameProblem("   ")).toContain("起个名字");
    expect(planNameProblem("名".repeat(65))).toContain("限 64 字");
    expect(planNameProblem("预案/一")).toContain("不能包含 /");
    expect(planNameProblem("爆管预案-13599-20261112")).toBeNull();
    expect(planNameProblem("  带空格的名字  ")).toBeNull();
  });
});
describe("BurstResult 编解码", () => {
  it("存 → 读逐字相等", () => {
    const decoded = decodeBurst(encodeBurst(burst));
    expect(decoded.ok).toBe(true);
    expect(decoded.result).toEqual(burst);
  });
  it("非对象内容拒绝，而不是画半张表", () => {
    for (const bad of [null, undefined, "[]", [], 42]) {
      const decoded = decodeBurst(bad);
      expect(decoded.ok, `${String(bad)} 不该被当成预案`).toBe(false);
      expect(decoded.reason).toBeTruthy();
    }
  });
  it.each([
    ["edgeId", { edgeId: "" }, "爆管管段号"],
    ["sourceNodeId", { sourceNodeId: null }, "水源侧端点号"],
    ["farNodeId", { farNodeId: 3 }, "另一端端点号"],
    ["isolatable", { isolatable: "true" }, "isolatable"],
    ["affectedEdgeIds", { affectedEdgeIds: null }, "affectedEdgeIds"],
    ["warnings 非字符串数组", { warnings: [1, 2] }, "warnings"],
    ["统计表缺失", { stats: null }, "统计表"],
    [
      "统计值不是数字",
      { stats: { ...burst.stats, affectedLengthM: "30" } },
      "affectedLengthM"
    ],
    ["围界清单不是数组", { boundaryValves: null }, "围界阀门"],
    [
      "围界条目形状不对",
      { boundaryValves: [{ nodeId: "V1", state: "开启" }] },
      "形状不对"
    ]
  ])("%s 坏了要报错", (_label, patch, keyword) => {
    const features = { ...encodeBurst(burst), ...patch };
    const decoded = decodeBurst(features);
    expect(decoded.ok).toBe(false);
    expect(decoded.reason).toContain(keyword);
  });
  it("老格式（只有阀门点数组）不会误通过——它连 edgeId 都没有", () => {
    const decoded = decodeBurst([{ id: "1", x: 100, y: 200 }]);
    expect(decoded.ok).toBe(false);
  });
});
describe("失效标记反推", () => {
  it("从 ValveRef 的 failed 标记还原节点集合，去重", () => {
    expect(failedValvesOf(burst)).toEqual(["V9"]);
    const duplicated: BurstResult = {
      ...burst,
      oneTimeValves: [valve("V9", { failed: true })]
    };
    expect(failedValvesOf(duplicated)).toEqual(["V9"]);
  });
});
describe("预案与现状的差集", () => {
  const topology = buildTopology(
    [pipe(1, "S", "V1"), pipe(2, "V1", "A"), pipe(3, "A", "B")],
    []
  );
  it("拓扑没建好：明说没法核对，不假装一致", () => {
    expect(planStaleness(burst, null)).toEqual([
      expect.stringContaining("还没装载完")
    ]);
  });
  it("爆管管段不在拓扑里：点名管段并停止后续核对", () => {
    const notes = planStaleness({ ...burst, edgeId: "999" }, topology);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("999");
    expect(notes[0]).toContain("已经找不到");
  });
  it("管段在但水源侧换了边：单独一句", () => {
    const notes = planStaleness({ ...burst, sourceNodeId: "ZZ" }, topology);
    expect(notes.some(n => n.includes("已不属于管段 3"))).toBe(true);
  });
  it("围界阀节点被删：只列存在的那几个", () => {
    const notes = planStaleness(burst, topology);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("V9");
    expect(notes[0]).not.toContain("V1");
  });
  it("完全一致时不给噪声", () => {
    const fresh = analyzeBurst(topology, {
      edgeId: "3",
      sourceNodeId: "A",
      failedValves: new Set()
    }).result;
    expect(fresh).toBeTruthy();
    expect(planStaleness(fresh!, topology)).toEqual([]);
  });
});
describe("列表按类型筛", () => {
  const row = (name: string, kind: "burst" | "valve"): RawValvePlanRow => ({
    name,
    kind,
    edgeId: "3",
    sourceNodeId: "A",
    createdAt: "2026-11-12 09:41:07",
    createdBy: "admin"
  });
  it("burst 与 valve 混存的表里只念当前这一项", () => {
    const rows = [
      row("爆1", "burst"),
      row("阀1", "valve"),
      row("爆2", "burst")
    ];
    expect(planRowsOfKind(rows, "burst").map(r => r.name)).toEqual([
      "爆1",
      "爆2"
    ]);
    expect(planRowsOfKind(rows, "valve").map(r => r.name)).toEqual(["阀1"]);
  });
});
