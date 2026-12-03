import { describe, expect, it } from "vitest";
import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import {
  analyzeBurst,
  analyzeConnectivity,
  analyzeShortestPath,
  buildTopology,
  HOP_FALLBACK_M,
  pipeEdgeId,
  pipeEndIds,
  pointNodeId,
  valveStateOf,
  type BurstOutcome,
  type ShortestPathOutcome,
  type Topology
} from "../topology";
function point(
  expNo: string | null,
  over: Partial<RawPointProperties> = {}
): RawFeature<RawPointProperties> {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [116.17, 39.9] },
    properties: {
      OBJECTID: 1,
      SCODE: "节点",
      FEATURE: null,
      PNO: null,
      MATERIAL: null,
      SPEC: null,
      DEEP: null,
      ROAD: null,
      ONOFF: null,
      STAURS: null,
      EXP_NO: expNo,
      ...over
    }
  };
}
function pipe(
  objectid: number,
  a: string | null,
  b: string | null,
  length: number | null = 10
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
      LLENGTH: length,
      S_DEEP: null,
      E_DEEP: null,
      S_H: null,
      E_H: null
    }
  };
}
function mainTopology(): Topology {
  const points = [
    point("SRV", { OBJECTID: 1 }),
    point("A", { OBJECTID: 2 }),
    point("B", { OBJECTID: 3 }),
    point("C", { OBJECTID: 4 }),
    point("D", { OBJECTID: 5 }),
    point("E", { OBJECTID: 6 }),
    point("F", { OBJECTID: 7 }),
    point("X", { OBJECTID: 8 }),
    point("Y", { OBJECTID: 9 }),
    point("V1", {
      OBJECTID: 201,
      SCODE: "阀门",
      ONOFF: "开启",
      PNO: "FM-001"
    }),
    point("V2", { OBJECTID: 202, SCODE: "阀门", ONOFF: "关闭", PNO: "FM-002" }),
    point("V3", { OBJECTID: 203, SCODE: "阀门", ONOFF: "故障", PNO: "FM-003" }),
    point("V4", { OBJECTID: 204, SCODE: "阀门", ONOFF: null, PNO: "FM-004" }),
    point("V5", { OBJECTID: 205, SCODE: "阀门", ONOFF: "开启", PNO: "FM-005" })
  ];
  const pipes = [
    pipe(1, "SRV", "V1", 10),
    pipe(2, "V1", "A", 20),
    pipe(3, "A", "B", 30),
    pipe(4, "B", "V2", 40),
    pipe(5, "V2", "C", 50),
    pipe(6, "C", "D", 60),
    pipe(7, "D", "V3", 70),
    pipe(8, "V3", "E", 80),
    pipe(9, "E", "V4", 90),
    pipe(10, "V4", "F", 100),
    pipe(11, "F", "G", 110),
    pipe(12, "X", "V5", 5),
    pipe(13, "V5", "Y", 6)
  ];
  return buildTopology(pipes, points);
}
function sorted(values: Iterable<string>): string[] {
  return [...values].sort();
}
function burstOk(outcome: BurstOutcome) {
  if (!outcome.ok) throw new Error("预期可分析，实际失败：" + outcome.reason);
  return outcome.result;
}
function pathOk(outcome: ShortestPathOutcome) {
  if (!outcome.ok) throw new Error("预期可计算，实际失败：" + outcome.reason);
  return outcome.result;
}
describe("建图（EXP_NO 为节点，管段为无向边）", () => {
  it("统计忠实：阀门状态四分、悬空端点补 synthetic", () => {
    const topology = mainTopology();
    expect(topology.stats.nodes).toBe(15);
    expect(topology.stats.edges).toBe(13);
    expect(topology.stats.syntheticNodes).toBe(1);
    expect(topology.stats.orphanEdges).toBe(0);
    expect(topology.stats.selfLoops).toBe(0);
    expect(topology.stats.valves).toBe(5);
    expect(topology.stats.valveStates).toEqual({
      open: 2,
      closed: 1,
      fault: 1,
      unknown: 1
    });
    const synthetic = topology.nodes.get("G");
    expect(synthetic?.synthetic).toBe(true);
    expect(synthetic?.isValve).toBe(false);
    expect(synthetic?.coordinates).toEqual([116.18, 39.9]);
  });
  it("ONOFF 只认三种字符串；空是未知，不是关闭", () => {
    expect(valveStateOf("开启")).toBe("open");
    expect(valveStateOf("关闭")).toBe("closed");
    expect(valveStateOf("故障")).toBe("fault");
    expect(valveStateOf(null)).toBe("unknown");
    expect(valveStateOf("")).toBe("unknown");
    expect(valveStateOf("开")).toBe("unknown");
  });
  it("缺端点的管段不静默丢：进 orphanEdges，不进边表", () => {
    const topology = buildTopology(
      [pipe(1, "A", null), pipe(2, "A", "B")],
      [point("A"), point("B")]
    );
    expect(topology.stats.orphanEdges).toBe(1);
    expect(topology.edges.has("1")).toBe(false);
    expect(topology.edges.has("2")).toBe(true);
  });
  it("管点缺 EXP_NO / EXP_NO 重复都计数", () => {
    const topology = buildTopology(
      [pipe(1, "A", "B")],
      [point(null), point("A"), point("A"), point("B")]
    );
    expect(topology.stats.pointsWithoutExpNo).toBe(1);
    expect(topology.stats.duplicateExpNo).toBe(1);
  });
  it("要素 → 拓扑主键的三个入口按同一口径取字符串", () => {
    expect(pointNodeId(point("JS2"))).toBe("JS2");
    expect(pointNodeId(point(null))).toBeNull();
    expect(pipeEndIds(pipe(9, "S1", "E1"))).toEqual(["S1", "E1"]);
    expect(pipeEdgeId(pipe(9, "S1", "E1"))).toBe("9");
  });
});
describe("连通（无向 BFS，只有已关闭阀门切断）", () => {
  it("从 A 出发：开到 V1 为止，关到 V2 为止", () => {
    const result = analyzeConnectivity(mainTopology(), ["A"]);
    expect(sorted(result.nodeIds)).toEqual(
      ["A", "B", "SRV", "V1", "V2"].sort()
    );
    expect(sorted(result.edgeIds)).toEqual(["1", "2", "3", "4"]);
    expect(result.boundaryValves.map(valve => valve.nodeId)).toEqual(["V2"]);
    expect(result.stats.lengthM).toBe(100);
    expect(result.stats.valves).toBe(2);
    expect(result.warnings.join(" ")).toContain("已关闭阀门");
  });
  it("从 C 出发：故障阀与未知状态阀都放行，悬空端点 G 也算连通", () => {
    const result = analyzeConnectivity(mainTopology(), ["C"]);
    expect(sorted(result.nodeIds)).toEqual(
      ["C", "D", "E", "F", "G", "V2", "V3", "V4"].sort()
    );
    expect(sorted(result.edgeIds)).toEqual(
      ["10", "11", "5", "6", "7", "8", "9"].sort()
    );
    expect(result.stats.lengthM).toBe(560);
    expect(result.boundaryValves.map(valve => valve.nodeId)).toEqual(["V2"]);
  });
  it("悬空端点自身可作起点：与 C 同属一个分量（未知阀放行）", () => {
    const result = analyzeConnectivity(mainTopology(), ["G"]);
    expect(sorted(result.nodeIds)).toEqual(
      ["C", "D", "E", "F", "G", "V2", "V3", "V4"].sort()
    );
    expect(sorted(result.edgeIds)).toEqual(
      ["10", "11", "5", "6", "7", "8", "9"].sort()
    );
  });
  it("起点是已关闭阀门：不展开，只报边界", () => {
    const result = analyzeConnectivity(mainTopology(), ["V2"]);
    expect(result.edgeIds).toEqual([]);
    expect(result.nodeIds).toEqual(["V2"]);
    expect(result.boundaryValves[0].alreadyClosed).toBe(true);
    expect(result.warnings.join(" ")).toContain("起点阀门当前已关闭");
  });
  it("两个起点（管段两端）取分量并集", () => {
    const topology = mainTopology();
    const single = analyzeConnectivity(topology, ["B"]);
    const both = analyzeConnectivity(topology, ["A", "B"]);
    expect(sorted(both.edgeIds)).toEqual(sorted(single.edgeIds));
    expect(both.seeds).toEqual(["A", "B"]);
  });
  it("起点不在拓扑里：空结果 + 说明，不抛异常", () => {
    const result = analyzeConnectivity(mainTopology(), ["NOPE"]);
    expect(result.edgeIds).toEqual([]);
    expect(result.warnings.join(" ")).toContain("找不到起点节点");
  });
});
describe("爆管围界（二次关阀建议）", () => {
  it("爆管 e3，水源侧 A：围界 V1/V2，影响 3 段 90 米", () => {
    const result = burstOk(
      analyzeBurst(mainTopology(), { edgeId: "3", sourceNodeId: "A" })
    );
    expect(result.farNodeId).toBe("B");
    expect(result.oneTimeValves).toEqual([]);
    expect(result.oneTimeComplete).toBe(false);
    expect(sorted(result.boundaryValves.map(valve => valve.nodeId))).toEqual([
      "V1",
      "V2"
    ]);
    const v1 = result.boundaryValves.find(valve => valve.nodeId === "V1")!;
    const v2 = result.boundaryValves.find(valve => valve.nodeId === "V2")!;
    expect(v1.actionable).toBe(true);
    expect(v2.alreadyClosed).toBe(true);
    expect(v2.actionable).toBe(false);
    expect(sorted(result.affectedEdgeIds)).toEqual(["2", "3", "4"]);
    expect([...result.affectedNodeIds].sort()).toEqual(["A", "B", "V1", "V2"]);
    expect(result.stats.affectedLengthM).toBe(90);
    expect(result.stats.valvesToClose).toBe(1);
    expect(result.stats.alreadyClosedValves).toBe(1);
    expect(result.isolatable).toBe(true);
    expect(result.looped).toBe(false);
    expect(result.warnings.join(" ")).toContain("一次关阀不完整");
  });
  it("爆管 e3，水源侧换成 B：围界与影响面不变，只是远端换边", () => {
    const a = burstOk(
      analyzeBurst(mainTopology(), { edgeId: "3", sourceNodeId: "A" })
    );
    const b = burstOk(
      analyzeBurst(mainTopology(), { edgeId: "3", sourceNodeId: "B" })
    );
    expect(b.sourceNodeId).toBe("B");
    expect(b.farNodeId).toBe("A");
    expect(sorted(b.affectedEdgeIds)).toEqual(sorted(a.affectedEdgeIds));
    expect(sorted(b.boundaryValves.map(v => v.nodeId))).toEqual(
      sorted(a.boundaryValves.map(v => v.nodeId))
    );
  });
  it("爆管端点本身是阀门：一次关阀集不为空，但另一端不是阀则仍不完整", () => {
    const result = burstOk(
      analyzeBurst(mainTopology(), { edgeId: "1", sourceNodeId: "SRV" })
    );
    expect(result.oneTimeValves.map(valve => valve.nodeId)).toEqual(["V1"]);
    expect(result.oneTimeValves[0].actionable).toBe(true);
    expect(result.oneTimeComplete).toBe(false);
    expect(result.boundaryValves.map(valve => valve.nodeId)).toEqual(["V1"]);
    expect(sorted(result.affectedEdgeIds)).toEqual(["1"]);
    expect(result.stats.affectedLengthM).toBe(10);
  });
  it("故障阀穿透：爆管 e7（D—V3），V3 不进围界，边界落在 V2/V4", () => {
    const result = burstOk(
      analyzeBurst(mainTopology(), { edgeId: "7", sourceNodeId: "D" })
    );
    expect(sorted(result.boundaryValves.map(valve => valve.nodeId))).toEqual([
      "V2",
      "V4"
    ]);
    expect(result.ineffectiveValves.map(valve => valve.nodeId)).toEqual(["V3"]);
    expect(sorted(result.affectedEdgeIds)).toEqual(["5", "6", "7", "8", "9"]);
    expect(result.stats.affectedLengthM).toBe(350);
    expect(result.stats.valvesToClose).toBe(1);
    expect(result.warnings.join(" ")).toContain("故障");
  });
  it("人工标记失效与库中故障同效：继续向外找阀", () => {
    const topology = buildTopology(
      [
        pipe(1, "S", "V1", 10),
        pipe(2, "V1", "A", 20),
        pipe(3, "A", "B", 30),
        pipe(4, "B", "V4", 40),
        pipe(5, "V4", "C", 50)
      ],
      [
        point("S"),
        point("A"),
        point("B"),
        point("C"),
        point("V1", { SCODE: "阀门", ONOFF: "开启" }),
        point("V4", { SCODE: "阀门", ONOFF: "开启" })
      ]
    );
    const result = burstOk(
      analyzeBurst(topology, {
        edgeId: "3",
        sourceNodeId: "A",
        failedValves: new Set(["V4"])
      })
    );
    expect(result.boundaryValves.map(valve => valve.nodeId)).toEqual(["V1"]);
    expect(result.ineffectiveValves.map(valve => valve.nodeId)).toEqual(["V4"]);
    expect(result.ineffectiveValves[0].failed).toBe(true);
    expect(sorted(result.affectedEdgeIds)).toEqual(["2", "3", "4", "5"]);
    expect(result.warnings.join(" ")).toContain("人工标记失效");
  });
  it("围界内没有阀门：报无法隔离，仍然给出影响范围", () => {
    const topology = buildTopology(
      [pipe(1, "S", "A", 10), pipe(2, "A", "B", 20)],
      [point("S"), point("A"), point("B")]
    );
    const result = burstOk(
      analyzeBurst(topology, { edgeId: "1", sourceNodeId: "S" })
    );
    expect(result.boundaryValves).toEqual([]);
    expect(result.isolatable).toBe(false);
    expect(sorted(result.affectedEdgeIds)).toEqual(["1", "2"]);
    expect(result.stats.affectedLengthM).toBe(30);
    expect(result.warnings.join(" ")).toContain("无法用阀门隔离");
  });
  it("环网：断开爆管后两侧仍通，looped=true", () => {
    const topology = buildTopology(
      [
        pipe(1, "A", "B", 10),
        pipe(2, "B", "C", 20),
        pipe(3, "C", "A", 30),
        pipe(4, "A", "V1", 40),
        pipe(5, "V1", "SRC", 50)
      ],
      [
        point("A"),
        point("B"),
        point("C"),
        point("SRC"),
        point("V1", { SCODE: "阀门", ONOFF: "开启" })
      ]
    );
    const result = burstOk(
      analyzeBurst(topology, { edgeId: "1", sourceNodeId: "A" })
    );
    expect(result.looped).toBe(true);
    expect(result.boundaryValves.map(valve => valve.nodeId)).toEqual(["V1"]);
    expect(sorted(result.affectedEdgeIds)).toEqual(["1", "2", "3", "4"]);
    expect(result.warnings.join(" ")).toContain("环网");
  });
});
describe("分析入口的拒绝口径", () => {
  it("管段不在拓扑里（缺端点）", () => {
    const outcome = analyzeBurst(mainTopology(), {
      edgeId: "999",
      sourceNodeId: "A"
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.reason).toContain("不在拓扑里");
  });
  it("水源侧不是爆管端点", () => {
    const outcome = analyzeBurst(mainTopology(), {
      edgeId: "3",
      sourceNodeId: "C"
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.reason).toContain("水源侧");
  });
  it("自环管段没有两侧", () => {
    const topology = buildTopology([pipe(1, "A", "A")], [point("A")]);
    expect(topology.stats.selfLoops).toBe(1);
    const outcome = analyzeBurst(topology, { edgeId: "1", sourceNodeId: "A" });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.reason).toContain("自环");
  });
});
describe("两点最短路径（Dijkstra 权 = LLENGTH，已关闭阀只能到达不能穿过）", () => {
  it("同分量可达：里程按段累加，且每段都在单点连通分量里（统计自洽）", () => {
    const topology = mainTopology();
    const result = pathOk(
      analyzeShortestPath(topology, { fromNodeId: "SRV", toNodeId: "B" })
    );
    expect(result.reachable).toBe(true);
    expect(result.nodeIds).toEqual(["SRV", "V1", "A", "B"]);
    expect(result.edgeIds).toEqual(["1", "2", "3"]);
    expect(result.hops).toBe(3);
    expect(result.knownLengthM).toBe(60);
    expect(result.searchCostM).toBe(60);
    expect(result.valvesOnPath).toBe(1);
    expect(result.segments.map(segment => segment.cumulativeKnownM)).toEqual([
      10, 30, 60
    ]);
    const component = analyzeConnectivity(topology, ["SRV"]);
    for (const edgeId of result.edgeIds) {
      expect(component.edgeIds).toContain(edgeId);
    }
    expect(result.knownLengthM).toBeLessThanOrEqual(component.stats.lengthM);
  });
  it("跨已关闭阀门：不通，但报出同分量 + 边界关闭阀数", () => {
    const result = pathOk(
      analyzeShortestPath(mainTopology(), {
        fromNodeId: "SRV",
        toNodeId: "C"
      })
    );
    expect(result.reachable).toBe(false);
    expect(result.sameComponentIgnoringValves).toBe(true);
    expect(result.boundaryClosedValves).toBe(1);
    expect(result.segments).toEqual([]);
    expect(result.knownLengthM).toBe(0);
    expect(result.warnings.join(" ")).toContain("已关闭的阀门");
  });
  it("终点正是一根已关闭阀：到得了，距离照给", () => {
    const result = pathOk(
      analyzeShortestPath(mainTopology(), {
        fromNodeId: "SRV",
        toNodeId: "V2"
      })
    );
    expect(result.reachable).toBe(true);
    expect(result.knownLengthM).toBe(100);
    expect(result.nodeIds).toEqual(["SRV", "V1", "A", "B", "V2"]);
    expect(result.warnings.join(" ")).toContain("终点阀门");
  });
  it("起点是已关闭阀：除自身外到不了任何点", () => {
    const result = pathOk(
      analyzeShortestPath(mainTopology(), {
        fromNodeId: "V2",
        toNodeId: "C"
      })
    );
    expect(result.reachable).toBe(false);
    expect(result.warnings.join(" ")).toContain("除起点自身外");
  });
  it("故障阀与状态空的阀照常穿过（只有「关闭」切断）", () => {
    const result = pathOk(
      analyzeShortestPath(mainTopology(), { fromNodeId: "D", toNodeId: "F" })
    );
    expect(result.reachable).toBe(true);
    expect(result.nodeIds).toEqual(["D", "V3", "E", "V4", "F"]);
    expect(result.knownLengthM).toBe(340);
    expect(result.valvesOnPath).toBe(2);
  });
  it("不在同一分量：不是阀门造成的", () => {
    const result = pathOk(
      analyzeShortestPath(mainTopology(), {
        fromNodeId: "SRV",
        toNodeId: "X"
      })
    );
    expect(result.reachable).toBe(false);
    expect(result.sameComponentIgnoringValves).toBe(false);
    expect(result.boundaryClosedValves).toBe(0);
    expect(result.warnings.join(" ")).toContain("不在同一连通分量");
  });
  it("取里程最短而不是跳数最少", () => {
    const topology = buildTopology(
      [
        pipe(1, "P", "Q", 100),
        pipe(2, "P", "R", 1),
        pipe(3, "R", "S", 1),
        pipe(4, "S", "Q", 1)
      ],
      [point("P"), point("Q"), point("R"), point("S")]
    );
    const result = pathOk(
      analyzeShortestPath(topology, { fromNodeId: "P", toNodeId: "Q" })
    );
    expect(result.nodeIds).toEqual(["P", "R", "S", "Q"]);
    expect(result.hops).toBe(3);
    expect(result.knownLengthM).toBe(3);
  });
  it("缺 LLENGTH 段：代价按 HOP_FALLBACK_M 兜底，里程不计并单独计数", () => {
    const topology = buildTopology(
      [pipe(1, "P", "Q", 10), pipe(2, "Q", "R", null)],
      [point("P"), point("Q"), point("R")]
    );
    const result = pathOk(
      analyzeShortestPath(topology, { fromNodeId: "P", toNodeId: "R" })
    );
    expect(result.knownLengthM).toBe(10);
    expect(result.unknownLengthEdges).toBe(1);
    expect(result.searchCostM).toBe(10 + HOP_FALLBACK_M);
    expect(result.segments[1].lengthM).toBeNull();
    expect(result.segments[1].cumulativeKnownM).toBe(10);
    expect(result.warnings.join(" ")).toContain("缺 LLENGTH");
  });
  it("起终同点：0 米，不算失败", () => {
    const result = pathOk(
      analyzeShortestPath(mainTopology(), {
        fromNodeId: "A",
        toNodeId: "A"
      })
    );
    expect(result.reachable).toBe(true);
    expect(result.knownLengthM).toBe(0);
    expect(result.nodeIds).toEqual(["A"]);
    expect(result.warnings.join(" ")).toContain("同一个节点");
  });
  it("端点不在拓扑里才拒绝（不可达不是错误）", () => {
    const missingStart = analyzeShortestPath(mainTopology(), {
      fromNodeId: "NOPE",
      toNodeId: "A"
    });
    expect(missingStart.ok).toBe(false);
    if (!missingStart.ok) expect(missingStart.reason).toContain("起点");
    const missingEnd = analyzeShortestPath(mainTopology(), {
      fromNodeId: "A",
      toNodeId: "NOPE"
    });
    expect(missingEnd.ok).toBe(false);
    if (!missingEnd.ok) expect(missingEnd.reason).toContain("终点");
  });
});
