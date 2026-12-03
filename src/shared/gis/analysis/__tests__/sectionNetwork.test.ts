import { describe, expect, it } from "vitest";
import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import { buildTopology } from "../topology";
import { buildLongitudinalSection } from "../section";
import {
  buildChainProfile,
  buildChainTable,
  buildCrossSection,
  buildCrossTable,
  buildSectionTable,
  chainPipes,
  chainSeriesOf,
  CHAIN_COLUMNS,
  CROSS_COLUMNS,
  CROSS_SECTION_HALF_M,
  type CutLine,
  JOINT_ELEVATION_TOLERANCE_M,
  legacySlopePercent
} from "../sectionNetwork";
const LAT0 = 39.9;
const LON0 = 116.2;
const M_PER_DEG_LAT = (Math.PI / 180) * 6378137;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((LAT0 * Math.PI) / 180);
const lonAt = (xM: number): number => LON0 + xM / M_PER_DEG_LON;
const latAt = (yM: number): number => LAT0 + yM / M_PER_DEG_LAT;
let pointId = 0;
function pipe(
  id: number,
  sPoint: string | null,
  ePoint: string | null,
  extra: Partial<RawPipeProperties> = {},
  coordinates: [number, number][] = [
    [lonAt(-10), latAt(0)],
    [lonAt(10), latAt(0)]
  ]
): RawFeature<RawPipeProperties> {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates },
    properties: {
      OBJECTID: id,
      MATERIAL: "铸铁",
      D_S: 300,
      ROAD: null,
      STATUS: "Open",
      S_POINT: sPoint,
      E_POINT: ePoint,
      LLENGTH: 10,
      S_DEEP: 1.2,
      E_DEEP: 1.4,
      S_H: 55.3,
      E_H: 55.1,
      ...extra
    }
  };
}
function node(expNo: string, scode = "节点"): RawFeature<RawPointProperties> {
  pointId += 1;
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [LON0, LAT0] },
    properties: {
      OBJECTID: pointId,
      SCODE: scode,
      FEATURE: null,
      PNO: expNo,
      MATERIAL: null,
      SPEC: null,
      DEEP: null,
      ROAD: null,
      ONOFF: scode === "阀门" ? "开启" : null,
      STAURS: null,
      EXP_NO: expNo
    }
  };
}
function topologyOf(
  pipes: RawFeature<RawPipeProperties>[],
  nodeIds: string[],
  valves: string[] = []
) {
  const points = nodeIds.map(id =>
    node(id, valves.includes(id) ? "阀门" : "节点")
  );
  return buildTopology(pipes, points);
}
function byEdge(
  pipes: RawFeature<RawPipeProperties>[]
): Map<string, RawFeature<RawPipeProperties>> {
  return new Map(
    pipes.map(feature => [String(feature.properties.OBJECTID), feature])
  );
}
describe("chainPipes：沿 S_POINT/E_POINT 双向接续", () => {
  const linePipes = [pipe(1, "A", "B"), pipe(2, "B", "C"), pipe(3, "C", "D")];
  const lineTopology = topologyOf(linePipes, ["A", "B", "C", "D"]);
  it("从一端选起：顺序即 S→E 方向，两端到头", () => {
    const chain = chainPipes(lineTopology, "1")!;
    expect(
      chain.segments.map(segment => [
        segment.edgeId,
        segment.from,
        segment.to,
        segment.reversed
      ])
    ).toEqual([
      ["1", "A", "B", false],
      ["2", "B", "C", false],
      ["3", "C", "D", false]
    ]);
    expect(chain.headStop.reason).toBe("dead-end");
    expect(chain.tailStop.reason).toBe("dead-end");
  });
  it("选中间段：上游反向补到链首，整体仍按上游→下游排", () => {
    const chain = chainPipes(lineTopology, "2")!;
    expect(
      chain.segments.map(segment => [segment.edgeId, segment.from, segment.to])
    ).toEqual([
      ["1", "A", "B"],
      ["2", "B", "C"],
      ["3", "C", "D"]
    ]);
    expect(chain.headStop.nodeId).toBe("A");
    expect(chain.tailStop.nodeId).toBe("D");
  });
  it("管段存储方向与链方向相反时标 reversed", () => {
    const pipes = [pipe(1, "A", "B"), pipe(2, "C", "B"), pipe(3, "C", "D")];
    const topology = topologyOf(pipes, ["A", "B", "C", "D"]);
    const chain = chainPipes(topology, "1")!;
    expect(
      chain.segments.map(segment => [segment.edgeId, segment.reversed])
    ).toEqual([
      ["1", false],
      ["2", true],
      ["3", false]
    ]);
  });
  it("分支不猜走向，停在该节点", () => {
    const pipes = [pipe(1, "A", "B"), pipe(2, "B", "C"), pipe(3, "B", "D")];
    const topology = topologyOf(pipes, ["A", "B", "C", "D"]);
    const chain = chainPipes(topology, "1")!;
    expect(chain.segments.map(segment => segment.edgeId)).toEqual(["1"]);
    expect(chain.tailStop.reason).toBe("branch");
    expect(chain.tailStop.candidates).toBe(2);
    expect(chain.tailStop.text).toContain("不猜走向");
  });
  it("阀门节点收口，阀后管段不进链", () => {
    const pipes = [pipe(1, "A", "V"), pipe(2, "V", "C")];
    const topology = topologyOf(pipes, ["A", "V", "C"], ["V"]);
    const chain = chainPipes(topology, "1")!;
    expect(chain.segments.map(segment => segment.edgeId)).toEqual(["1"]);
    expect(chain.tailStop.reason).toBe("valve");
    expect(chain.tailStop.text).toContain("阀门");
    expect(chain.tailStop.text).toContain("V");
  });
  it("环网走回已用管段时停下", () => {
    const pipes = [
      pipe(1, "A", "B"),
      pipe(2, "B", "C"),
      pipe(3, "C", "D"),
      pipe(4, "D", "A")
    ];
    const topology = topologyOf(pipes, ["A", "B", "C", "D"]);
    const chain = chainPipes(topology, "1")!;
    expect(chain.segments).toHaveLength(4);
    expect(chain.headStop.reason).toBe("loop");
    expect(chain.tailStop.reason).toBe("loop");
    expect(
      chain.segments.map(segment => `${segment.from}→${segment.to}`)
    ).toEqual(["B→C", "C→D", "D→A", "A→B"]);
  });
  it("段数上限截断并说明", () => {
    const pipes: RawFeature<RawPipeProperties>[] = [];
    const nodeIds: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      pipes.push(pipe(i + 1, `N${i}`, `N${i + 1}`));
      nodeIds.push(`N${i}`);
    }
    nodeIds.push("N20");
    const topology = topologyOf(pipes, nodeIds);
    const chain = chainPipes(topology, "1", 5)!;
    expect(chain.segments).toHaveLength(5);
    expect(chain.tailStop.reason).toBe("limit");
    expect(chain.tailStop.text).toContain("5");
  });
  it("缺端点管段不进拓扑，串链返回 null（界面退回单段）", () => {
    const pipes = [pipe(1, "A", null), pipe(2, "A", "B")];
    const topology = topologyOf(pipes, ["A", "B"]);
    expect(topology.edges.has("1")).toBe(false);
    expect(chainPipes(topology, "1")).toBeNull();
  });
});
describe("buildChainProfile：逐段断面与接缝", () => {
  const pipes = [
    pipe(1, "A", "B", { LLENGTH: 10, S_H: 55, E_H: 55.2 }),
    pipe(2, "B", "C", { LLENGTH: 20, S_H: 55.2, E_H: 55.6 }),
    pipe(3, "C", "D", { LLENGTH: 30, S_H: 55.6, E_H: 56 })
  ];
  const topology = topologyOf(pipes, ["A", "B", "C", "D"]);
  it("里程按 LLENGTH 累加，共享节点保留两个同里程点", () => {
    const profile = buildChainProfile(topology, "1", byEdge(pipes))!;
    expect(profile.runs.map(run => [run.stationStart, run.stationEnd])).toEqual(
      [
        [0, 10],
        [10, 30],
        [30, 60]
      ]
    );
    expect(profile.totalLengthM).toBe(60);
    expect(profile.points.map(point => point.stationM)).toEqual([
      0, 10, 10, 30, 30, 60
    ]);
    expect(profile.points[1].center).toBeCloseTo(55.2, 6);
    expect(profile.points[2].center).toBeCloseTo(55.2, 6);
  });
  it("反向段的两端读数跟着链方向换位", () => {
    const reversed = [
      pipe(1, "A", "B", { LLENGTH: 10, S_H: 55, E_H: 55.2 }),
      pipe(2, "C", "B", { LLENGTH: 20, S_H: 50, E_H: 60 })
    ];
    const graph = topologyOf(reversed, ["A", "B", "C"]);
    const profile = buildChainProfile(graph, "1", byEdge(reversed))!;
    expect(profile.runs[1].reversed).toBe(true);
    expect(profile.points[2].center).toBeCloseTo(60, 6);
    expect(profile.points[3].center).toBeCloseTo(50, 6);
    expect(profile.points[2].pointId).toBe("B");
    expect(profile.points[3].pointId).toBe("C");
  });
  it("缺 LLENGTH 时按几何长度兜底并出声", () => {
    const target = [
      pipe(1, "A", "B", { LLENGTH: null }, [
        [lonAt(-50), latAt(0)],
        [lonAt(50), latAt(0)]
      ])
    ];
    const graph = topologyOf(target, ["A", "B"]);
    const profile = buildChainProfile(graph, "1", byEdge(target))!;
    expect(profile.runs[0].lengthSource).toBe("geometry");
    expect(profile.runs[0].lengthM).toBeGreaterThan(99);
    expect(profile.runs[0].lengthM).toBeLessThan(101);
    expect(profile.lengthIsApprox).toBe(true);
    expect(profile.warnings.join("")).toContain("几何长度");
  });
  it("接缝两侧高程对不上：两个点都保留并提醒", () => {
    const mismatch = [
      pipe(1, "A", "B", { LLENGTH: 10, S_H: 55, E_H: 55.1 }),
      pipe(2, "B", "C", { LLENGTH: 20, S_H: 55.5, E_H: 56 })
    ];
    const graph = topologyOf(mismatch, ["A", "B", "C"]);
    const profile = buildChainProfile(graph, "1", byEdge(mismatch))!;
    expect(
      Math.abs(profile.points[1].center! - profile.points[2].center!)
    ).toBeGreaterThan(JOINT_ELEVATION_TOLERANCE_M);
    expect(profile.warnings.join("")).toContain("端点高程不一致");
  });
  it("高程全缺采时画不出剖面", () => {
    const blank = [pipe(1, "A", "B", { S_H: 0, E_H: 0 })];
    const graph = topologyOf(blank, ["A", "B"]);
    const profile = buildChainProfile(graph, "1", byEdge(blank))!;
    expect(profile.drawable).toBe(false);
    expect(profile.elevationRange).toBeNull();
    expect(profile.warnings.join("")).toContain("中心高程缺采");
  });
  it("series 保留缺值断口，不连假线", () => {
    const partial = [
      pipe(1, "A", "B", { S_H: 55, E_H: 0 }),
      pipe(2, "B", "C", { S_H: 55.4, E_H: 56 })
    ];
    const graph = topologyOf(partial, ["A", "B", "C"]);
    const profile = buildChainProfile(graph, "1", byEdge(partial))!;
    const series = chainSeriesOf(profile, "center");
    expect(series[1]).toEqual([10, null]);
    expect(series[2]).toEqual([10, 55.4]);
  });
});
describe("buildCrossSection：过中点的垂线与插值", () => {
  const selected = pipe(
    1,
    "S1",
    "E1",
    { S_H: 55, E_H: 55, S_DEEP: 1.2, E_DEEP: 1.2, D_S: 300 },
    [
      [lonAt(-5), latAt(0)],
      [lonAt(5), latAt(0)]
    ]
  );
  const north = pipe(
    2,
    "S2",
    "E2",
    { S_H: 50, E_H: 60, S_DEEP: 2, E_DEEP: 2, D_S: 200 },
    [
      [lonAt(-10), latAt(4)],
      [lonAt(10), latAt(4)]
    ]
  );
  const south = pipe(
    3,
    "S3",
    "E3",
    { S_H: 54, E_H: 54, S_DEEP: 1.8, E_DEEP: 1.8, D_S: 100 },
    [
      [lonAt(-10), latAt(-6)],
      [lonAt(10), latAt(-6)]
    ]
  );
  const parallel = pipe(4, "S4", "E4", { S_H: 55, E_H: 55 }, [
    [lonAt(2), latAt(-10)],
    [lonAt(2), latAt(10)]
  ]);
  it("交点按偏移排序，平行管不算相交", () => {
    const cross = buildCrossSection(selected, [
      selected,
      north,
      south,
      parallel
    ])!;
    expect(cross.items.map(item => Math.round(item.offsetM))).toEqual([
      -6, 0, 4
    ]);
    expect(cross.items.some(item => item.edgeId === "4")).toBe(false);
    expect(cross.items.find(item => item.edgeId === "1")?.selected).toBe(true);
  });
  it("半宽固定 ±15 m，锚点在中点", () => {
    const cross = buildCrossSection(selected, [selected])!;
    expect(cross.halfWidthM).toBe(CROSS_SECTION_HALF_M);
    expect(cross.anchor[0]).toBeCloseTo(LON0, 9);
    expect(cross.anchor[1]).toBeCloseTo(LAT0, 9);
  });
  it("沿管线里程线性插值中心高程与埋深", () => {
    const cross = buildCrossSection(selected, [selected, north])!;
    const item = cross.items.find(entry => entry.edgeId === "2")!;
    expect(item.fraction).toBeCloseTo(0.5, 6);
    expect(item.centerM).toBeCloseTo(55, 6);
    expect(item.crownM).toBeCloseTo(55.1, 6);
    expect(item.invertM).toBeCloseTo(54.9, 6);
    expect(item.groundM).toBeCloseTo(57.1, 6);
    expect(item.missing).toEqual([]);
  });
  it("任一端高程缺采就不插值，不猜", () => {
    const broken = pipe(
      5,
      "S5",
      "E5",
      { S_H: 0, E_H: 60, S_DEEP: 1.2, E_DEEP: 1.2 },
      [
        [lonAt(-10), latAt(2)],
        [lonAt(10), latAt(2)]
      ]
    );
    const cross = buildCrossSection(selected, [selected, broken])!;
    const item = cross.items.find(entry => entry.edgeId === "5")!;
    expect(item.centerM).toBeNull();
    expect(item.crownM).toBeNull();
    expect(item.missing).toContain("中心高程缺采");
    expect(cross.warnings.join("")).toContain("推不出中心高程");
  });
  it("疑似录错的高程不撑爆量程", () => {
    const suspect = pipe(
      6,
      "S6",
      "E6",
      { S_H: 7169, E_H: 7200, S_DEEP: 1.2, E_DEEP: 1.2 },
      [
        [lonAt(-10), latAt(3)],
        [lonAt(10), latAt(3)]
      ]
    );
    const cross = buildCrossSection(selected, [selected, suspect])!;
    const item = cross.items.find(entry => entry.edgeId === "6")!;
    expect(item.centerM).toBeNull();
    expect(item.missing).toContain("高程疑似录错");
    expect(cross.elevationRange?.[1]).toBeLessThan(100);
  });
  it("缺管径只画中心点，管顶/管底推不出", () => {
    const noPipeSize = pipe(
      7,
      "S7",
      "E7",
      { S_H: 55, E_H: 55, S_DEEP: 1.2, E_DEEP: 1.2, D_S: 0 },
      [
        [lonAt(-10), latAt(1)],
        [lonAt(10), latAt(1)]
      ]
    );
    const cross = buildCrossSection(selected, [selected, noPipeSize])!;
    const item = cross.items.find(entry => entry.edgeId === "7")!;
    expect(item.centerM).not.toBeNull();
    expect(item.crownM).toBeNull();
    expect(item.invertM).toBeNull();
    expect(item.groundM).toBeNull();
    expect(item.missing).toContain("管径缺失");
  });
  it("相交管线全缺高程时走空态，不硬造轴", () => {
    const blank = pipe(
      8,
      "S8",
      "E8",
      { S_H: 0, E_H: 0, S_DEEP: 0, E_DEEP: 0 },
      [
        [lonAt(-5), latAt(0)],
        [lonAt(5), latAt(0)]
      ]
    );
    const cross = buildCrossSection(blank, [blank])!;
    expect(cross.drawable).toBe(false);
    expect(cross.elevationRange).toBeNull();
    expect(cross.warnings.join("")).toContain("画不出横断面");
  });
  it("没有几何的管段做不出垂线", () => {
    const empty = pipe(9, "S9", "E9", {}, []);
    expect(buildCrossSection(empty, [empty])).toBeNull();
  });
});
describe("B4 自定义切割线：按用户画的线求交", () => {
  const selected = pipe(
    1,
    "S1",
    "E1",
    { S_H: 55, E_H: 55, S_DEEP: 1.2, E_DEEP: 1.2, D_S: 300 },
    [
      [lonAt(-5), latAt(0)],
      [lonAt(5), latAt(0)]
    ]
  );
  const north = pipe(
    2,
    "S2",
    "E2",
    { S_H: 50, E_H: 60, S_DEEP: 2, E_DEEP: 2, D_S: 200 },
    [
      [lonAt(-10), latAt(4)],
      [lonAt(10), latAt(4)]
    ]
  );
  const south = pipe(
    3,
    "S3",
    "E3",
    { S_H: 54, E_H: 54, S_DEEP: 1.8, E_DEEP: 1.8, D_S: 100 },
    [
      [lonAt(-10), latAt(-6)],
      [lonAt(10), latAt(-6)]
    ]
  );
  const cut: CutLine = {
    from: [lonAt(0), latAt(-8)],
    to: [lonAt(0), latAt(8)]
  };
  it("偏移从切割线起点算，量程就是线长", () => {
    const cross = buildCrossSection(selected, [selected, north, south], cut)!;
    expect(cross.mode).toBe("custom");
    expect(cross.cutLengthM).toBeCloseTo(16, 1);
    expect(cross.items.map(item => Math.round(item.offsetM))).toEqual([
      2, 8, 12
    ]);
    expect(cross.axisMin).toBe(0);
    expect(cross.axisMax).toBeCloseTo(16, 1);
    expect(cross.offsetLabel).toBe("沿切割线距起点（m）");
    expect(cross.cutLine).toEqual(cut);
  });
  it("50 m 长的线能扫到 ±15 m 垂线扫不到的那根", () => {
    const far = pipe(
      4,
      "S4",
      "E4",
      { S_H: 50, E_H: 50, S_DEEP: 1, E_DEEP: 1, D_S: 100 },
      [
        [lonAt(-10), latAt(-20)],
        [lonAt(10), latAt(-20)]
      ]
    );
    const auto = buildCrossSection(selected, [selected, far])!;
    expect(auto.items.some(item => item.edgeId === "4")).toBe(false);
    const long = buildCrossSection(selected, [selected, far], {
      from: [lonAt(0), latAt(-25)],
      to: [lonAt(0), latAt(25)]
    })!;
    expect(long.items.map(item => item.edgeId)).toContain("4");
  });
  it("两端点重合的线按误点处理，退回自动垂线并说明", () => {
    const cross = buildCrossSection(selected, [selected, north], {
      from: [lonAt(0), latAt(0)],
      to: [lonAt(0), latAt(0)]
    })!;
    expect(cross.mode).toBe("auto");
    expect(cross.warnings.join("")).toContain("退回自动垂线");
  });
  it("线范围内没有管线时说的是这条线", () => {
    const cross = buildCrossSection(selected, [selected], {
      from: [lonAt(60), latAt(60)],
      to: [lonAt(70), latAt(70)]
    })!;
    expect(cross.items).toEqual([]);
    expect(cross.warnings.join("")).toContain("切割线");
  });
});
describe("B4 断面表：列名与算式", () => {
  const straight = (
    id: number,
    from: string,
    to: string
  ): RawFeature<RawPipeProperties> =>
    pipe(
      id,
      from,
      to,
      { LLENGTH: 10, S_H: 55.3 - (id - 1) * 0.2, E_H: 55.1 - (id - 1) * 0.2 },
      [
        [lonAt(-5), latAt(0)],
        [lonAt(5), latAt(0)]
      ]
    );
  const linePipes = [
    straight(1, "A", "B"),
    straight(2, "B", "C"),
    straight(3, "C", "D")
  ];
  const lineGraph = topologyOf(linePipes, ["A", "B", "C", "D"]);
  const lineProfile = buildChainProfile(lineGraph, "1", byEdge(linePipes))!;
  it("列名是老表那几列，前后各加一列读图用的", () => {
    expect(CHAIN_COLUMNS.map(col => col.label)).toEqual([
      "里程(m)",
      "ID",
      "地面高程(m)",
      "管线高程(m)",
      "管径(mm)",
      "坡度",
      "间距(m)",
      "管段ID"
    ]);
    expect(CROSS_COLUMNS.map(col => col.label)).toEqual([
      "横向距(m)",
      "起点号",
      "终点号",
      "管类-材质",
      "管径（mm）",
      "埋深（m）",
      "管线高程（m）",
      "要素ID"
    ]);
  });
  it("坡度原文照抄：先 toFixed(2) 再除以弦长，下坡不带负号", () => {
    expect(legacySlopePercent(0.2, 10)).toBe("2%");
    expect(legacySlopePercent(-0.2, 10)).toBe("2%");
    expect(legacySlopePercent(0.126, 10)).toBe("1.3%");
    expect(legacySlopePercent(0.2, 0)).toBe("—");
  });
  it("串链表每个管点一行，行数比段数多一", () => {
    const table = buildChainTable(lineProfile);
    expect(table.rows.length).toBe(lineProfile.runs.length + 1);
    expect(table.rows.map(row => row.station)).toEqual([
      "0.00",
      "10.00",
      "20.00",
      "30.00"
    ]);
    expect(table.rows.map(row => row.point)).toEqual(["A", "B", "C", "D"]);
    expect(table.rows.map(row => row.edgeId)).toEqual(["1", "2", "3", "—"]);
  });
  it("地面高程是 管顶+埋深，管线高程是管中心", () => {
    const first = buildChainTable(lineProfile).rows[0];
    expect(first.center).toBe("55.30");
    expect(first.ground).toBe("56.65");
  });
  it("间距用弦长不是 LLENGTH：弯管那段的警告要说清两把尺", () => {
    const curved = [
      pipe(1, "A", "B", { LLENGTH: 30 }, [
        [lonAt(-5), latAt(0)],
        [lonAt(5), latAt(0)]
      ])
    ];
    const graph = topologyOf(curved, ["A", "B"]);
    const profile = buildChainProfile(graph, "1", byEdge(curved))!;
    const table = buildChainTable(profile);
    expect(table.rows[0].gap).toBe("10.00");
    expect(table.rows[0].station).toBe("0.00");
    expect(table.warnings.join("")).toContain("弯管");
  });
  it("链尾行只到管径，且管径借上一段（老 arrLinesDS[i-1] 口径）", () => {
    const table = buildChainTable(lineProfile);
    const tail = table.rows[table.rows.length - 1];
    expect(tail.slope).toBe("—");
    expect(tail.gap).toBe("—");
    expect(tail.edgeId).toBe("—");
    expect(tail.diameter).toBe(table.rows[table.rows.length - 2].diameter);
  });
  it("缺采写成未采集，疑似录错单独标出来", () => {
    const dirty = [
      pipe(1, "A", "B", { S_H: 0, E_H: 55, S_DEEP: 0, E_DEEP: 1.4 }),
      pipe(2, "B", "C", { S_H: 7169, E_H: 55, S_DEEP: 1.2, E_DEEP: 1.2 })
    ];
    const graph = topologyOf(dirty, ["A", "B", "C"]);
    const table = buildChainTable(
      buildChainProfile(graph, "1", byEdge(dirty))!
    );
    expect(table.rows[0].center).toBe("未采集");
    expect(table.rows[0].ground).toBe("未采集");
    expect(table.rows[0].slope).toBe("—");
    expect(table.rows[1].center).toBe("7169.00 ⚠");
    expect(table.rows[1].slope).toBe("—（疑似录错）");
  });
  it("表尾说合计里程与首末端点间距，后者不是各段之和", () => {
    const table = buildChainTable(lineProfile);
    expect(table.footer).toContain("合计里程 30.00 m");
    expect(lineProfile.firstLastGapM).toBeCloseTo(10, 6);
    expect(table.footer).toContain("首末端点间距 10.00 m");
  });
  it("单段两行同口径，带得上管段 ID", () => {
    const feature = linePipes[0];
    const table = buildSectionTable(
      buildLongitudinalSection(feature.properties),
      [
        [lonAt(-5), latAt(0)],
        [lonAt(5), latAt(0)]
      ],
      "1"
    );
    expect(table.rows.length).toBe(2);
    expect(table.rows[0].edgeId).toBe("1");
    expect(table.rows[0].slope).toBe("2%");
    expect(table.rows[0].gap).toBe("10.00");
    expect(table.rows[1].edgeId).toBe("—");
    expect(table.footer).toBe("首末端点间距 10.00 m");
    expect(table.warnings).toEqual([]);
  });
  it("单段没有几何就不拿 LLENGTH 冒充弦长", () => {
    const table = buildSectionTable(
      buildLongitudinalSection(linePipes[0].properties),
      null,
      "1"
    );
    expect(table.rows[0].gap).toBe("—");
    expect(table.rows[0].slope).toBe("—");
    expect(table.footer).toContain("推不出");
  });
  it("横断面表一行一个交点，未采集与疑似录错分开写", () => {
    const selected = pipe(
      1,
      "S1",
      "E1",
      { S_H: 55, E_H: 55, S_DEEP: 1.2, E_DEEP: 1.2, D_S: 300 },
      [
        [lonAt(-5), latAt(0)],
        [lonAt(5), latAt(0)]
      ]
    );
    const crossing = pipe(
      2,
      "S2",
      "E2",
      { S_H: 54, E_H: 56, S_DEEP: 2, E_DEEP: 2, D_S: 200 },
      [
        [lonAt(-10), latAt(4)],
        [lonAt(10), latAt(4)]
      ]
    );
    const suspect = pipe(
      3,
      "S3",
      "E3",
      { S_H: 7169, E_H: 7200, S_DEEP: 0, E_DEEP: 0 },
      [
        [lonAt(-10), latAt(2)],
        [lonAt(10), latAt(2)]
      ]
    );
    const table = buildCrossTable(
      buildCrossSection(selected, [selected, crossing, suspect])!
    );
    const byId = new Map(table.rows.map(row => [row.edgeId, row]));
    expect([...byId.keys()]).toEqual(["1", "3", "2"]);
    expect(byId.get("2")?.offset).toBe("4.00");
    expect(byId.get("2")?.center).toBe("55.00");
    expect(byId.get("2")?.cover).toBe("2.00");
    expect(byId.get("2")?.material).toBe("铸铁");
    expect(byId.get("2")?.from).toBe("S2");
    expect(byId.get("2")?.to).toBe("E2");
    expect(byId.get("3")?.center).toBe("—（疑似录错）");
    expect(byId.get("3")?.cover).toBe("未采集");
    expect(table.footer).toBe(
      `自动垂线 ±${CROSS_SECTION_HALF_M} m · 交点 3 个`
    );
  });
  it("切割线模式的表尾说的是这条线，不报半宽", () => {
    const selected = pipe(
      1,
      "S1",
      "E1",
      { S_H: 55, E_H: 55, S_DEEP: 1.2, E_DEEP: 1.2, D_S: 300 },
      [
        [lonAt(-5), latAt(0)],
        [lonAt(5), latAt(0)]
      ]
    );
    const table = buildCrossTable(
      buildCrossSection(selected, [selected], {
        from: [lonAt(0), latAt(-8)],
        to: [lonAt(0), latAt(8)]
      })!
    );
    expect(table.rows[0].offset).toBe("8.00");
    expect(table.footer).toContain("自定义切割线");
    expect(table.footer).not.toContain("±");
  });
});
