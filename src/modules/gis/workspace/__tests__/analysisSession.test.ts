import { beforeAll, describe, expect, it } from "vitest";
import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties,
  RawValvePlan
} from "@/api/gis";
import { buildTopology } from "@/shared/gis/analysis/topology";
import { encodeBurst } from "../valvePlan";
import {
  analysisFeatures,
  analysisReadout,
  applyCoverScope,
  applyDemolitionScope,
  applyFirePoint,
  applyRegionScope,
  bufferZoneOf,
  pickAnalysis,
  resetAnalysis,
  restorePlan,
  setBatchRadius,
  setBufferRadius,
  setFireEdge,
  setFireRadius,
  startAnalysis,
  startBufferRoad,
  toggleFailedValve,
  type AnalysisSession
} from "../analysisSession";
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
  a: string,
  b: string,
  length = 10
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
const pipes = [
  pipe(1, "S", "V1", 10),
  pipe(2, "V1", "A", 20),
  pipe(3, "A", "B", 30),
  pipe(4, "B", "V4", 40),
  pipe(5, "V4", "C", 50)
];
const points = [
  point("S", { OBJECTID: 1 }),
  point("A", { OBJECTID: 2 }),
  point("B", { OBJECTID: 3 }),
  point("C", { OBJECTID: 4 }),
  point("V1", { OBJECTID: 101, SCODE: "阀门", ONOFF: "开启", PNO: "FM-1" }),
  point("V4", { OBJECTID: 104, SCODE: "阀门", ONOFF: "开启", PNO: "FM-4" })
];
const topology = buildTopology(pipes, points);
const featureById = new Map(
  pipes.map(feature => [String(feature.properties.OBJECTID), feature])
);
const pointByNode = new Map(
  points
    .filter(feature => feature.properties.EXP_NO)
    .map(feature => [feature.properties.EXP_NO as string, feature])
);
const pick = async (
  session: AnalysisSession,
  feature: RawFeature<RawPipeProperties | RawPointProperties>
) => pickAnalysis(session, topology, feature);
describe("连通：一次点击出分量", () => {
  it("点管段取两端做种子", async () => {
    const session = await pick(
      startAnalysis("connectivity"),
      featureById.get("3")!
    );
    const view = analysisReadout(session)!;
    expect(view.step).toBe("done");
    expect([...session.connectivity!.edgeIds].sort()).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5"
    ]);
    expect(view.lines[0]).toEqual({
      label: "连通管段",
      value: "5 段",
      level: "ok"
    });
  });
  it("点管点用 EXP_NO 做种子；无 EXP_NO 时报错不崩", async () => {
    const ok = await pick(startAnalysis("connectivity"), pointByNode.get("A")!);
    expect(ok.connectivity?.seeds).toEqual(["A"]);
    const bad = await pick(startAnalysis("connectivity"), point(null));
    expect(bad.connectivity).toBeNull();
    expect(bad.error).toContain("EXP_NO");
  });
});
describe("连通：第二次点管点给出两点最短路径", () => {
  it("进门的提示同时说清两次选点各干什么", async () => {
    const hint = analysisReadout(startAnalysis("connectivity"))!.hint;
    expect(hint).toContain("无向 BFS");
    expect(hint).toContain("再点一个管点");
  });
  it("两次管点：路径出里程与明细表，分量仍是第一点的种子", async () => {
    const first = await pick(
      startAnalysis("connectivity"),
      pointByNode.get("S")!
    );
    expect(first.pathFromNodeId).toBe("S");
    expect(first.shortestPath).toBeNull();
    const firstView = analysisReadout(first)!;
    expect(firstView.lines.some(l => l.label === "两点路径")).toBe(false);
    expect(firstView.table).toBeNull();
    const second = await pick(first, pointByNode.get("C")!);
    expect(second.connectivity?.seeds).toEqual(["S"]);
    expect(second.pathToNodeId).toBe("C");
    expect(second.shortestPath?.knownLengthM).toBe(150);
    const view = analysisReadout(second)!;
    expect(view.lines.find(line => line.label === "两点路径")?.value).toBe(
      "所选起点与终点之间存在连通性，连通距离为 150 米！"
    );
    expect(view.lines.find(line => line.label === "路径段数")?.value).toBe(
      "5 段"
    );
    expect(view.table?.rows).toHaveLength(5);
    expect(view.table?.rows[4]).toEqual({
      seq: 5,
      edgeId: "5",
      from: "V4",
      to: "C",
      lengthM: 50,
      cumulativeM: 150
    });
    const component = view.lines.find(line => line.label === "合计里程");
    expect(component?.value).toBe("150 m");
  });
  it("第三次点击重新开始：路径清空，起点换成新点", async () => {
    const second = await pick(
      await pick(startAnalysis("connectivity"), pointByNode.get("S")!),
      pointByNode.get("C")!
    );
    const third = await pick(second, pointByNode.get("B")!);
    expect(third.connectivity?.seeds).toEqual(["B"]);
    expect(third.pathFromNodeId).toBe("B");
    expect(third.shortestPath).toBeNull();
    expect(third.pathToNodeId).toBeNull();
    expect(analysisReadout(third)!.hint).toContain("再点一个管点");
  });
  it("第二次点管段不算路径：管段当不了端点，重新开始", async () => {
    const first = await pick(
      startAnalysis("connectivity"),
      pointByNode.get("S")!
    );
    const session = await pick(first, featureById.get("3")!);
    expect(session.shortestPath).toBeNull();
    expect(session.pathFromNodeId).toBeNull();
    expect(session.connectivity?.seeds).toEqual(["A", "B"]);
    const hint = analysisReadout(session)!.hint;
    expect(hint).not.toContain("再点一个管点");
    expect(hint).toContain("请先点一个管点当起点");
  });
  it("重新选择把路径状态一起清掉", async () => {
    const second = await pick(
      await pick(startAnalysis("connectivity"), pointByNode.get("S")!),
      pointByNode.get("C")!
    );
    const reset = resetAnalysis(second);
    expect(reset.shortestPath).toBeNull();
    expect(reset.pathFromNodeId).toBeNull();
    expect(reset.connectivity).toBeNull();
  });
  it("跨已关闭阀门：给老文案的「不能连通」并分诊到阀门", async () => {
    const blockedTopology = buildTopology(
      [
        pipe(1, "S", "V1", 10),
        pipe(2, "V1", "A", 20),
        pipe(3, "A", "V2", 30),
        pipe(4, "V2", "C", 40)
      ],
      [
        point("S"),
        point("A"),
        point("C"),
        point("V1", { SCODE: "阀门", ONOFF: "开启" }),
        point("V2", { SCODE: "阀门", ONOFF: "关闭" })
      ]
    );
    const blockedPick = async (
      session: AnalysisSession,
      feature: RawFeature<RawPointProperties>
    ) => pickAnalysis(session, blockedTopology, feature);
    const second = await blockedPick(
      await blockedPick(startAnalysis("connectivity"), point("S")),
      point("C")
    );
    const view = analysisReadout(second)!;
    expect(view.lines.find(line => line.label === "两点路径")?.value).toBe(
      "所选起点与终点之间不能连通！"
    );
    expect(view.lines.find(line => line.label === "不通原因")?.value).toContain(
      "已关闭阀门"
    );
    expect([...(second.connectivity?.edgeIds ?? [])].sort()).toEqual([
      "1",
      "2",
      "3"
    ]);
    expect(view.table).toBeNull();
    expect(view.warnings[0]).toContain("已关闭的阀门");
    const toValve = await blockedPick(
      await blockedPick(startAnalysis("connectivity"), point("S")),
      point("V2")
    );
    expect(toValve.shortestPath?.knownLengthM).toBe(60);
    const valveView = analysisReadout(toValve)!;
    expect(valveView.lines.find(line => line.label === "两点路径")?.value).toBe(
      "所选起点与终点之间存在连通性，连通距离为 60 米！"
    );
    expect(valveView.lines.some(line => line.label === "不通原因")).toBe(false);
    expect(valveView.warnings.join(" ")).toContain("终点阀门");
  });
  it("高亮：路径 path 压在分量 connected 之上，起终点各一个", async () => {
    const second = await pick(
      await pick(startAnalysis("connectivity"), pointByNode.get("S")!),
      pointByNode.get("C")!
    );
    const features = analysisFeatures(
      second,
      new Map(pipes.map(p => [String(p.properties.OBJECTID), p])),
      pointByNode
    ) as {
      properties: {
        role: string;
      };
    }[];
    const roles = features.map(feature => feature.properties.role);
    expect(roles.filter(role => role === "path")).toHaveLength(5);
    expect(roles.filter(role => role === "connected")).toHaveLength(5);
    expect(roles.filter(role => role === "path-start")).toHaveLength(1);
    expect(roles.filter(role => role === "path-end")).toHaveLength(1);
    expect(roles.indexOf("path")).toBeGreaterThan(roles.indexOf("connected"));
  });
});
describe("爆管/关阀：两次点击（管段 → 水源侧端点）", () => {
  it("先点管段只出下一步提示，不算结果", async () => {
    const session = await pick(startAnalysis("burst"), featureById.get("3")!);
    expect(session.burstEdgeId).toBe("3");
    expect(session.burstEnds).toEqual(["A", "B"]);
    expect(session.burst).toBeNull();
    const view = analysisReadout(session)!;
    expect(view.step).toBe("pick-source");
    expect(view.hint).toContain("水源侧端点");
    expect(view.hint).toContain("A 或 B");
  });
  it("点错端点报错并保留爆管选择", async () => {
    const picked = await pick(startAnalysis("valve"), featureById.get("3")!);
    const session = await pick(picked, pointByNode.get("C")!);
    expect(session.error).toContain("不是这根爆管的端点");
    expect(session.burstEdgeId).toBe("3");
    expect(session.burst).toBeNull();
  });
  it("点对端点出围界；换另一端重算", async () => {
    const picked = await pick(startAnalysis("burst"), featureById.get("3")!);
    const session = await pick(picked, pointByNode.get("A")!);
    expect(session.error).toBeNull();
    expect(session.burst?.sourceNodeId).toBe("A");
    expect(session.burst?.farNodeId).toBe("B");
    expect(
      session.burst?.boundaryValves.map(valve => valve.nodeId).sort()
    ).toEqual(["V1", "V4"]);
    const switched = await pick(session, pointByNode.get("B")!);
    expect(switched.burst?.sourceNodeId).toBe("B");
    expect(switched.burst?.farNodeId).toBe("A");
  });
  it("第一步前点管点：提示先点爆管管段", async () => {
    const session = await pick(startAnalysis("burst"), pointByNode.get("A")!);
    expect(session.error).toContain("先点一根");
    expect(session.burstEdgeId).toBeNull();
  });
});
describe("失效阀标记：切换后重算围界", () => {
  it("V4 标记失效后围界只剩 V1，影响面扩到 C", async () => {
    const picked = await pick(startAnalysis("valve"), featureById.get("3")!);
    const session = await pick(picked, pointByNode.get("A")!);
    expect(
      session.burst?.boundaryValves.map(valve => valve.nodeId).sort()
    ).toEqual(["V1", "V4"]);
    const failed = toggleFailedValve(session, topology, "V4");
    expect(failed.failedValves).toEqual(["V4"]);
    expect(failed.burst?.boundaryValves.map(valve => valve.nodeId)).toEqual([
      "V1"
    ]);
    expect(failed.burst?.ineffectiveValves.map(valve => valve.nodeId)).toEqual([
      "V4"
    ]);
    expect([...failed.burst!.affectedEdgeIds].sort()).toEqual([
      "2",
      "3",
      "4",
      "5"
    ]);
    const restored = toggleFailedValve(failed, topology, "V4");
    expect(restored.failedValves).toEqual([]);
    expect(
      restored.burst?.boundaryValves.map(valve => valve.nodeId).sort()
    ).toEqual(["V1", "V4"]);
  });
  it("故障阀不提供失效开关（它本来就穿透）", async () => {
    const faultTopology = buildTopology(
      [pipe(1, "A", "V9")],
      [point("A"), point("V9", { SCODE: "阀门", ONOFF: "故障" })]
    );
    const session = {
      ...startAnalysis("valve"),
      burstEdgeId: "1",
      burstEnds: ["A", "V9"] as const,
      sourceNodeId: "A"
    };
    expect(toggleFailedValve(session, faultTopology, "V9")).toBe(session);
  });
  it("重置保留失效标记，只清爆管与结果", async () => {
    const failed = toggleFailedValve(
      await pick(
        await pick(startAnalysis("valve"), featureById.get("3")!),
        pointByNode.get("A")!
      ),
      topology,
      "V4"
    );
    const reset = resetAnalysis(failed);
    expect(reset.failedValves).toEqual(["V4"]);
    expect(reset.burstEdgeId).toBeNull();
    expect(reset.burst).toBeNull();
    expect(analysisReadout(reset)?.step).toBe("pick-burst");
  });
});
describe("面板读数与地图高亮", () => {
  it("爆管读数带免责口径、一次关阀不完整说明与围界清单", async () => {
    const session = await pick(
      await pick(startAnalysis("burst"), featureById.get("3")!),
      pointByNode.get("A")!
    );
    const view = analysisReadout(session)!;
    expect(view.title).toBe("爆管影响（管段 3）");
    expect(view.oneTimeText).toContain("一次关阀不完整");
    expect(view.valves.map(valve => valve.label)).toEqual([
      "阀门 FM-1",
      "阀门 FM-4"
    ]);
    expect(view.disclaimer).toContain("算法估算，操作前须现场核实");
    expect(view.lines.find(line => line.label === "影响管段")?.value).toContain(
      "含爆管本身"
    );
  });
  it("高亮要素按 role 区分爆管/影响面/围界阀/水源侧", async () => {
    const session = await pick(
      await pick(startAnalysis("valve"), featureById.get("3")!),
      pointByNode.get("A")!
    );
    const features = analysisFeatures(session, featureById, pointByNode) as {
      properties: {
        role: string;
      };
    }[];
    const roles = features.map(feature => feature.properties.role).sort();
    expect(roles).toEqual(
      [
        "affected",
        "affected",
        "boundary",
        "boundary",
        "burst",
        "far",
        "source"
      ].sort()
    );
  });
  it("连通高亮：管段 connected、起点 seed、已关闭边界阀 closed", async () => {
    const closedTopology = buildTopology(
      [pipe(1, "A", "V8"), pipe(2, "V8", "B")],
      [point("A"), point("B"), point("V8", { SCODE: "阀门", ONOFF: "关闭" })]
    );
    const session = await pickAnalysis(
      startAnalysis("connectivity"),
      closedTopology,
      featureById.get("1")!
    );
    const features = analysisFeatures(
      session,
      featureById,
      new Map([
        ["A", point("A")],
        ["V8", point("V8", { SCODE: "阀门", ONOFF: "关闭" })]
      ])
    ) as {
      properties: {
        role: string;
        nodeId?: string;
      };
    }[];
    expect(features.map(feature => feature.properties.role).sort()).toEqual([
      "closed",
      "connected",
      "seed",
      "seed"
    ]);
  });
});
const B_LAT = 39.9;
function pipeAt(
  objectid: number,
  coordinates: [number, number][],
  over: Partial<RawPipeProperties> = {}
): RawFeature<RawPipeProperties> {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates },
    properties: {
      OBJECTID: objectid,
      MATERIAL: "PE",
      D_S: 300,
      ROAD: "测试路",
      STATUS: null,
      S_POINT: "A",
      E_POINT: "B",
      LLENGTH: 100,
      S_DEEP: 1.5,
      E_DEEP: 1.2,
      S_H: 60,
      E_H: 60,
      ...over
    }
  };
}
function pointAt(
  objectid: number,
  coordinates: [number, number],
  over: Partial<RawPointProperties> = {}
): RawFeature<RawPointProperties> {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates },
    properties: {
      OBJECTID: objectid,
      SCODE: "阀门",
      FEATURE: "阀门井",
      PNO: `FM-${objectid}`,
      MATERIAL: null,
      SPEC: null,
      DEEP: null,
      ROAD: null,
      ONOFF: null,
      STAURS: null,
      EXP_NO: `N${objectid}`,
      ...over
    }
  };
}
const sourcePipe = pipeAt(1, [
  [116.17, B_LAT],
  [116.18, B_LAT]
]);
const nearPipe = pipeAt(2, [
  [116.17, B_LAT + 0.0005],
  [116.18, B_LAT + 0.0005]
]);
const farPipe = pipeAt(3, [
  [116.17, B_LAT + 0.01],
  [116.18, B_LAT + 0.01]
]);
const nearPoint = pointAt(11, [116.175, B_LAT + 0.0005]);
const bPipes = [sourcePipe, nearPipe, farPipe];
const bPoints = [nearPoint];
const bData = { pipes: bPipes, points: bPoints };
describe("覆土：范围定稿 → 核算 → 高亮", () => {
  const ring: [number, number][] = [
    [116.16, B_LAT - 0.001],
    [116.19, B_LAT - 0.001],
    [116.19, B_LAT + 0.001],
    [116.16, B_LAT + 0.001],
    [116.16, B_LAT - 0.001]
  ];
  it("未画范围时停在第一步，提示怎么发起", async () => {
    const view = analysisReadout(startAnalysis("cover"))!;
    expect(view.kind).toBe("cover");
    expect(view.step).toBe("pick-burst");
    expect(view.table).toBeNull();
    expect(view.hint).toContain("绘制范围");
  });
  it("覆土不吃地图点击（输入是范围，不是选点）", async () => {
    const session = startAnalysis("cover");
    expect(await pickAnalysis(session, null, sourcePipe, bData)).toBe(session);
  });
  it("重新选择清掉范围与结果", async () => {
    const session = await applyCoverScope(
      startAnalysis("cover"),
      ring,
      "draw",
      bPipes
    );
    const reset = resetAnalysis(session);
    expect(reset.cover).toBeNull();
    expect(reset.coverRing).toBeNull();
    expect(analysisReadout(reset)!.step).toBe("pick-burst");
  });
});
describe("缓冲：选源 → 成员 → 半径/规则重算", () => {
  it("没选源时调半径只记偏好，不报错", async () => {
    const session = await setBufferRadius(startAnalysis("buffer"), 200, bData);
    expect(session.bufferRadiusM).toBe(200);
    expect(session.buffer).toBeNull();
  });
  it("按道路名缓冲：整条路的管段并起来当源", async () => {
    const session = await startBufferRoad(
      startAnalysis("buffer"),
      "测试路",
      bData
    );
    expect(session.bufferSource!.kind).toBe("road");
    expect(session.bufferSource!.lines).toHaveLength(3);
    expect(session.buffer!.stats.pipes).toBeGreaterThanOrEqual(2);
    const missing = await startBufferRoad(
      startAnalysis("buffer"),
      "不存在的路",
      bData
    );
    expect(missing.error).toContain("没有管段");
  });
  it("重新选择清掉源与结果，保留调过的半径", async () => {
    const picked = await pickAnalysis(
      startAnalysis("buffer"),
      null,
      sourcePipe,
      bData
    );
    const tuned = await setBufferRadius(picked, 200, bData);
    const reset = resetAnalysis(tuned);
    expect(reset.buffer).toBeNull();
    expect(reset.bufferSource).toBeNull();
    expect(reset.bufferRadiusM).toBe(200);
  });
});
const batchLine: [number, number][] = [
  [116.17, B_LAT],
  [116.18, B_LAT]
];
function batchPipe(
  objectid: number,
  over: Partial<RawPipeProperties> = {},
  coordinates: [number, number][] = batchLine
): RawFeature<RawPipeProperties> {
  return pipeAt(
    objectid,
    coordinates,
    Object.assign({ S_POINT: `P${objectid}a`, E_POINT: `P${objectid}b` }, over)
  );
}
const base = batchPipe(1);
const shallow = batchPipe(2, { S_DEEP: 1.9, E_DEEP: 1.9 });
const overlapping = batchPipe(3, { S_DEEP: 1.3, E_DEEP: 1.3 });
const deep = batchPipe(4, { S_DEEP: 3, E_DEEP: 3 });
const noDeep = batchPipe(5, { S_DEEP: null, E_DEEP: null });
const noDiameter = batchPipe(6, { D_S: null });
const shared = batchPipe(7, { S_POINT: "P1a" });
const far = batchPipe(8, {}, [
  [116.17, B_LAT + 0.002],
  [116.18, B_LAT + 0.002]
]);
const batchPipes = [
  base,
  shallow,
  overlapping,
  deep,
  noDeep,
  noDiameter,
  shared,
  far
];
const batchData = { pipes: batchPipes, points: [] };
describe("垂距批量：点基准管段 → 邻域普查", () => {
  it("点管点被拒：基准线必须是管段，会话不断", async () => {
    const session = await pickAnalysis(
      startAnalysis("verticalBatch"),
      null,
      pointAt(21, [116.17, B_LAT]),
      batchData
    );
    expect(session.error).toContain("必须是一根管段");
    expect(session.batch).toBeNull();
    expect(analysisReadout(session)!.step).toBe("pick-burst");
  });
  it("半径夹到算法给的上下界，没选基准线时只记偏好", async () => {
    expect(
      await setBatchRadius(startAnalysis("verticalBatch"), 5000, batchData)
    ).toMatchObject({ batchRadiusM: 1000, batch: null, error: null });
    expect(
      await setBatchRadius(startAnalysis("verticalBatch"), 0, batchData)
    ).toMatchObject({ batchRadiusM: 1 });
  });
  it("重新选择清掉基准线与结果，保留调过的半径", async () => {
    const picked = await pickAnalysis(
      startAnalysis("verticalBatch"),
      null,
      base,
      batchData
    );
    const reset = resetAnalysis(await setBatchRadius(picked, 30, batchData));
    expect(reset.batch).toBeNull();
    expect(reset.batchBaseId).toBeNull();
    expect(reset.batchRadiusM).toBe(30);
  });
});
describe("净距批量：同一批候选，只差吃不吃埋深", () => {
  let session: AnalysisSession;
  let view: NonNullable<ReturnType<typeof analysisReadout>>;
  beforeAll(async () => {
    session = await pickAnalysis(
      startAnalysis("clearanceBatch"),
      null,
      base,
      batchData
    );
    view = analysisReadout(session)!;
  });
  it("垂距那条链才有'剔除·埋深缺采'一档", async () => {
    const vertical = analysisReadout(
      await pickAnalysis(startAnalysis("verticalBatch"), null, base, batchData)
    )!;
    expect(vertical.lines.map(item => item.label)).toContain("剔除·埋深缺采");
    expect(view.lines.map(item => item.label)).not.toContain("剔除·埋深缺采");
  });
  it("两种批量的免责段都点明与两管量测不是一套口径", async () => {
    expect(view.disclaimer).toContain("整管包络");
    expect(view.disclaimer).toContain("量测");
  });
  it("非批量分析项不带批量字段（面板据此决定控件显不显示）", async () => {
    const buffer = await pickAnalysis(
      startAnalysis("buffer"),
      null,
      sourcePipe,
      bData
    );
    expect(analysisReadout(buffer)!.batchRadiusM).toBeNull();
    expect(analysisReadout(buffer)!.batchGapLabel).toBeNull();
    const fresh = analysisReadout(startAnalysis("verticalBatch"))!;
    expect(fresh.batchRadiusM).toBe(5);
    expect(fresh.batchBaseId).toBeNull();
    expect(fresh.hint).toContain("管段");
  });
});
describe("区域综合：范围定稿 → 两页签普查 → 并集高亮", () => {
  const rPipes = [
    pipeAt(1, [
      [116.17, B_LAT],
      [116.18, B_LAT]
    ]),
    pipeAt(
      2,
      [
        [116.17, B_LAT + 0.000005],
        [116.18, B_LAT + 0.000005]
      ],
      { S_DEEP: 0.4, E_DEEP: 0.4 }
    ),
    pipeAt(
      3,
      [
        [116.17, B_LAT + 0.005],
        [116.18, B_LAT + 0.005]
      ],
      { S_DEEP: 0.5, E_DEEP: 0.5 }
    ),
    pipeAt(4, [
      [116.17, B_LAT + 0.02],
      [116.18, B_LAT + 0.02]
    ])
  ];
  const rect: [number, number][] = [
    [116.16, B_LAT - 0.01],
    [116.19, B_LAT - 0.01],
    [116.19, B_LAT + 0.01],
    [116.16, B_LAT + 0.01],
    [116.16, B_LAT - 0.01]
  ];
  const triangle: [number, number][] = [
    [116.16, B_LAT - 0.001],
    [116.19, B_LAT - 0.001],
    [116.175, B_LAT + 0.001],
    [116.16, B_LAT - 0.001]
  ];
  it("未画范围时停在第一步，提示两种画法", async () => {
    const view = analysisReadout(startAnalysis("region"))!;
    expect(view.kind).toBe("region");
    expect(view.step).toBe("pick-burst");
    expect(view.region).toBeNull();
    expect(view.table).toBeNull();
    expect(view.hint).toContain("拉框");
    expect(view.hint).toContain("手绘多边形");
  });
  it("口径段写明包络口径与计算约定、读数不承诺一致", async () => {
    const view = analysisReadout(
      await applyRegionScope(startAnalysis("region"), rect, "rect", rPipes)
    )!;
    expect(view.disclaimer).toContain("整管包络");
    expect(view.disclaimer).toContain("不承诺");
    expect(view.disclaimer).toContain("0.7");
  });
  it("区域综合不吃地图点击（输入是范围，不是选点）", async () => {
    const session = startAnalysis("region");
    expect(await pickAnalysis(session, null, sourcePipe, bData)).toBe(session);
  });
  it("重新选择清掉范围、形态与结果", async () => {
    const reset = resetAnalysis(
      await applyRegionScope(
        startAnalysis("region"),
        triangle,
        "polygon",
        rPipes
      )
    );
    expect(reset.region).toBeNull();
    expect(reset.regionRing).toBeNull();
    expect(reset.regionScope).toBeNull();
    expect(analysisReadout(reset)!.step).toBe("pick-burst");
  });
  it("非区域项不带 region 字段（工作台据此决定画哪个面板）", async () => {
    expect(analysisReadout(startAnalysis("cover"))!.region).toBeNull();
    expect(
      analysisReadout(
        await applyCoverScope(startAnalysis("cover"), rect, "draw", rPipes)
      )!.region
    ).toBeNull();
  });
});
describe("火灾：点火灾点 → 消防栓清单 + 最近管影响域", () => {
  const F_LAT = 39.9102;
  const center: [number, number] = [116.1999, 39.91];
  const fPipes = [
    pipeAt(
      11,
      [
        [116.1988, F_LAT],
        [116.1994, F_LAT]
      ],
      { S_POINT: "V1", E_POINT: "A", LLENGTH: 51 }
    ),
    pipeAt(
      12,
      [
        [116.1994, F_LAT],
        [116.2002, F_LAT]
      ],
      { S_POINT: "A", E_POINT: "B", LLENGTH: 68 }
    ),
    pipeAt(
      13,
      [
        [116.2002, F_LAT],
        [116.2006, F_LAT]
      ],
      { S_POINT: "B", E_POINT: "V3", LLENGTH: 34 }
    ),
    pipeAt(
      14,
      [
        [116.2006, F_LAT],
        [116.2014, F_LAT]
      ],
      { S_POINT: "V3", E_POINT: "C", LLENGTH: 68 }
    ),
    pipeAt(
      15,
      [
        [116.2014, F_LAT],
        [116.202, F_LAT]
      ],
      { S_POINT: "C", E_POINT: "V2", LLENGTH: 51 }
    )
  ];
  const fPoints = [
    pointAt(201, [116.1988, F_LAT], {
      EXP_NO: "V1",
      SCODE: "阀门",
      ONOFF: "开启",
      PNO: "FM-V1"
    }),
    pointAt(202, [116.1994, F_LAT], { EXP_NO: "A", SCODE: "节点" }),
    pointAt(203, [116.2002, F_LAT], { EXP_NO: "B", SCODE: "节点" }),
    pointAt(204, [116.2006, F_LAT], {
      EXP_NO: "V3",
      SCODE: "阀门",
      ONOFF: "开启",
      PNO: "FM-V3"
    }),
    pointAt(205, [116.2014, F_LAT], { EXP_NO: "C", SCODE: "节点" }),
    pointAt(206, [116.202, F_LAT], {
      EXP_NO: "V2",
      SCODE: "阀门",
      ONOFF: "开启",
      PNO: "FM-V2"
    }),
    pointAt(210, [116.1999, 39.9101], {
      EXP_NO: "XH-1",
      PNO: "P-1",
      SCODE: "消防栓"
    }),
    pointAt(211, [116.2003, 39.91], { EXP_NO: "XH-2", SCODE: "消防栓" }),
    pointAt(212, [116.1999, 39.9115], { EXP_NO: "XH-3", SCODE: "消防栓" }),
    pointAt(213, center, { EXP_NO: "SK-1", SCODE: "水库" }),
    pointAt(214, [116.1999, 39.91005], { EXP_NO: "V9", SCODE: "阀门" })
  ];
  const fData = { pipes: fPipes, points: fPoints };
  const fTopology = buildTopology(fPipes, fPoints);
  const fPipeIndex = new Map(
    fPipes.map(p => [String(p.properties.OBJECTID), p])
  );
  const fPointIndex = new Map(
    fPoints.map(p => [p.properties.EXP_NO as string, p])
  );
  const lit = async (topology: typeof fTopology | null = fTopology) =>
    applyFirePoint(startAnalysis("fire"), center, fData, topology);
  it("未点火灾点：停在第一步，但半径已经可改", async () => {
    const view = analysisReadout(startAnalysis("fire"))!;
    expect(view.kind).toBe("fire");
    expect(view.step).toBe("pick-burst");
    expect(view.table).toBeNull();
    expect(view.fire).toEqual({ radiusM: 100, result: null });
    expect(view.hint).toContain("手输经纬度");
    expect(view.hint).toContain("100 m");
  });
  it("半径夹到算法上下界；没点火灾点时只记偏好", async () => {
    expect(
      (await setFireRadius(await lit(), 0, fData, fTopology)).fireRadiusM
    ).toBe(1);
    expect(
      (await setFireRadius(await lit(), 999999, fData, fTopology)).fireRadiusM
    ).toBe(50000);
    const preferred = await setFireRadius(
      startAnalysis("fire"),
      250,
      fData,
      fTopology
    );
    expect(preferred.fireRadiusM).toBe(250);
    expect(preferred.fire).toBeNull();
    expect(analysisReadout(preferred)!.fire).toEqual({
      radiusM: 250,
      result: null
    });
  });
  it("查询半径域走 bufferZoneOf（与缓冲同一条贴图通道），未点火灾点时不给域", async () => {
    expect(bufferZoneOf(await lit())).toEqual({
      lines: [],
      points: [center],
      radiusM: 100
    });
    expect(bufferZoneOf(startAnalysis("fire"))).toBeNull();
  });
  it("手输坐标非法：报错不静默，也不把坏坐标当成火灾点", async () => {
    const bad = await applyFirePoint(
      startAnalysis("fire"),
      [Number.NaN, 39.91],
      fData,
      fTopology
    );
    expect(bad.error).toContain("有效数字");
    expect(bad.fireCenter).toBeNull();
    expect(bad.fire).toBeNull();
  });
  it("火灾不吃要素点击（输入是图上任意一点，不是库里某个要素）", async () => {
    const session = startAnalysis("fire");
    expect(await pickAnalysis(session, fTopology, fPipes[1], fData)).toBe(
      session
    );
  });
  it("重新选择清掉火灾点、结果与手选，保留调过的半径", async () => {
    const reset = resetAnalysis(
      await setFireRadius(
        await setFireEdge(await lit(), "14", fData, fTopology),
        200,
        fData,
        fTopology
      )
    );
    expect(reset.fireCenter).toBeNull();
    expect(reset.fire).toBeNull();
    expect(reset.fireEdgeId).toBeNull();
    expect(reset.fireRadiusM).toBe(200);
    expect(analysisReadout(reset)!.step).toBe("pick-burst");
  });
  it("非火灾项不带 fire 字段（工作台据此决定画哪个面板）", async () => {
    expect(analysisReadout(startAnalysis("region"))!.fire).toBeNull();
    expect(analysisReadout(startAnalysis("buffer"))!.fire).toBeNull();
    expect(
      analysisFeatures(startAnalysis("fire"), fPipeIndex, fPointIndex)
    ).toEqual([]);
  });
});
describe("范围拆迁：手绘多边形定稿 → 三页签 → 裁剪段高亮", () => {
  const line11: [number, number][] = [
    [116.15, B_LAT],
    [116.2, B_LAT]
  ];
  const line12: [number, number][] = [
    [116.17, B_LAT + 0.002],
    [116.18, B_LAT + 0.002]
  ];
  const dPipes = [
    pipeAt(11, line11),
    pipeAt(12, line12),
    pipeAt(13, [
      [116.3, B_LAT],
      [116.31, B_LAT]
    ])
  ];
  const dPoints = [
    pointAt(21, [116.17, B_LAT + 0.005]),
    pointAt(22, [116.3, B_LAT + 0.005])
  ];
  const dData = { pipes: dPipes, points: dPoints };
  const dRect: [number, number][] = [
    [116.16, B_LAT - 0.01],
    [116.19, B_LAT - 0.01],
    [116.19, B_LAT + 0.01],
    [116.16, B_LAT + 0.01],
    [116.16, B_LAT - 0.01]
  ];
  it("未画范围时停在第一步，提示只有手绘多边形一种画法", async () => {
    const view = analysisReadout(startAnalysis("demolition"))!;
    expect(view.kind).toBe("demolition");
    expect(view.step).toBe("pick-burst");
    expect(view.demolition).toBeNull();
    expect(view.table).toBeNull();
    expect(view.hint).toContain("手绘多边形");
  });
  it("环退化（拿不到闭合的至少四个坐标）不静默出空表，报错让用户重画", async () => {
    const none = await applyDemolitionScope(
      startAnalysis("demolition"),
      null,
      dData
    );
    expect(none.error).toContain("范围没画成");
    expect(none.demolition).toBeNull();
    const three = await applyDemolitionScope(
      startAnalysis("demolition"),
      [
        [116.16, B_LAT - 0.01],
        [116.19, B_LAT - 0.01],
        [116.19, B_LAT + 0.01]
      ],
      dData
    );
    expect(three.error).toContain("范围没画成");
    expect(three.demolition).toBeNull();
  });
  it("点图不改会话：拆迁的输入是范围，不是要素", async () => {
    const session = await applyDemolitionScope(
      startAnalysis("demolition"),
      dRect,
      dData
    );
    expect(await pickAnalysis(session, topology, dPipes[2])).toBe(session);
  });
  it("重新选择把结果与环一起清掉（残留环会继续高亮上一轮的范围）", async () => {
    const session = await applyDemolitionScope(
      startAnalysis("demolition"),
      dRect,
      dData
    );
    const reset = resetAnalysis(session);
    expect(reset.demolition).toBeNull();
    expect(reset.demolitionRing).toBeNull();
    expect(analysisReadout(reset)!.step).toBe("pick-burst");
  });
});
describe("预案回放：只回放快照，改标记才回到现算", () => {
  let picked: AnalysisSession;
  let live: AnalysisSession;
  beforeAll(async () => {
    picked = await pick(startAnalysis("burst"), featureById.get("3")!);
    live = await pick(picked, pointByNode.get("A")!);
  });
  const planOf = (
    name: string,
    features: Record<string, unknown>
  ): RawValvePlan => ({
    name,
    kind: "burst",
    edgeId: "3",
    sourceNodeId: "A",
    createdAt: "2026-11-12 09:41:07",
    createdBy: "admin",
    features
  });
  it("灌回会话：两端与结果按存的来，并标上来源", async () => {
    const session = restorePlan(
      startAnalysis("burst"),
      planOf("爆管预案-3", encodeBurst(live.burst!)),
      topology
    );
    expect(session.error).toBeNull();
    expect(session.burstEdgeId).toBe("3");
    expect(session.burstEnds).toEqual(["A", "B"]);
    expect(session.sourceNodeId).toBe("A");
    expect(session.burst).toEqual(live.burst);
    expect(session.planSource).toEqual({
      name: "爆管预案-3",
      createdAt: "2026-11-12 09:41:07"
    });
    expect(session.planNotes).toEqual([]);
  });
  it("不重算：存的那张表围界只有一个阀，回放出来就只有一个", async () => {
    const staleOnly = {
      ...encodeBurst(live.burst!),
      boundaryValves: [live.burst!.boundaryValves[0]]
    };
    const session = restorePlan(
      startAnalysis("valve"),
      planOf("旧方案", staleOnly),
      topology
    );
    expect(session.burst?.boundaryValves).toHaveLength(1);
    expect(session.burst?.boundaryValves.map(valve => valve.nodeId)).toEqual([
      "V1"
    ]);
  });
  it("改一次失效标记就转成现算：来源标记同时清掉", async () => {
    const restored = restorePlan(
      startAnalysis("burst"),
      planOf("爆管预案-3", encodeBurst(live.burst!)),
      topology
    );
    const toggled = toggleFailedValve(restored, topology, "V4");
    expect(toggled.planSource).toBeNull();
    expect(toggled.planNotes).toEqual([]);
    expect(toggled.burst?.boundaryValves.map(v => v.nodeId)).toEqual(["V1"]);
  });
  it("存过的失效标记反推回来，回放后直接改标记不会丢历史", async () => {
    const withFailed = {
      ...encodeBurst(live.burst!),
      ineffectiveValves: [
        { ...live.burst!.boundaryValves[1], failed: true, actionable: false }
      ]
    };
    const session = restorePlan(
      startAnalysis("burst"),
      planOf("带失效标记", withFailed),
      topology
    );
    expect(session.failedValves).toEqual(["V4"]);
  });
  it("内容坏了：报错，屏上原有结果不动", async () => {
    const session = restorePlan(
      live,
      planOf("坏预案", { edgeId: "3" }),
      topology
    );
    expect(session.error).toContain("预案内容缺");
    expect(session.burst).toEqual(live.burst);
    expect(session.planSource).toBeNull();
  });
  it("管段已不在拓扑里：仍然回放，但点名它对不上现状", async () => {
    const session = restorePlan(
      startAnalysis("burst"),
      planOf("老爆点", encodeBurst(live.burst!)),
      buildTopology([pipe(9, "X", "Y")], [])
    );
    expect(session.burst).toEqual(live.burst);
    expect(session.planNotes.join("")).toContain("在当前拓扑里已经找不到了");
  });
  it("灌进别的分析项：拒绝，不画不相干的高亮", async () => {
    const session = restorePlan(
      startAnalysis("connectivity"),
      planOf("爆管预案-3", encodeBurst(live.burst!)),
      topology
    );
    expect(session.error).toContain("只有爆管影响与关阀建议");
    expect(session.burst).toBeNull();
  });
  it("重新选择清掉快照身份", async () => {
    const restored = restorePlan(
      startAnalysis("burst"),
      planOf("爆管预案-3", encodeBurst(live.burst!)),
      topology
    );
    const reset = resetAnalysis(restored);
    expect(reset.planSource).toBeNull();
    expect(reset.planNotes).toEqual([]);
    expect(reset.burst).toBeNull();
  });
  it("新会话没有快照身份（面板据此决定念不念「来自预案」）", async () => {
    const fresh = startAnalysis("burst");
    expect(fresh.planSource).toBeNull();
    expect(fresh.planNotes).toEqual([]);
  });
});
describe("选中的那一个：白晕只归用户点选的要素", () => {
  type Marked = {
    geometry: unknown;
    properties: {
      role: string;
      selected?: number;
    };
  };
  const marked = (session: AnalysisSession): Marked[] =>
    analysisFeatures(session, featureById, pointByNode) as Marked[];
  const lit = (session: AnalysisSession): string[] =>
    marked(session)
      .filter(feature => feature.properties.selected === 1)
      .map(feature => feature.properties.role)
      .sort();
  it("爆管只点第一下：选中的管段先上图，不再是点了没反应", async () => {
    const features = marked(
      await pick(startAnalysis("burst"), featureById.get("3")!)
    );
    expect(features.map(feature => feature.properties.role)).toEqual(["burst"]);
    expect(features[0].properties.selected).toBe(1);
  });
  it("爆管点满两次：晕归爆管段与水源侧端点，影响面/远端/围界阀都不归", async () => {
    const session = await pick(
      await pick(startAnalysis("burst"), featureById.get("3")!),
      pointByNode.get("A")!
    );
    expect(lit(session)).toEqual(["burst", "source"]);
  });
  it("连通点管段：分量里被点的那一根带晕，其余同为 connected 不带", async () => {
    const session = await pick(
      startAnalysis("connectivity"),
      featureById.get("3")!
    );
    const litOnes = marked(session).filter(
      feature => feature.properties.selected === 1
    );
    expect(litOnes).toHaveLength(1);
    expect(litOnes[0].properties.role).toBe("connected");
    expect(litOnes[0].geometry).toEqual(featureById.get("3")!.geometry);
  });
  it("连通两点路径：起终两个管点各带一次晕", async () => {
    const session = await pick(
      await pick(startAnalysis("connectivity"), pointByNode.get("A")!),
      pointByNode.get("C")!
    );
    expect(lit(session)).toEqual(["path-end", "path-start", "seed"]);
  });
  it("点完管段再点管点：上一轮的管段身份清掉，只剩这次的起点", async () => {
    const first = await pick(
      startAnalysis("connectivity"),
      featureById.get("3")!
    );
    expect(first.connectSeedEdgeId).toBe("3");
    const second = await pick(first, pointByNode.get("A")!);
    expect(second.connectSeedEdgeId).toBeNull();
    expect(lit(second)).toEqual(["seed"]);
  });
  it("换一项分析：管段身份随会话一起清零，不会把晕留到上一根上", async () => {
    const first = await pick(
      startAnalysis("connectivity"),
      featureById.get("3")!
    );
    expect(resetAnalysis(first).connectSeedEdgeId).toBeNull();
  });
  it("批量：晕归基准线，不达标的邻管不带", async () => {
    const session = await pickAnalysis(
      startAnalysis("verticalBatch"),
      null,
      featureById.get("3")!,
      { pipes, points }
    );
    const features = marked(session);
    expect(features.map(feature => feature.properties.role)).toContain(
      "batch-base"
    );
    expect(lit(session)).toEqual(["batch-base"]);
  });
  it("缓冲：晕归源；源同时是「距离 0 的命中」时也不重复发光", async () => {
    const session = await pickAnalysis(
      startAnalysis("buffer"),
      null,
      featureById.get("3")!,
      { pipes, points }
    );
    const features = marked(session);
    expect(
      features.some(feature => feature.properties.role === "buffer-hit")
    ).toBe(true);
    expect(lit(session)).toEqual(["buffer-source"]);
  });
  it("范围三项不带晕：那圈黄本身就是选区，不是选中的要素", async () => {
    const ring = [
      [116.16, 39.89],
      [116.19, 39.89],
      [116.19, 39.91],
      [116.16, 39.91],
      [116.16, 39.89]
    ] as [number, number][];
    const cover = await applyCoverScope(
      startAnalysis("cover"),
      ring,
      "draw",
      pipes
    );
    expect(cover.cover?.stats.total).toBeGreaterThan(0);
    expect(
      marked(cover).some(feature => feature.properties.selected === 1)
    ).toBe(false);
    const region = await applyRegionScope(
      startAnalysis("region"),
      ring,
      "polygon",
      pipes
    );
    expect(region.region?.stats.total).toBeGreaterThan(0);
    expect(
      marked(region).some(feature => feature.properties.selected === 1)
    ).toBe(false);
    const demolition = await applyDemolitionScope(
      startAnalysis("demolition"),
      ring,
      {
        pipes,
        points
      }
    );
    expect(demolition.demolition?.pipes.length).toBeGreaterThan(0);
    expect(
      marked(demolition).some(feature => feature.properties.selected === 1)
    ).toBe(false);
  });
  it("关阀建议与爆管同一条选点语义：晕归选的那根与选的那一端", async () => {
    const session = await pick(
      await pick(startAnalysis("valve"), featureById.get("3")!),
      pointByNode.get("A")!
    );
    expect(session.error).toBeNull();
    expect(lit(session)).toEqual(["burst", "source"]);
  });
  it("预案灌回也带晕：回放出来的爆管段同样是「用户挑的那一根」", async () => {
    const live = await pick(
      await pick(startAnalysis("valve"), featureById.get("3")!),
      pointByNode.get("A")!
    );
    const session = restorePlan(
      startAnalysis("valve"),
      {
        name: "关阀预案-3",
        kind: "valve",
        edgeId: "3",
        sourceNodeId: "A",
        createdAt: "2026-11-13 10:00:00",
        createdBy: "admin",
        features: encodeBurst(live.burst!)
      },
      topology
    );
    expect(session.error).toBeNull();
    expect(lit(session)).toEqual(["burst", "source"]);
  });
  it("净距批量与垂距批量一样：晕归基准管段", async () => {
    const session = await pickAnalysis(
      startAnalysis("clearanceBatch"),
      null,
      featureById.get("3")!,
      { pipes, points }
    );
    expect(session.batchBaseId).toBe("3");
    expect(lit(session)).toEqual(["batch-base"]);
  });
  it("缓冲选管点：晕归那个点，距离 0 的自身命中不抢", async () => {
    const session = await pickAnalysis(
      startAnalysis("buffer"),
      null,
      points[0],
      {
        pipes,
        points
      }
    );
    expect(session.bufferSource!.kind).toBe("point");
    expect(session.error).toBeNull();
    expect(lit(session)).toEqual(["buffer-source"]);
  });
});
