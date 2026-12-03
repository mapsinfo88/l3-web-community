import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import { featureCoordinates } from "@/shared/gis/layers/layerData";
import { toNumber } from "./section";
export type ValveState = "open" | "closed" | "fault" | "unknown";
export interface TopologyNode {
  readonly id: string;
  readonly synthetic: boolean;
  readonly coordinates: readonly [number, number] | null;
  readonly isValve: boolean;
  readonly valveState: ValveState | null;
  readonly pointObjectId: string | null;
  readonly pno: string | null;
}
export interface TopologyEdge {
  readonly id: string;
  readonly a: string;
  readonly b: string;
  readonly lengthM: number | null;
}
export interface TopologyStats {
  readonly nodes: number;
  readonly edges: number;
  readonly syntheticNodes: number;
  readonly orphanEdges: number;
  readonly selfLoops: number;
  readonly valves: number;
  readonly valveStates: Readonly<Record<ValveState, number>>;
  readonly pointsWithoutExpNo: number;
  readonly duplicateExpNo: number;
}
export interface Topology {
  readonly nodes: ReadonlyMap<string, TopologyNode>;
  readonly edges: ReadonlyMap<string, TopologyEdge>;
  readonly adjacency: ReadonlyMap<string, readonly string[]>;
  readonly stats: TopologyStats;
}
export const BURST_DISCLAIMER =
  "算法估算，操作前须现场核实；结果不承诺是最小割。";
export const VALVE_MODEL_NOTE =
  "阀门按节点建模：关闭一个阀视为切断经过该节点的全部连接；数据里没有阀体内部通断关系。";
const EMPTY_FAILED: ReadonlySet<string> = new Set();
function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}
export function valveStateOf(raw: unknown): ValveState {
  const value = text(raw);
  if (value === "开启") return "open";
  if (value === "关闭") return "closed";
  if (value === "故障") return "fault";
  return "unknown";
}
function firstPosition(feature: RawFeature<unknown>): [number, number] | null {
  return featureCoordinates(feature as never)[0] ?? null;
}
function lastPosition(feature: RawFeature<unknown>): [number, number] | null {
  const coordinates = featureCoordinates(feature as never);
  return coordinates[coordinates.length - 1] ?? null;
}
export function pointNodeId(
  feature: RawFeature<RawPointProperties>
): string | null {
  return text(feature.properties?.EXP_NO);
}
export function pipeEndIds(
  feature: RawFeature<RawPipeProperties>
): readonly [string | null, string | null] {
  return [text(feature.properties?.S_POINT), text(feature.properties?.E_POINT)];
}
export function pipeEdgeId(
  feature: RawFeature<RawPipeProperties>
): string | null {
  const id = feature.properties?.OBJECTID;
  return id === null || id === undefined ? null : String(id);
}
export function buildTopology(
  pipes: readonly RawFeature<RawPipeProperties>[],
  points: readonly RawFeature<RawPointProperties>[]
): Topology {
  const nodes = new Map<string, TopologyNode>();
  const valveStates: Record<ValveState, number> = {
    open: 0,
    closed: 0,
    fault: 0,
    unknown: 0
  };
  let pointsWithoutExpNo = 0;
  let duplicateExpNo = 0;
  for (const point of points) {
    const id = pointNodeId(point);
    if (!id) {
      pointsWithoutExpNo += 1;
      continue;
    }
    if (nodes.has(id)) {
      duplicateExpNo += 1;
      continue;
    }
    const isValve = point.properties?.SCODE === "阀门";
    const valveState = isValve ? valveStateOf(point.properties?.ONOFF) : null;
    if (valveState) valveStates[valveState] += 1;
    const coordinates = firstPosition(point as RawFeature<unknown>);
    nodes.set(id, {
      id,
      synthetic: false,
      coordinates,
      isValve,
      valveState,
      pointObjectId:
        point.properties?.OBJECTID === null ||
        point.properties?.OBJECTID === undefined
          ? null
          : String(point.properties.OBJECTID),
      pno: text(point.properties?.PNO)
    });
  }
  const edges = new Map<string, TopologyEdge>();
  const adjacency = new Map<string, string[]>();
  let orphanEdges = 0;
  let selfLoops = 0;
  const attach = (nodeId: string, edgeId: string): void => {
    const list = adjacency.get(nodeId);
    if (list) {
      if (!list.includes(edgeId)) list.push(edgeId);
    } else {
      adjacency.set(nodeId, [edgeId]);
    }
  };
  for (const pipe of pipes) {
    const id = pipeEdgeId(pipe);
    const [a, b] = pipeEndIds(pipe);
    if (!id || !a || !b) {
      orphanEdges += 1;
      continue;
    }
    if (edges.has(id)) continue;
    if (a === b) selfLoops += 1;
    if (!nodes.has(a)) {
      nodes.set(a, {
        id: a,
        synthetic: true,
        coordinates: firstPosition(pipe as RawFeature<unknown>),
        isValve: false,
        valveState: null,
        pointObjectId: null,
        pno: null
      });
    }
    if (!nodes.has(b)) {
      nodes.set(b, {
        id: b,
        synthetic: true,
        coordinates: lastPosition(pipe as RawFeature<unknown>),
        isValve: false,
        valveState: null,
        pointObjectId: null,
        pno: null
      });
    }
    const lengthM = toNumber(pipe.properties?.LLENGTH);
    edges.set(id, {
      id,
      a,
      b,
      lengthM: lengthM !== null && lengthM > 0 ? lengthM : null
    });
    attach(a, id);
    attach(b, id);
  }
  let valves = 0;
  let syntheticNodes = 0;
  for (const node of nodes.values()) {
    if (node.isValve) valves += 1;
    if (node.synthetic) syntheticNodes += 1;
  }
  return {
    nodes,
    edges,
    adjacency,
    stats: {
      nodes: nodes.size,
      edges: edges.size,
      syntheticNodes,
      orphanEdges,
      selfLoops,
      valves,
      valveStates,
      pointsWithoutExpNo,
      duplicateExpNo
    }
  };
}
export interface ValveRef {
  readonly nodeId: string;
  readonly pointObjectId: string | null;
  readonly pno: string | null;
  readonly state: ValveState;
  readonly failed: boolean;
  readonly faulty: boolean;
  readonly alreadyClosed: boolean;
  readonly actionable: boolean;
}
function valveRefOf(node: TopologyNode, failed: ReadonlySet<string>): ValveRef {
  const state = node.valveState ?? "unknown";
  const isFailed = failed.has(node.id);
  return {
    nodeId: node.id,
    pointObjectId: node.pointObjectId,
    pno: node.pno,
    state,
    failed: isFailed,
    faulty: state === "fault",
    alreadyClosed: state === "closed",
    actionable: state !== "closed" && state !== "fault" && !isFailed
  };
}
function blocksNow(node: TopologyNode): boolean {
  return node.isValve && node.valveState === "closed";
}
function valveAction(
  node: TopologyNode,
  failed: ReadonlySet<string>
): "stop" | "pass" {
  if (!node.isValve) return "pass";
  if (node.valveState === "closed") return "stop";
  if (node.valveState === "fault") return "pass";
  if (failed.has(node.id)) return "pass";
  return "stop";
}
function edgeOther(edge: TopologyEdge, nodeId: string): string {
  return edge.a === nodeId ? edge.b : edge.a;
}
function sumLength(
  topology: Topology,
  edgeIds: Iterable<string>
): {
  meters: number;
  unknown: number;
} {
  let meters = 0;
  let unknown = 0;
  for (const id of edgeIds) {
    const edge = topology.edges.get(id);
    if (!edge) continue;
    if (edge.lengthM === null) unknown += 1;
    else meters += edge.lengthM;
  }
  return { meters, unknown };
}
export interface ConnectivityResult {
  readonly seeds: readonly string[];
  readonly nodeIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly boundaryValves: readonly ValveRef[];
  readonly stats: {
    readonly nodes: number;
    readonly edges: number;
    readonly lengthM: number;
    readonly unknownLengthEdges: number;
    readonly valves: number;
  };
  readonly warnings: readonly string[];
}
export function analyzeConnectivity(
  topology: Topology,
  seedIds: readonly string[]
): ConnectivityResult {
  const seeds: string[] = [];
  for (const id of seedIds) {
    if (topology.nodes.has(id) && !seeds.includes(id)) seeds.push(id);
  }
  const visitedNodes = new Set<string>();
  const visitedEdges = new Set<string>();
  const boundary = new Map<string, ValveRef>();
  const warnings: string[] = [];
  const queue: string[] = [];
  let head = 0;
  for (const id of seeds) {
    visitedNodes.add(id);
    const node = topology.nodes.get(id)!;
    if (blocksNow(node)) {
      boundary.set(id, valveRefOf(node, EMPTY_FAILED));
    } else {
      queue.push(id);
    }
  }
  while (head < queue.length) {
    const id = queue[head++];
    for (const edgeId of topology.adjacency.get(id) ?? []) {
      if (visitedEdges.has(edgeId)) continue;
      const edge = topology.edges.get(edgeId);
      if (!edge) continue;
      visitedEdges.add(edgeId);
      const other = edgeOther(edge, id);
      if (other === id) continue;
      const node = topology.nodes.get(other);
      if (!node) continue;
      const firstVisit = !visitedNodes.has(other);
      visitedNodes.add(other);
      if (blocksNow(node)) {
        boundary.set(other, valveRefOf(node, EMPTY_FAILED));
        continue;
      }
      if (firstVisit) queue.push(other);
    }
  }
  if (seeds.length === 0) {
    warnings.push("拓扑里找不到起点节点（EXP_NO），先确认点选的是管点或管段。");
  } else if (seeds.length < seedIds.length) {
    warnings.push("部分起点不在拓扑里，已忽略。");
  }
  if (seeds.some(id => blocksNow(topology.nodes.get(id)!))) {
    warnings.push("起点阀门当前已关闭：它本身算连通点，但两侧不再展开。");
  }
  const length = sumLength(topology, visitedEdges);
  let valves = 0;
  for (const id of visitedNodes) {
    if (topology.nodes.get(id)?.isValve) valves += 1;
  }
  if (boundary.size > 0) {
    warnings.push(
      `连通范围在 ${boundary.size} 个已关闭阀门处终止；阀门另一侧不在此范围内。`
    );
  }
  return {
    seeds,
    nodeIds: [...visitedNodes],
    edgeIds: [...visitedEdges],
    boundaryValves: [...boundary.values()],
    stats: {
      nodes: visitedNodes.size,
      edges: visitedEdges.size,
      lengthM: length.meters,
      unknownLengthEdges: length.unknown,
      valves
    },
    warnings
  };
}
export const HOP_FALLBACK_M = 1;
export interface ShortestPathOptions {
  readonly fromNodeId: string;
  readonly toNodeId: string;
}
export interface ShortestPathSegment {
  readonly edgeId: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly lengthM: number | null;
  readonly cumulativeKnownM: number;
}
export interface ShortestPathResult {
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly reachable: boolean;
  readonly segments: readonly ShortestPathSegment[];
  readonly edgeIds: readonly string[];
  readonly nodeIds: readonly string[];
  readonly knownLengthM: number;
  readonly unknownLengthEdges: number;
  readonly searchCostM: number;
  readonly hops: number;
  readonly valvesOnPath: number;
  readonly sameComponentIgnoringValves: boolean;
  readonly boundaryClosedValves: number;
  readonly warnings: readonly string[];
}
function floodFrom(
  topology: Topology,
  start: string,
  respectClosedValves: boolean
): {
  nodes: Set<string>;
  boundary: string[];
} {
  const nodes = new Set<string>([start]);
  const boundary: string[] = [];
  const queue: string[] = [start];
  let head = 0;
  while (head < queue.length) {
    const id = queue[head++];
    const node = topology.nodes.get(id);
    if (!node) continue;
    if (respectClosedValves && blocksNow(node)) {
      boundary.push(id);
      continue;
    }
    for (const edgeId of topology.adjacency.get(id) ?? []) {
      const edge = topology.edges.get(edgeId);
      if (!edge) continue;
      const other = edgeOther(edge, id);
      if (other === id || nodes.has(other)) continue;
      nodes.add(other);
      queue.push(other);
    }
  }
  return { nodes, boundary };
}
class MinHeap {
  private readonly costs: number[] = [];
  private readonly ids: string[] = [];
  get size(): number {
    return this.costs.length;
  }
  push(cost: number, id: string): void {
    this.costs.push(cost);
    this.ids.push(id);
    let child = this.costs.length - 1;
    while (child > 0) {
      const parent = ((child + 1) >> 1) - 1;
      if (this.costs[parent] <= this.costs[child]) break;
      this.swap(child, parent);
      child = parent;
    }
  }
  pop(): {
    cost: number;
    id: string;
  } {
    const cost = this.costs[0];
    const id = this.ids[0];
    const last = this.costs.length - 1;
    this.swap(0, last);
    this.costs.pop();
    this.ids.pop();
    let parent = 0;
    for (;;) {
      const left = parent * 2 + 1;
      const right = left + 1;
      let smallest = parent;
      if (left < this.costs.length && this.costs[left] < this.costs[smallest])
        smallest = left;
      if (right < this.costs.length && this.costs[right] < this.costs[smallest])
        smallest = right;
      if (smallest === parent) break;
      this.swap(parent, smallest);
      parent = smallest;
    }
    return { cost, id };
  }
  private swap(a: number, b: number): void {
    const cost = this.costs[a];
    this.costs[a] = this.costs[b];
    this.costs[b] = cost;
    const id = this.ids[a];
    this.ids[a] = this.ids[b];
    this.ids[b] = id;
  }
}
export interface ShortestPathOutcome {
  readonly ok: boolean;
  readonly result: ShortestPathResult | null;
  readonly reason: string | null;
}
export function analyzeShortestPath(
  topology: Topology,
  options: ShortestPathOptions
): ShortestPathOutcome {
  const from = options.fromNodeId;
  const to = options.toNodeId;
  const startNode = topology.nodes.get(from);
  if (!startNode) {
    return {
      ok: false,
      result: null,
      reason: `起点 ${from} 不在拓扑里：连通路径要的是管点（有 EXP_NO），管段本身不行。`
    };
  }
  const endNode = topology.nodes.get(to);
  if (!endNode) {
    return {
      ok: false,
      result: null,
      reason: `终点 ${to} 不在拓扑里：换一个管点作终点。`
    };
  }
  const warnings: string[] = [];
  if (from === to) {
    return {
      ok: true,
      reason: null,
      result: {
        fromNodeId: from,
        toNodeId: to,
        reachable: true,
        segments: [],
        edgeIds: [],
        nodeIds: [from],
        knownLengthM: 0,
        unknownLengthEdges: 0,
        searchCostM: 0,
        hops: 0,
        valvesOnPath: 0,
        sameComponentIgnoringValves: true,
        boundaryClosedValves: 0,
        warnings: ["起点与终点是同一个节点：距离按 0 米给出。"]
      }
    };
  }
  const cost = new Map<string, number>([[from, 0]]);
  const previousEdge = new Map<string, string>();
  const previousNode = new Map<string, string>();
  const settled = new Set<string>();
  const heap = new MinHeap();
  heap.push(0, from);
  while (heap.size > 0) {
    const head = heap.pop();
    if (settled.has(head.id)) continue;
    settled.add(head.id);
    if (head.id === to) break;
    const current = topology.nodes.get(head.id);
    if (current && blocksNow(current)) continue;
    for (const edgeId of topology.adjacency.get(head.id) ?? []) {
      const edge = topology.edges.get(edgeId);
      if (!edge) continue;
      const other = edgeOther(edge, head.id);
      if (other === head.id || settled.has(other)) continue;
      const next = head.cost + (edge.lengthM ?? HOP_FALLBACK_M);
      if (cost.has(other) && cost.get(other)! <= next) continue;
      cost.set(other, next);
      previousEdge.set(other, edgeId);
      previousNode.set(other, head.id);
      heap.push(next, other);
    }
  }
  if (!settled.has(to)) {
    const ignoring = floodFrom(topology, from, false);
    const sameComponent = ignoring.nodes.has(to);
    const boundary = sameComponent ? floodFrom(topology, from, true) : null;
    if (blocksNow(startNode)) {
      warnings.push(
        "起点阀门当前处于关闭状态：水从它这里就出不去，除起点自身外到不了任何点。"
      );
    }
    if (sameComponent) {
      warnings.push(
        "起点与终点在同一分量里，但中间有已关闭的阀门把水路切断；这两点之间不通水。"
      );
    } else {
      warnings.push(
        "起点与终点不在同一连通分量里：这段管网本就断开（悬空端点或未成环都在这一支）。"
      );
    }
    return {
      ok: true,
      reason: null,
      result: {
        fromNodeId: from,
        toNodeId: to,
        reachable: false,
        segments: [],
        edgeIds: [],
        nodeIds: [],
        knownLengthM: 0,
        unknownLengthEdges: 0,
        searchCostM: 0,
        hops: 0,
        valvesOnPath: 0,
        sameComponentIgnoringValves: sameComponent,
        boundaryClosedValves: boundary ? boundary.boundary.length : 0,
        warnings
      }
    };
  }
  const reversedEdges: string[] = [];
  const reversedNodes: string[] = [to];
  let cursor = to;
  while (cursor !== from) {
    const edgeId = previousEdge.get(cursor);
    const prev = previousNode.get(cursor);
    if (!edgeId || prev === undefined) break;
    reversedEdges.push(edgeId);
    reversedNodes.push(prev);
    cursor = prev;
  }
  const edgeIds = reversedEdges.reverse();
  const nodeIds = reversedNodes.reverse();
  const segments: ShortestPathSegment[] = [];
  let cumulativeKnownM = 0;
  let unknownLengthEdges = 0;
  for (let i = 0; i < edgeIds.length; i += 1) {
    const edge = topology.edges.get(edgeIds[i])!;
    const lengthM = edge.lengthM;
    if (lengthM === null) unknownLengthEdges += 1;
    else cumulativeKnownM += lengthM;
    segments.push({
      edgeId: edge.id,
      fromNodeId: nodeIds[i],
      toNodeId: nodeIds[i + 1],
      lengthM,
      cumulativeKnownM
    });
  }
  let valvesOnPath = 0;
  for (const id of nodeIds.slice(1, -1)) {
    if (topology.nodes.get(id)?.isValve) valvesOnPath += 1;
  }
  if (unknownLengthEdges > 0) {
    warnings.push(
      `路径上 ${unknownLengthEdges} 段缺 LLENGTH：距离只累加了已知里程，寻路代价按每段 ${HOP_FALLBACK_M} m 兜底，两者口径不同。`
    );
  }
  const closedEnd = blocksNow(endNode);
  if (closedEnd) {
    warnings.push(
      "终点阀门当前处于关闭状态：路径按「到得了这个点」计算，水能不能真到这里要现场核实阀的两侧。"
    );
  }
  return {
    ok: true,
    reason: null,
    result: {
      fromNodeId: from,
      toNodeId: to,
      reachable: true,
      segments,
      edgeIds,
      nodeIds,
      knownLengthM: cumulativeKnownM,
      unknownLengthEdges,
      searchCostM: cost.get(to) ?? 0,
      hops: edgeIds.length,
      valvesOnPath,
      sameComponentIgnoringValves: true,
      boundaryClosedValves: 0,
      warnings
    }
  };
}
export interface BurstOptions {
  readonly edgeId: string;
  readonly sourceNodeId: string;
  readonly failedValves?: ReadonlySet<string>;
}
export interface BurstStats {
  readonly affectedEdges: number;
  readonly affectedLengthM: number;
  readonly unknownLengthEdges: number;
  readonly boundaryValves: number;
  readonly valvesToClose: number;
  readonly alreadyClosedValves: number;
  readonly failedValves: number;
}
export interface BurstResult {
  readonly edgeId: string;
  readonly sourceNodeId: string;
  readonly farNodeId: string;
  readonly oneTimeValves: readonly ValveRef[];
  readonly oneTimeComplete: boolean;
  readonly boundaryValves: readonly ValveRef[];
  readonly ineffectiveValves: readonly ValveRef[];
  readonly affectedEdgeIds: readonly string[];
  readonly affectedNodeIds: readonly string[];
  readonly isolatable: boolean;
  readonly looped: boolean;
  readonly stats: BurstStats;
  readonly warnings: readonly string[];
}
export interface BurstOutcome {
  readonly ok: boolean;
  readonly result: BurstResult | null;
  readonly reason: string | null;
}
export function analyzeBurst(
  topology: Topology,
  options: BurstOptions
): BurstOutcome {
  const edge = topology.edges.get(options.edgeId);
  if (!edge) {
    return {
      ok: false,
      result: null,
      reason:
        "这根管段不在拓扑里：两端端点缺失（全库 0.0175% 的悬空端点会这样），无法分析。"
    };
  }
  if (edge.a === edge.b) {
    return {
      ok: false,
      result: null,
      reason: "管段两端点相同（自环），没有两侧可分，无法点选水源侧。"
    };
  }
  if (options.sourceNodeId !== edge.a && options.sourceNodeId !== edge.b) {
    return {
      ok: false,
      result: null,
      reason: "水源侧必须点这根爆管的两端之一（图上点靠近水源的那一端）。"
    };
  }
  const failed = options.failedValves ?? EMPTY_FAILED;
  const sourceNodeId = options.sourceNodeId;
  const farNodeId = sourceNodeId === edge.a ? edge.b : edge.a;
  const warnings: string[] = [];
  const visitedNodes = new Set<string>([sourceNodeId, farNodeId]);
  const expanded = new Set<string>();
  const visitedEdges = new Set<string>();
  const boundary = new Map<string, ValveRef>();
  const ineffective = new Map<string, ValveRef>();
  const queue: string[] = [];
  let head = 0;
  const noteIneffective = (node: TopologyNode): void => {
    if (node.isValve && valveAction(node, failed) === "pass") {
      ineffective.set(node.id, valveRefOf(node, failed));
    }
  };
  for (const id of [sourceNodeId, farNodeId]) {
    const node = topology.nodes.get(id)!;
    if (valveAction(node, failed) === "stop") {
      boundary.set(id, valveRefOf(node, failed));
    } else {
      noteIneffective(node);
      expanded.add(id);
      queue.push(id);
    }
  }
  while (head < queue.length) {
    const id = queue[head++];
    for (const edgeId of topology.adjacency.get(id) ?? []) {
      if (edgeId === edge.id || visitedEdges.has(edgeId)) continue;
      const other = edgeOther(topology.edges.get(edgeId)!, id);
      visitedEdges.add(edgeId);
      if (other === id) continue;
      const node = topology.nodes.get(other);
      if (!node) continue;
      visitedNodes.add(other);
      if (valveAction(node, failed) === "stop") {
        boundary.set(other, valveRefOf(node, failed));
        continue;
      }
      noteIneffective(node);
      if (!expanded.has(other)) {
        expanded.add(other);
        queue.push(other);
      }
    }
  }
  const affectedEdgeIds = [edge.id, ...visitedEdges];
  const affectedNodeIds = [...visitedNodes];
  const boundaryValves = [...boundary.values()];
  const oneTimeValves: ValveRef[] = [];
  let oneTimeComplete = true;
  for (const id of [sourceNodeId, farNodeId]) {
    const node = topology.nodes.get(id)!;
    if (node.isValve) oneTimeValves.push(valveRefOf(node, failed));
    else oneTimeComplete = false;
    if (node.isValve && valveAction(node, failed) === "pass") {
      oneTimeComplete = false;
    }
  }
  const isolatable = boundary.size > 0;
  if (!isolatable) {
    warnings.push(
      "围界搜索没有遇到任何可关闭阀门（可能该连通块无阀），无法用阀门隔离；需要现场关停或另找水源侧。"
    );
  }
  if (!oneTimeComplete && isolatable) {
    warnings.push(
      "爆管至少一端不是可依赖阀门，一次关阀不完整；请按围界阀（二次关阀建议）操作。"
    );
  }
  const ineffectiveValves = [...ineffective.values()];
  const faultCount = ineffectiveValves.filter(valve => valve.faulty).length;
  const failedCount = ineffectiveValves.filter(valve => valve.failed).length;
  if (faultCount > 0) {
    warnings.push(
      `${faultCount} 个阀门库里状态为"故障"，规划时按失效穿透；实际操作前必须现场确认。`
    );
  }
  if (failedCount > 0) {
    warnings.push(
      `${failedCount} 个人工标记失效的阀门在围界路径上被穿透，不计入关阀清单。`
    );
  }
  const unknownState = boundaryValves.filter(
    valve => valve.state === "unknown"
  ).length;
  if (unknownState > 0) {
    warnings.push(`${unknownState} 个围界阀状态未知，关阀前须现场确认。`);
  }
  const looped = reachableIgnoringBurst(
    topology,
    farNodeId,
    sourceNodeId,
    edge.id
  );
  if (looped) {
    warnings.push(
      "断管后两侧仍通过环网连通：单靠爆管不会把用户切出去，但漏水仍需关阀隔离。"
    );
  }
  const length = sumLength(topology, affectedEdgeIds);
  const stats: BurstStats = {
    affectedEdges: affectedEdgeIds.length,
    affectedLengthM: length.meters,
    unknownLengthEdges: length.unknown,
    boundaryValves: boundaryValves.length,
    valvesToClose: boundaryValves.filter(valve => valve.actionable).length,
    alreadyClosedValves: boundaryValves.filter(valve => valve.alreadyClosed)
      .length,
    failedValves: ineffectiveValves.length
  };
  return {
    ok: true,
    reason: null,
    result: {
      edgeId: edge.id,
      sourceNodeId,
      farNodeId,
      oneTimeValves,
      oneTimeComplete,
      boundaryValves,
      ineffectiveValves,
      affectedEdgeIds,
      affectedNodeIds,
      isolatable,
      looped,
      stats,
      warnings
    }
  };
}
export function reachableIgnoringBurst(
  topology: Topology,
  from: string,
  to: string,
  burstEdgeId: string
): boolean {
  if (from === to) return true;
  const start = topology.nodes.get(from);
  if (!start || blocksNow(start)) return false;
  const visited = new Set<string>([from]);
  const queue: string[] = [from];
  let head = 0;
  while (head < queue.length) {
    const id = queue[head++];
    for (const edgeId of topology.adjacency.get(id) ?? []) {
      if (edgeId === burstEdgeId) continue;
      const edge = topology.edges.get(edgeId);
      if (!edge) continue;
      const other = edgeOther(edge, id);
      if (other === id || visited.has(other)) continue;
      if (other === to) return true;
      const node = topology.nodes.get(other);
      if (!node || blocksNow(node)) continue;
      visited.add(other);
      queue.push(other);
    }
  }
  return false;
}
