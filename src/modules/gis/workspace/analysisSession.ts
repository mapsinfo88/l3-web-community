import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties,
  RawValvePlan
} from "@/api/gis";
import { decodeBurst, failedValvesOf, planStaleness } from "./valvePlan";
import {
  BURST_DISCLAIMER,
  VALVE_MODEL_NOTE,
  analyzeBurst,
  analyzeConnectivity,
  analyzeShortestPath,
  pipeEdgeId,
  pointNodeId,
  type BurstResult,
  type ConnectivityResult,
  type ShortestPathResult,
  type Topology,
  type ValveRef,
  type ValveState
} from "@/shared/gis/analysis/topology";
import {
  DEFAULT_BUFFER_RADIUS_M,
  clampBufferRadius,
  type BufferMembership,
  type BufferResult,
  type BufferSource
} from "@/shared/gis/analysis/spi";
import { featureCoordinates } from "@/shared/gis/layers/layerData";
import type { BufferZoneState } from "@/shared/gis/map/bufferZoneOverlay";
import {
  DEFAULT_BATCH_RADIUS_M,
  clampBatchRadius,
  type ClearanceBatchResult,
  type ClearanceBatchStats,
  type HorizontalBatchRow,
  type VerticalBatchRow
} from "@/shared/gis/analysis/spi";
import { CLEARANCE_LIMITS, type Position } from "@/shared/gis/analysis/measure";
import {
  DEFAULT_FIRE_RADIUS_M,
  clampFireRadius,
  type CoverResult,
  type DemolitionResult,
  type FireResult,
  type RegionSweepResult
} from "@/shared/gis/analysis/spi";
import {
  ENGINE_MODE,
  getAnalysisEngine
} from "@/shared/gis/analysis/engineProvider";
import type { AnalysisKind } from "./modes";
import type { ReadoutLine } from "./measureSession";
export interface AnalysisData {
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly points: readonly RawFeature<RawPointProperties>[];
}
export interface AnalysisSession {
  readonly kind: AnalysisKind;
  readonly burstEdgeId: string | null;
  readonly burstEnds: readonly [string, string] | null;
  readonly sourceNodeId: string | null;
  readonly failedValves: readonly string[];
  readonly connectivity: ConnectivityResult | null;
  readonly pathFromNodeId: string | null;
  readonly pathToNodeId: string | null;
  readonly connectSeedEdgeId: string | null;
  readonly shortestPath: ShortestPathResult | null;
  readonly burst: BurstResult | null;
  readonly cover: CoverResult | null;
  readonly coverRing: readonly Position[] | null;
  readonly coverScope: "draw" | "viewport" | null;
  readonly region: RegionSweepResult | null;
  readonly regionRing: readonly Position[] | null;
  readonly regionScope: "rect" | "polygon" | null;
  readonly fireCenter: Position | null;
  readonly fire: FireResult | null;
  readonly fireRadiusM: number;
  readonly fireEdgeId: string | null;
  readonly demolition: DemolitionResult | null;
  readonly demolitionRing: readonly Position[] | null;
  readonly bufferSource: BufferSource | null;
  readonly buffer: BufferResult | null;
  readonly bufferRadiusM: number;
  readonly bufferMembership: BufferMembership;
  readonly batchBaseId: string | null;
  readonly batch: BatchOutcome | null;
  readonly batchRadiusM: number;
  readonly planSource: {
    name: string;
    createdAt: string;
  } | null;
  readonly planNotes: readonly string[];
  readonly error: string | null;
}
export interface BatchRow {
  readonly id: string;
  readonly material: string | null;
  readonly diameterMm: number;
  readonly startCoverM: number | null;
  readonly endCoverM: number | null;
  readonly centerGapM: number;
  readonly gapM: number;
  readonly standardM: number;
  readonly compliant: boolean;
  readonly overlapping: boolean;
}
export interface BatchOutcome {
  readonly rows: readonly BatchRow[];
  readonly stats: ClearanceBatchStats;
  readonly baseId: string;
  readonly usable: boolean;
}
type BatchPair = VerticalBatchRow | HorizontalBatchRow;
function toBatchOutcome<Row extends BatchPair>(
  result: ClearanceBatchResult<Row>,
  gapOf: (row: Row) => number
): BatchOutcome {
  return {
    rows: result.rows.map(row => ({
      id: row.id,
      material: row.material,
      diameterMm: row.diameterMm,
      startCoverM: row.startCoverM,
      endCoverM: row.endCoverM,
      centerGapM: row.centerGapM,
      gapM: gapOf(row),
      standardM: row.standardM,
      compliant: row.compliant,
      overlapping: row.overlapping
    })),
    stats: result.stats,
    baseId: result.baseline[0],
    usable: result.baseline[1]
  };
}
export function isBatchKind(
  kind: AnalysisKind
): kind is "verticalBatch" | "clearanceBatch" {
  return kind === "verticalBatch" || kind === "clearanceBatch";
}
export function isPlanKind(kind: AnalysisKind): kind is "burst" | "valve" {
  return kind === "burst" || kind === "valve";
}
export function needsTopology(kind: AnalysisKind): boolean {
  return (
    kind === "connectivity" ||
    kind === "burst" ||
    kind === "valve" ||
    kind === "fire"
  );
}
export function startAnalysis(kind: AnalysisKind): AnalysisSession {
  return {
    kind,
    burstEdgeId: null,
    burstEnds: null,
    sourceNodeId: null,
    failedValves: [],
    connectivity: null,
    pathFromNodeId: null,
    pathToNodeId: null,
    connectSeedEdgeId: null,
    shortestPath: null,
    burst: null,
    cover: null,
    coverRing: null,
    coverScope: null,
    region: null,
    regionRing: null,
    regionScope: null,
    fireCenter: null,
    fire: null,
    fireRadiusM: DEFAULT_FIRE_RADIUS_M,
    fireEdgeId: null,
    demolition: null,
    demolitionRing: null,
    bufferSource: null,
    buffer: null,
    bufferRadiusM: DEFAULT_BUFFER_RADIUS_M,
    bufferMembership: "intersects",
    batchBaseId: null,
    batch: null,
    batchRadiusM: DEFAULT_BATCH_RADIUS_M,
    planSource: null,
    planNotes: [],
    error: null
  };
}
function failedSet(session: AnalysisSession): ReadonlySet<string> {
  return new Set(session.failedValves);
}
function recomputeBurst(
  session: AnalysisSession,
  topology: Topology
): AnalysisSession {
  if (!session.burstEdgeId || !session.sourceNodeId) return session;
  const outcome = analyzeBurst(topology, {
    edgeId: session.burstEdgeId,
    sourceNodeId: session.sourceNodeId,
    failedValves: failedSet(session)
  });
  const next = { ...session, planSource: null, planNotes: [] };
  return outcome.result
    ? { ...next, burst: outcome.result, error: null }
    : { ...next, burst: null, error: outcome.reason };
}
export function restorePlan(
  session: AnalysisSession,
  plan: RawValvePlan,
  topology: Topology | null
): AnalysisSession {
  if (session.kind !== "burst" && session.kind !== "valve") {
    return { ...session, error: "只有爆管影响与关阀建议两项存预案。" };
  }
  const decoded = decodeBurst(plan.features);
  if (!decoded.ok || !decoded.result) {
    return { ...session, error: decoded.reason };
  }
  const result = decoded.result;
  return {
    ...session,
    burstEdgeId: result.edgeId,
    burstEnds: [result.sourceNodeId, result.farNodeId],
    sourceNodeId: result.sourceNodeId,
    failedValves: failedValvesOf(result),
    burst: result,
    planSource: { name: plan.name, createdAt: plan.createdAt },
    planNotes: planStaleness(result, topology),
    error: null
  };
}
export async function pickAnalysis(
  session: AnalysisSession,
  topology: Topology | null,
  feature: RawFeature<RawPipeProperties | RawPointProperties>,
  data?: AnalysisData
): Promise<AnalysisSession> {
  const isPoint = feature.geometry.type === "Point";
  if (
    session.kind === "cover" ||
    session.kind === "region" ||
    session.kind === "demolition" ||
    session.kind === "fire"
  ) {
    return session;
  }
  if (session.kind === "buffer") {
    if (!data) {
      return { ...session, error: "管网数据还没装载，缓冲暂不可用。" };
    }
    const id = String(feature.properties.OBJECTID);
    const raw = isPoint
      ? data.points.find(point => String(point.properties.OBJECTID) === id)
      : data.pipes.find(pipe => String(pipe.properties.OBJECTID) === id);
    const positions = featureCoordinates(
      (raw ?? feature) as RawFeature<unknown>
    );
    if (isPoint) {
      const position = positions[0];
      if (!position) {
        return { ...session, error: "这个管点没有坐标，无法作为缓冲对象。" };
      }
      const props = ((raw ?? feature) as RawFeature<RawPointProperties>)
        .properties;
      return runBuffer(
        session,
        {
          kind: "point",
          id,
          label: `管点 ${props.PNO ?? props.EXP_NO ?? id}`,
          lines: [],
          points: [position]
        },
        data
      );
    }
    if (positions.length < 2) {
      return { ...session, error: "这根管段几何缺失，无法作为缓冲对象。" };
    }
    return runBuffer(
      session,
      { kind: "pipe", id, label: `管段 ${id}`, lines: [positions], points: [] },
      data
    );
  }
  if (isBatchKind(session.kind)) {
    if (!data) {
      return { ...session, error: "管网数据还没装载，批量普查暂不可用。" };
    }
    if (isPoint) {
      return {
        ...session,
        error:
          "基准线必须是一根管段——批量普查比的是两根管之间的净距，管点没有这条线。"
      };
    }
    const id = String(feature.properties.OBJECTID);
    const raw = data.pipes.find(
      pipe => String(pipe.properties.OBJECTID) === id
    );
    if (!raw) {
      return {
        ...session,
        error: "这根管段不在已装载的管网里，无法作为基准线，换一根点试试。"
      };
    }
    return runBatch(session, raw, data.pipes);
  }
  if (!topology) {
    return { ...session, error: "管线与管点还没装载完，分析暂不可用。" };
  }
  if (session.kind === "connectivity") {
    if (isPoint) {
      const nodeId = pointNodeId(feature as RawFeature<RawPointProperties>);
      if (!nodeId) {
        return { ...session, error: "这个管点没有 EXP_NO，无法作为拓扑起点。" };
      }
      if (session.pathFromNodeId && !session.shortestPath) {
        const outcome = analyzeShortestPath(topology, {
          fromNodeId: session.pathFromNodeId,
          toNodeId: nodeId
        });
        if (!outcome.ok) {
          return { ...session, error: outcome.reason };
        }
        return {
          ...session,
          pathToNodeId: nodeId,
          shortestPath: outcome.result,
          connectSeedEdgeId: null,
          error: null
        };
      }
      return {
        ...session,
        connectivity: analyzeConnectivity(topology, [nodeId]),
        pathFromNodeId: nodeId,
        pathToNodeId: null,
        connectSeedEdgeId: null,
        shortestPath: null,
        error: null
      };
    }
    const edgeId = pipeEdgeId(feature as RawFeature<RawPipeProperties>);
    const edge = edgeId ? topology.edges.get(edgeId) : null;
    if (!edge) {
      return {
        ...session,
        error: "这根管段端点缺失，不在拓扑里，无法计算连通范围。"
      };
    }
    return {
      ...session,
      connectivity: analyzeConnectivity(topology, [edge.a, edge.b]),
      pathFromNodeId: null,
      pathToNodeId: null,
      connectSeedEdgeId: edge.id,
      shortestPath: null,
      error: null
    };
  }
  if (!isPoint) {
    const edgeId = pipeEdgeId(feature as RawFeature<RawPipeProperties>);
    const edge = edgeId ? topology.edges.get(edgeId) : null;
    if (!edge) {
      return {
        ...session,
        error: "这根管段端点缺失，不在拓扑里，无法作为爆管点。"
      };
    }
    return {
      ...session,
      burstEdgeId: edge.id,
      burstEnds: [edge.a, edge.b],
      sourceNodeId: null,
      burst: null,
      error: null
    };
  }
  if (!session.burstEdgeId || !session.burstEnds) {
    return {
      ...session,
      error: "先点一根要分析的爆管管段，再点它的水源侧端点。"
    };
  }
  const nodeId = pointNodeId(feature as RawFeature<RawPointProperties>);
  if (!nodeId || !session.burstEnds.includes(nodeId)) {
    return {
      ...session,
      error: `点的不是这根爆管的端点；请点 ${session.burstEnds[0]} 或 ${session.burstEnds[1]}（靠近水源的那一端）。`
    };
  }
  return recomputeBurst(
    { ...session, sourceNodeId: nodeId, error: null },
    topology
  );
}
async function runBuffer(
  session: AnalysisSession,
  source: BufferSource,
  data: AnalysisData
): Promise<AnalysisSession> {
  return {
    ...session,
    bufferSource: source,
    buffer: await getAnalysisEngine().analyzeBuffer({
      source,
      radiusM: session.bufferRadiusM,
      membership: session.bufferMembership,
      pipes: data.pipes,
      points: data.points
    }),
    error: null
  };
}
export async function applyCoverScope(
  session: AnalysisSession,
  ring: readonly Position[] | null,
  scope: "draw" | "viewport",
  pipes: readonly RawFeature<RawPipeProperties>[]
): Promise<AnalysisSession> {
  if (!ring || ring.length < 4) {
    return { ...session, error: "范围没画成（面积太小），请重新拉框。" };
  }
  const cover = await getAnalysisEngine().analyzeCoverDepth({ pipes, ring });
  return {
    ...session,
    cover,
    coverRing: ring,
    coverScope: scope,
    error:
      cover.stats.total === 0
        ? "范围内没有管段：换个范围，或先确认管线图层已勾选。"
        : null
  };
}
export async function applyRegionScope(
  session: AnalysisSession,
  ring: readonly Position[] | null,
  scope: "rect" | "polygon",
  pipes: readonly RawFeature<RawPipeProperties>[]
): Promise<AnalysisSession> {
  if (!ring || ring.length < 4) {
    return {
      ...session,
      error: "范围没画成（面积太小），请重新拉框或重画多边形。"
    };
  }
  const region = await getAnalysisEngine().analyzeRegionSweep({ pipes, ring });
  return {
    ...session,
    region,
    regionRing: ring,
    regionScope: scope,
    error:
      region.stats.total === 0
        ? "范围内没有管段：换个范围，或先确认管线图层已勾选。"
        : null
  };
}
export async function applyDemolitionScope(
  session: AnalysisSession,
  ring: readonly Position[] | null,
  data: AnalysisData
): Promise<AnalysisSession> {
  if (!ring || ring.length < 4) {
    return {
      ...session,
      error: "范围没画成（少于三个顶点），请重新手绘多边形。"
    };
  }
  const demolition = await getAnalysisEngine().analyzeDemolition({
    points: data.points,
    pipes: data.pipes,
    ring
  });
  return {
    ...session,
    demolition,
    demolitionRing: ring,
    error:
      demolition.stats.pointTotal === 0 && demolition.stats.pipeTotal === 0
        ? "范围内没有管点也没有管线：换个范围，或先确认管线与管点图层已勾选。"
        : null
  };
}
async function runFire(
  session: AnalysisSession,
  data: AnalysisData,
  topology: Topology | null
): Promise<AnalysisSession> {
  if (!session.fireCenter) return session;
  const fire = await getAnalysisEngine().analyzeFire({
    center: session.fireCenter,
    radiusM: session.fireRadiusM,
    pipes: data.pipes,
    points: data.points,
    topology,
    edgeId: session.fireEdgeId
  });
  return { ...session, fire, error: null };
}
export async function applyFirePoint(
  session: AnalysisSession,
  center: Position,
  data: AnalysisData,
  topology: Topology | null
): Promise<AnalysisSession> {
  if (!Number.isFinite(center[0]) || !Number.isFinite(center[1])) {
    return {
      ...session,
      error: "火灾点坐标不是有效数字，请重新点图或检查经纬度。"
    };
  }
  return runFire(
    { ...session, fireCenter: center, fireEdgeId: null },
    data,
    topology
  );
}
export async function setFireRadius(
  session: AnalysisSession,
  radiusM: number,
  data: AnalysisData,
  topology: Topology | null
): Promise<AnalysisSession> {
  const next = { ...session, fireRadiusM: clampFireRadius(radiusM) };
  return next.fireCenter ? runFire(next, data, topology) : next;
}
export async function setFireEdge(
  session: AnalysisSession,
  edgeId: string | null,
  data: AnalysisData,
  topology: Topology | null
): Promise<AnalysisSession> {
  const next = { ...session, fireEdgeId: edgeId };
  return next.fireCenter ? runFire(next, data, topology) : next;
}
export async function setBufferRadius(
  session: AnalysisSession,
  radiusM: number,
  data: AnalysisData
): Promise<AnalysisSession> {
  const next = { ...session, bufferRadiusM: clampBufferRadius(radiusM) };
  return next.bufferSource ? runBuffer(next, next.bufferSource, data) : next;
}
export async function setBufferMembership(
  session: AnalysisSession,
  membership: BufferMembership,
  data: AnalysisData
): Promise<AnalysisSession> {
  const next = { ...session, bufferMembership: membership };
  return next.bufferSource ? runBuffer(next, next.bufferSource, data) : next;
}
export async function startBufferRoad(
  session: AnalysisSession,
  road: string,
  data: AnalysisData
): Promise<AnalysisSession> {
  const lines = data.pipes
    .filter(pipe => pipe.properties.ROAD === road)
    .map(pipe => featureCoordinates(pipe as RawFeature<unknown>))
    .filter(line => line.length >= 2);
  if (!lines.length) {
    return { ...session, error: `道路「${road}」下没有管段，换一条路试试。` };
  }
  return runBuffer(
    session,
    { kind: "road", id: road, label: `道路 ${road}`, lines, points: [] },
    data
  );
}
async function runBatch(
  session: AnalysisSession,
  baseline: RawFeature<RawPipeProperties>,
  pipes: readonly RawFeature<RawPipeProperties>[]
): Promise<AnalysisSession> {
  const vertical = session.kind === "verticalBatch";
  const engine = getAnalysisEngine();
  const batch = vertical
    ? toBatchOutcome(
        await engine.analyzeBatch({
          kind: "vertical",
          baseline,
          pipes,
          radiusM: session.batchRadiusM
        }),
        row => row.verticalM
      )
    : toBatchOutcome(
        await engine.analyzeBatch({
          kind: "horizontal",
          baseline,
          pipes,
          radiusM: session.batchRadiusM
        }),
        row => row.horizontalM
      );
  return {
    ...session,
    batchBaseId: batch.baseId,
    batch,
    error: batchError(batch, session.batchRadiusM, vertical)
  };
}
function batchError(
  batch: BatchOutcome,
  radiusM: number,
  needsCover: boolean
): string | null {
  if (!batch.usable) {
    return needsCover
      ? "这根基准管段缺埋深或缺管径（或埋深疑似脏值 >6 m），建不出整管包络；换一根作基准。"
      : "这根基准管段缺管径，算不出水平净距；换一根作基准。";
  }
  if (batch.rows.length) return null;
  return batch.stats.scanned <= 1
    ? `半径 ${meters(radiusM)} 邻域内没有其它管段：把半径调大，或换一根管子。`
    : "邻域内的管段全部被剔除（与基准线共端点，或缺埋深/管径），见上方计数。";
}
export async function setBatchRadius(
  session: AnalysisSession,
  radiusM: number,
  data: AnalysisData
): Promise<AnalysisSession> {
  const next = { ...session, batchRadiusM: clampBatchRadius(radiusM) };
  if (!next.batchBaseId) return next;
  const baseline = data.pipes.find(
    pipe => String(pipe.properties.OBJECTID) === next.batchBaseId
  );
  return baseline ? runBatch(next, baseline, data.pipes) : next;
}
export function toggleFailedValve(
  session: AnalysisSession,
  topology: Topology,
  nodeId: string
): AnalysisSession {
  const node = topology.nodes.get(nodeId);
  if (!node?.isValve || node.valveState === "fault") return session;
  const failed = new Set(session.failedValves);
  if (failed.has(nodeId)) failed.delete(nodeId);
  else failed.add(nodeId);
  return recomputeBurst({ ...session, failedValves: [...failed] }, topology);
}
export function resetAnalysis(session: AnalysisSession): AnalysisSession {
  return {
    ...session,
    burstEdgeId: null,
    burstEnds: null,
    sourceNodeId: null,
    connectivity: null,
    pathFromNodeId: null,
    pathToNodeId: null,
    connectSeedEdgeId: null,
    shortestPath: null,
    burst: null,
    cover: null,
    coverRing: null,
    coverScope: null,
    region: null,
    regionRing: null,
    regionScope: null,
    fireCenter: null,
    fire: null,
    fireEdgeId: null,
    demolition: null,
    demolitionRing: null,
    bufferSource: null,
    buffer: null,
    batchBaseId: null,
    batch: null,
    planSource: null,
    planNotes: [],
    error: null
  };
}
export function bufferZoneOf(
  session: AnalysisSession | null
): BufferZoneState | null {
  if (!session) return null;
  if (session.kind === "buffer" && session.bufferSource) {
    return {
      lines: session.bufferSource.lines,
      points: session.bufferSource.points,
      radiusM: session.bufferRadiusM
    };
  }
  if (session.kind === "fire" && session.fireCenter) {
    return {
      lines: [],
      points: [session.fireCenter],
      radiusM: session.fireRadiusM
    };
  }
  return null;
}
function selectionOf(session: AnalysisSession): {
  edges: Set<string>;
  nodes: Set<string>;
} {
  const edges = new Set<string>();
  const nodes = new Set<string>();
  if (session.kind === "burst" || session.kind === "valve") {
    if (session.burstEdgeId) edges.add(session.burstEdgeId);
    if (session.sourceNodeId) nodes.add(session.sourceNodeId);
  }
  if (session.kind === "connectivity") {
    if (session.connectSeedEdgeId) edges.add(session.connectSeedEdgeId);
    if (session.pathFromNodeId) nodes.add(session.pathFromNodeId);
    if (session.pathToNodeId) nodes.add(session.pathToNodeId);
  }
  if (session.kind === "fire") {
    const edgeId = session.fireEdgeId ?? session.fire?.burst?.edgeId;
    if (edgeId) edges.add(edgeId);
  }
  if (
    session.kind === "buffer" &&
    session.bufferSource &&
    session.bufferSource.kind !== "road"
  ) {
    if (session.bufferSource.kind === "pipe")
      edges.add(session.bufferSource.id);
  }
  if (isBatchKind(session.kind) && session.batchBaseId) {
    edges.add(session.batchBaseId);
  }
  return { edges, nodes };
}
export function analysisFeatures(
  session: AnalysisSession | null,
  pipes: ReadonlyMap<string, RawFeature<RawPipeProperties>>,
  points: ReadonlyMap<string, RawFeature<RawPointProperties>>
): unknown[] {
  if (!session) return [];
  const features: unknown[] = [];
  const selection = selectionOf(session);
  const mark = (on: boolean): Record<string, number> =>
    on ? { selected: 1 } : {};
  const line = (
    id: string,
    role: string,
    extra: Record<string, unknown> = {}
  ): void => {
    const feature = pipes.get(id);
    if (feature) {
      features.push({
        type: "Feature",
        geometry: feature.geometry,
        properties: { role, ...mark(selection.edges.has(id)), ...extra }
      });
    }
  };
  const valve = (valveRef: ValveRef, role: string): void => {
    const feature = points.get(valveRef.nodeId);
    if (feature) {
      features.push({
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          role,
          nodeId: valveRef.nodeId,
          ...mark(selection.nodes.has(valveRef.nodeId))
        }
      });
    }
  };
  if (session.kind === "cover") {
    if (session.coverRing) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [session.coverRing] },
        properties: { role: "cover-scope" }
      });
    }
    for (const row of session.cover?.rows ?? []) {
      if (!row.compliant) line(row.id, "cover-bad");
    }
    return features;
  }
  if (session.kind === "region") {
    if (session.regionRing) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [session.regionRing] },
        properties: { role: "region-scope" }
      });
    }
    const bad = new Set<string>();
    for (const row of session.region?.pairs ?? []) {
      bad.add(row.idA);
      bad.add(row.idB);
    }
    for (const row of session.region?.covers ?? []) bad.add(row.id);
    for (const id of bad) line(id, "region-bad");
    return features;
  }
  if (session.kind === "demolition") {
    if (session.demolitionRing) {
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [session.demolitionRing] },
        properties: { role: "demolition-scope" }
      });
    }
    for (const row of session.demolition?.pipes ?? []) {
      for (const piece of row.pieces) {
        features.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: piece.points },
          properties: { role: "demolition-pipe", id: row.id }
        });
      }
    }
    for (const row of session.demolition?.points ?? []) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: row.position },
        properties: { role: "demolition-point", nodeId: row.expNo ?? row.id }
      });
    }
    return features;
  }
  if (session.kind === "fire") {
    const fire = session.fire;
    const burst = fire?.burst ?? null;
    const affected = new Set(burst?.affectedEdgeIds ?? []);
    for (const row of fire?.pipes ?? []) {
      if (!affected.has(row.id)) line(row.id, "fire-pipe");
    }
    if (burst) {
      for (const edgeId of burst.affectedEdgeIds) {
        if (edgeId !== burst.edgeId) line(edgeId, "affected");
      }
      line(burst.edgeId, "burst");
    }
    for (const row of fire?.hydrants ?? []) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: row.position },
        properties: { role: "fire-hydrant", nodeId: row.expNo }
      });
    }
    if (burst) {
      const end = (nodeId: string, role: string): void => {
        const feature = points.get(nodeId);
        if (feature) {
          features.push({
            type: "Feature",
            geometry: feature.geometry,
            properties: { role, nodeId }
          });
        }
      };
      end(burst.sourceNodeId, "source");
      if (burst.farNodeId !== burst.sourceNodeId) end(burst.farNodeId, "far");
      for (const valveRef of burst.boundaryValves) {
        valve(valveRef, valveRef.alreadyClosed ? "closed" : "boundary");
      }
      for (const valveRef of burst.ineffectiveValves) {
        valve(valveRef, "ineffective");
      }
    }
    if (session.fireCenter) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: session.fireCenter },
        properties: { role: "fire-center", ...mark(true) }
      });
    }
    return features;
  }
  if (session.kind === "buffer") {
    const source = session.bufferSource;
    for (const hit of session.buffer?.pipeHits ?? []) {
      line(hit.id, "buffer-hit", { selected: 0 });
    }
    for (const hit of session.buffer?.pointHits ?? []) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: hit.position },
        properties: { role: "buffer-hit", nodeId: hit.nodeId }
      });
    }
    if (source) {
      if (source.kind === "pipe") line(source.id, "buffer-source");
      if (source.kind === "point" && source.points[0]) {
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: source.points[0] },
          properties: { role: "buffer-source", ...mark(true) }
        });
      }
      if (source.kind === "road") {
        for (const geometry of source.lines) {
          features.push({
            type: "Feature",
            geometry: { type: "LineString", coordinates: geometry },
            properties: { role: "buffer-source", ...mark(true) }
          });
        }
      }
    }
    return features;
  }
  if (isBatchKind(session.kind)) {
    if (session.batchBaseId) line(session.batchBaseId, "batch-base");
    for (const row of session.batch?.rows ?? []) {
      if (!row.compliant) line(row.id, "batch-bad");
    }
    return features;
  }
  if (session.connectivity) {
    for (const edgeId of session.connectivity.edgeIds) {
      line(edgeId, "connected");
    }
    for (const seed of session.connectivity.seeds) {
      const feature = points.get(seed);
      if (feature) {
        features.push({
          type: "Feature",
          geometry: feature.geometry,
          properties: {
            role: "seed",
            nodeId: seed,
            ...mark(selection.nodes.has(seed))
          }
        });
      }
    }
    for (const valveRef of session.connectivity.boundaryValves) {
      valve(valveRef, "closed");
    }
    const path = session.shortestPath;
    if (path) {
      for (const edgeId of path.edgeIds) {
        line(edgeId, "path");
      }
      const endpoint = (nodeId: string, role: string): void => {
        const feature = points.get(nodeId);
        if (feature) {
          features.push({
            type: "Feature",
            geometry: feature.geometry,
            properties: { role, nodeId, ...mark(selection.nodes.has(nodeId)) }
          });
        }
      };
      endpoint(path.fromNodeId, "path-start");
      if (path.toNodeId !== path.fromNodeId)
        endpoint(path.toNodeId, "path-end");
    }
    return features;
  }
  const burst = session.burst;
  if (!burst) {
    if (session.burstEdgeId) line(session.burstEdgeId, "burst");
    return features;
  }
  for (const edgeId of burst.affectedEdgeIds) {
    line(edgeId, edgeId === burst.edgeId ? "burst" : "affected");
  }
  const sourcePoint = points.get(burst.sourceNodeId);
  if (sourcePoint) {
    features.push({
      type: "Feature",
      geometry: sourcePoint.geometry,
      properties: {
        role: "source",
        nodeId: burst.sourceNodeId,
        ...mark(selection.nodes.has(burst.sourceNodeId))
      }
    });
  }
  const farPoint = points.get(burst.farNodeId);
  if (farPoint && burst.farNodeId !== burst.sourceNodeId) {
    features.push({
      type: "Feature",
      geometry: farPoint.geometry,
      properties: { role: "far", nodeId: burst.farNodeId }
    });
  }
  for (const valveRef of burst.boundaryValves) {
    valve(valveRef, valveRef.alreadyClosed ? "closed" : "boundary");
  }
  for (const valveRef of burst.ineffectiveValves) {
    valve(valveRef, "ineffective");
  }
  return features;
}
const STATE_TEXT: Record<ValveState, string> = {
  open: "开启",
  closed: "已关闭",
  fault: "故障（视同失效）",
  unknown: "状态未知"
};
export interface AnalysisValveLine {
  readonly nodeId: string;
  readonly pointObjectId: string | null;
  readonly label: string;
  readonly stateText: string;
  readonly actionable: boolean;
  readonly alreadyClosed: boolean;
  readonly faulty: boolean;
  readonly failed: boolean;
  readonly canToggleFailed: boolean;
}
function valveLine(valveRef: ValveRef): AnalysisValveLine {
  return {
    nodeId: valveRef.nodeId,
    pointObjectId: valveRef.pointObjectId,
    label: `阀门 ${valveRef.pno ?? valveRef.nodeId}`,
    stateText: STATE_TEXT[valveRef.state],
    actionable: valveRef.actionable,
    alreadyClosed: valveRef.alreadyClosed,
    faulty: valveRef.faulty,
    failed: valveRef.failed,
    canToggleFailed: valveRef.state !== "fault"
  };
}
export interface AnalysisTableColumn {
  readonly key: string;
  readonly label: string;
}
export interface AnalysisTable {
  readonly columns: readonly AnalysisTableColumn[];
  readonly rows: readonly Record<string, string | number>[];
}
export interface FireReadout {
  readonly radiusM: number;
  readonly result: FireResult | null;
}
export interface AnalysisReadout {
  readonly kind: AnalysisKind;
  readonly title: string;
  readonly step: "pick-burst" | "pick-source" | "done";
  readonly hint: string;
  readonly error: string | null;
  readonly lines: readonly ReadoutLine[];
  readonly oneTimeText: string | null;
  readonly oneTimeValves: readonly AnalysisValveLine[];
  readonly valves: readonly AnalysisValveLine[];
  readonly ineffectiveValves: readonly AnalysisValveLine[];
  readonly warnings: readonly string[];
  readonly disclaimer: string | null;
  readonly table: AnalysisTable | null;
  readonly region: RegionSweepResult | null;
  readonly demolition: DemolitionResult | null;
  readonly fire: FireReadout | null;
  readonly bufferRadiusM: number | null;
  readonly bufferMembership: BufferMembership | null;
  readonly bufferRoad: string | null;
  readonly batchRadiusM: number | null;
  readonly batchBaseId: string | null;
  readonly batchGapLabel: string | null;
}
function meters(value: number): string {
  return value >= 1000
    ? `${(value / 1000).toFixed(2)} km`
    : `${value.toFixed(value >= 100 ? 0 : 1)} m`;
}
function line(
  label: string,
  value: string,
  level: ReadoutLine["level"] = "ok"
): ReadoutLine {
  return { label, value, level };
}
function waiting(
  session: AnalysisSession,
  title: string,
  step: AnalysisReadout["step"],
  hint: string
): AnalysisReadout {
  const batch = isBatchKind(session.kind);
  return {
    kind: session.kind,
    title,
    step,
    hint,
    error: session.error,
    lines: [],
    oneTimeText: null,
    oneTimeValves: [],
    valves: [],
    ineffectiveValves: [],
    warnings: [],
    disclaimer: null,
    table: null,
    bufferRadiusM: session.kind === "buffer" ? session.bufferRadiusM : null,
    bufferMembership:
      session.kind === "buffer" ? session.bufferMembership : null,
    bufferRoad:
      session.kind === "buffer" && session.bufferSource?.kind === "road"
        ? session.bufferSource.id
        : null,
    batchRadiusM: batch ? session.batchRadiusM : null,
    batchBaseId: batch ? session.batchBaseId : null,
    batchGapLabel: batch ? batchGapLabel(session.kind) : null,
    region: null,
    demolition: null,
    fire:
      session.kind === "fire"
        ? { radiusM: session.fireRadiusM, result: null }
        : null
  };
}
const BATCH_GAP_LABELS: Partial<Record<AnalysisKind, string>> = {
  verticalBatch: "垂直净距",
  clearanceBatch: "水平净距"
};
function batchGapLabel(kind: AnalysisKind): string | null {
  return BATCH_GAP_LABELS[kind] ?? null;
}
function batchDisclaimer(gapLabel: string): string {
  return (
    "批量口径为整管包络：管顶 = min(两端埋深) − D_S/2000、" +
    "管底 = max(两端埋深) + D_S/2000，不做沿线插值。底部量测的「垂直净距」取最近点插值，" +
    `两者是两套数，同一对管可以给出不同${gapLabel}。` +
    "埋深区间交叠照报负值；共起止点的管对按语义剔除；" +
    "埋深 0/缺采/疑似脏值（>6 m）按未采集剔除并计数，不带着 0 算。" +
    "净距不吃埋深，故净距批量不因缺埋深剔行，水平净距的交叠夹 0 并在判定里另标。" +
    "S_DEEP/E_DEEP 按管顶埋深口径参与计算。候选用折线-折线最小距离，等距圆柱近似。"
  );
}
function pathTable(path: ShortestPathResult): AnalysisTable {
  return {
    columns: [
      { key: "seq", label: "序号" },
      { key: "edgeId", label: "管段" },
      { key: "from", label: "起点节点" },
      { key: "to", label: "终点节点" },
      { key: "lengthM", label: "段长(m)" },
      { key: "cumulativeM", label: "累计里程(m)" }
    ],
    rows: path.segments.map((segment, index) => ({
      seq: index + 1,
      edgeId: segment.edgeId,
      from: segment.fromNodeId,
      to: segment.toNodeId,
      lengthM: segment.lengthM === null ? "缺采" : round2(segment.lengthM),
      cumulativeM: round2(segment.cumulativeKnownM)
    }))
  };
}
const KIND_TITLES: Record<AnalysisKind, string> = {
  connectivity: "连通范围",
  burst: "爆管影响",
  valve: "关阀建议",
  cover: "覆土深度",
  buffer: "缓冲区",
  verticalBatch: "垂距批量",
  clearanceBatch: "净距批量",
  region: "区域综合",
  fire: "火灾分析",
  demolition: "范围拆迁"
};
const REGION_DISCLAIMER =
  "口径：水平净距 = 折线间最小距离 − (D1+D2)/2000（负值夹 0 并另标交叠）；" +
  "垂直净距 = 两管各自整管包络的间隙（管顶 = min(两端埋深) − D_S/2000、管底 = max(两端埋深) + D_S/2000）；" +
  "违规 = 水平 < 1 m，或垂直 < 0.15 m 且水平 < 10 m；覆土 = min(两端埋深) − D_S/2000，< 0.7 m 入表。" +
  "垂直净距对两管各自取整管包络；水平误差一律在扣半径之后计算，读数不承诺与其他系统输出一致。" +
  "另：区内只有 1 条管时覆土照算；埋深 0/缺采/疑似脏值（>6 m）与缺失管径按未采集剔除并计数，" +
  "缺埋深的管对只判水平那一支。距离为等距圆柱近似。";
const DEMOLITION_DISCLAIMER =
  "成员判定：管点取落在环内，管线取折线与环相交（含整根被包含），" +
  "不是「顶点在框内才算」——两端都在框外、中段穿框而过的长管段照样进清单。" +
  "管线长度一律裁到多边形本身计算，「管线总长度」即为环内实际长度。" +
  "「平方米」只落在拆迁范围自己的面积（等距圆柱近似）；基础地理页签待后端端点。" +
  "管线页签的起点/终点埋深取 S_DEEP / E_DEEP 原值，不做清洗。" +
  "命中环内但几何不可用（少于两个点）的管段进清单、长度按 0 计，并在统计里单列。" +
  "拆迁幢数、管线改迁长度、工程量估算三项不在本项范围。";
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
const FIRE_DISCLAIMER =
  "消防水源查询条件为 SCODE='消防栓'；" +
  "清单三列「ID / 设施类别 / 点号」，其中「点号」取 EXP_NO。" +
  "查询半径默认 100 m，可手输覆盖；手输的 X/Y 为 WGS84 经纬度。" +
  "第二页签「受影响管段」：取半径内最近管段作爆管段（可在候选里换一根重算），" +
  "影响域复用关阀建议那套围界 BFS；水源侧自动取离火灾点较远的一端，它只决定两侧称呼，" +
  "受影响管段与围界阀不随这个称呼改变。停水范围与疏散提示不在本项范围。" +
  "半径成员按精确距离 ≤ 半径判定（与缓冲区同一套），距离为等距圆柱近似。";
function buildReadout(session: AnalysisSession | null): AnalysisReadout | null {
  if (!session) return null;
  const title = KIND_TITLES[session.kind];
  if (session.kind === "cover") {
    const cover = session.cover;
    if (!cover) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点「绘制范围」在图上拉框，或点「当前视野」按当前地图范围批量核算覆土深度。"
      );
    }
    const { stats } = cover;
    return {
      kind: session.kind,
      title: `${title}（${session.coverScope === "viewport" ? "当前视野" : "绘制范围"}）`,
      step: "done",
      hint: "不达标管段已在图上橙色高亮；点「绘制范围」换范围，或「当前视野」按视野核算。",
      error: session.error,
      lines: [
        line("范围内管段", `${stats.total} 段`),
        line("可核算", `${stats.computed} 段`),
        line(
          "不达标（<0.7 m）",
          `${stats.nonCompliant} 段`,
          stats.nonCompliant ? "warn" : "ok"
        ),
        line("剔除·埋深缺采", `${stats.missingCover} 段`, "muted"),
        line("剔除·管径缺失", `${stats.missingDiameter} 段`, "muted")
      ],
      oneTimeText: null,
      oneTimeValves: [],
      valves: [],
      ineffectiveValves: [],
      warnings: [],
      disclaimer:
        "公式：gxDepth = min(S_DEEP, E_DEEP) − D_S/2000，负值取 0；<0.7 m 判不达标。埋深 0/缺采/疑似脏值（>6 m）按未采集剔除并计数，不判不达标。距离为等距圆柱近似。",
      table: {
        columns: [
          { key: "id", label: "管段OBJECTID" },
          { key: "road", label: "道路" },
          { key: "material", label: "材质" },
          { key: "diameterMm", label: "管径(mm)" },
          { key: "coverDepthM", label: "实际覆土深(m)" },
          { key: "standardM", label: "规范覆土深(m)" },
          { key: "deltaM", label: "差值(m)" },
          { key: "verdict", label: "判定" }
        ],
        rows: cover.rows.map(row => ({
          id: row.id,
          road: row.road ?? "—",
          material: row.material ?? "—",
          diameterMm: row.diameterMm,
          coverDepthM: round2(row.coverDepthM),
          standardM: CLEARANCE_LIMITS.depthM,
          deltaM: round2(row.coverDepthM - CLEARANCE_LIMITS.depthM),
          verdict: row.compliant ? "达标" : "不达标"
        }))
      },
      bufferRadiusM: null,
      bufferMembership: null,
      bufferRoad: null,
      batchRadiusM: null,
      batchBaseId: null,
      batchGapLabel: null,
      region: null,
      demolition: null,
      fire: null
    };
  }
  if (session.kind === "region") {
    const region = session.region;
    if (!region) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点「拉框」在图上拖一个矩形，或点「手绘多边形」逐点围出边界（双击闭合）；范围内管段两两查净距、逐管查覆土。"
      );
    }
    const { stats } = region;
    return {
      kind: session.kind,
      title: `${title}（${session.regionScope === "polygon" ? "手绘多边形" : "拉框"}）`,
      step: "done",
      hint: "违规管段已在图上橙色高亮、范围环黄色；换范围点「拉框」或「手绘多边形」重画。",
      error: session.error,
      lines: [
        line("范围内管段", `${stats.total} 段`),
        line(
          "净距违规",
          `${stats.pairRows} 对`,
          stats.pairRows ? "warn" : "ok"
        ),
        line(
          "覆土不达标",
          `${stats.coverRows} 段`,
          stats.coverRows ? "warn" : "ok"
        ),
        line("核算管对", `${stats.pairs} 对`, "muted"),
        line("剔除·埋深缺采", `${stats.missingCover} 段`, "muted"),
        line("剔除·管径缺失", `${stats.missingDiameter} 段`, "muted"),
        line("剔除·管对缺管径", `${stats.pairsMissingDiameter} 对`, "muted"),
        line("管对缺埋深", `${stats.pairsMissingCover} 对`, "muted")
      ],
      oneTimeText: null,
      oneTimeValves: [],
      valves: [],
      ineffectiveValves: [],
      warnings: [],
      disclaimer: REGION_DISCLAIMER,
      table: null,
      bufferRadiusM: null,
      bufferMembership: null,
      bufferRoad: null,
      batchRadiusM: null,
      batchBaseId: null,
      batchGapLabel: null,
      region,
      demolition: null,
      fire: null
    };
  }
  if (session.kind === "demolition") {
    const demolition = session.demolition;
    if (!demolition) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点「手绘多边形」在图上逐点围出拆迁范围（双击闭合）：管点按落在环内、管线按与环相交筛入。"
      );
    }
    const { stats } = demolition;
    return {
      kind: session.kind,
      title: `${title}（手绘多边形）`,
      step: "done",
      hint: "范围环黄色、环内管点与裁剪后的管线段青色高亮；换范围点「手绘多边形」重画。",
      error: session.error,
      lines: [
        line("管点总记录", `${stats.pointTotal} 个`),
        line("管线总记录", `${stats.pipeTotal} 段`),
        line("管线总长度（裁到环内）", `${stats.pipeLengthM.toFixed(2)} 米`),
        line(
          "拆迁范围面积",
          stats.rangeAreaM2 === null
            ? "—"
            : `${stats.rangeAreaM2.toFixed(1)} ㎡`
        ),
        line(
          "命中但几何不可用",
          `${stats.noGeometryPipes} 段`,
          stats.noGeometryPipes ? "muted" : "ok"
        )
      ],
      oneTimeText: null,
      oneTimeValves: [],
      valves: [],
      ineffectiveValves: [],
      warnings: [],
      disclaimer: DEMOLITION_DISCLAIMER,
      table: null,
      bufferRadiusM: null,
      bufferMembership: null,
      bufferRoad: null,
      batchRadiusM: null,
      batchBaseId: null,
      batchGapLabel: null,
      region: null,
      demolition,
      fire: null
    };
  }
  if (session.kind === "fire") {
    const fire = session.fire;
    if (!fire) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点图上任意位置作火灾点（也可在下方手输经纬度）；半径默认 100 m，随时可改。"
      );
    }
    const { stats, burst } = fire;
    const lines: ReadoutLine[] = [
      line("分析结果", `共 ${stats.hydrants} 条记录`),
      line("查询半径", meters(session.fireRadiusM)),
      line("半径内管段", `${stats.pipes} 段`),
      line(
        "合计里程",
        stats.unknownLengthPipes
          ? `${meters(stats.pipeLengthM)}（${stats.unknownLengthPipes} 段缺管长）`
          : meters(stats.pipeLengthM)
      )
    ];
    if (burst) {
      lines.push(
        line(
          "爆管段",
          `${burst.edgeId}${fire.edgePickedBy === "user" ? "（手选）" : "（半径内最近）"}`
        ),
        line("影响管段", `${stats.affectedEdges} 段（含爆管本身）`),
        line(
          "影响里程",
          burst.stats.unknownLengthEdges
            ? `${meters(stats.affectedLengthM)}（${burst.stats.unknownLengthEdges} 段缺管长）`
            : meters(stats.affectedLengthM)
        ),
        line("围界阀门", `${stats.boundaryValves} 个`),
        line(
          "待关阀门",
          `${burst.stats.valvesToClose} 个`,
          burst.stats.valvesToClose ? "warn" : "ok"
        ),
        line(
          "两侧仍连通",
          burst.looped ? "是（环网）" : "否",
          burst.looped ? "warn" : "ok"
        ),
        line(
          "能否隔离",
          burst.isolatable ? "能（按围界阀估算）" : "不能（围界内无阀）",
          burst.isolatable ? "ok" : "warn"
        )
      );
    }
    const warnings = [...fire.notes, ...(burst?.warnings ?? [])];
    if (fire.burstReason) warnings.unshift(fire.burstReason);
    return {
      kind: session.kind,
      title: `${title}（${meters(session.fireRadiusM)}）`,
      step: "done",
      hint:
        "图上爆管段红色粗线、受影响管段橙、半径内其余候选与消防栓青、围界阀黄（已关闭暗黄）；" +
        "点图上另一处换火灾点，调半径、或在候选里换一根爆管段，都立即重算。",
      error: session.error,
      lines,
      oneTimeText: null,
      oneTimeValves: [],
      valves: burst ? burst.boundaryValves.map(valveLine) : [],
      ineffectiveValves: burst ? burst.ineffectiveValves.map(valveLine) : [],
      warnings,
      disclaimer: burst
        ? `${FIRE_DISCLAIMER} ${BURST_DISCLAIMER} ${VALVE_MODEL_NOTE}`
        : FIRE_DISCLAIMER,
      table: null,
      bufferRadiusM: null,
      bufferMembership: null,
      bufferRoad: null,
      batchRadiusM: null,
      batchBaseId: null,
      batchGapLabel: null,
      region: null,
      demolition: null,
      fire: { radiusM: session.fireRadiusM, result: fire }
    };
  }
  if (session.kind === "buffer") {
    const result = session.buffer;
    if (!result) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点图中一根管段或一个管点作为缓冲对象，或在下方选道路沿路缓冲；半径默认 500 m，随时可改。"
      );
    }
    const { stats } = result;
    return {
      kind: session.kind,
      title: `${title}（${result.source.label} · ${meters(result.radiusM)}）`,
      step: "done",
      hint: "点另一根管段/管点换缓冲对象；调半径或成员规则立即重算。",
      error: session.error,
      lines: [
        line("缓冲半径", meters(result.radiusM)),
        line(
          "成员规则",
          result.membership === "intersects"
            ? "相交（距离 ≤ 半径）"
            : "全包含（顶点均在半径内）"
        ),
        line("缓冲内管段", `${stats.pipes} 段`),
        line(
          "合计里程",
          stats.unknownLengthPipes
            ? `${meters(stats.pipeLengthM)}（${stats.unknownLengthPipes} 段缺管长）`
            : meters(stats.pipeLengthM)
        ),
        line("缓冲内管点", `${stats.points} 个`)
      ],
      oneTimeText: null,
      oneTimeValves: [],
      valves: [],
      ineffectiveValves: [],
      warnings: [],
      disclaimer:
        "成员按精确距离判定（点到线段垂足 / 线段配对），等距圆柱近似；「全包含」按管段全部顶点是否落在半径内判，多段缓冲源时个别边中点可能略超半径。缓冲域为半透明面（离屏画布并集后贴图），重叠处不叠加透明度。",
      table: {
        columns: [
          { key: "type", label: "类型" },
          { key: "id", label: "OBJECTID" },
          { key: "name", label: "道路/名称" },
          { key: "kind", label: "材质/类别" },
          { key: "diameterMm", label: "管径(mm)" },
          { key: "lengthM", label: "长度(m)" },
          { key: "distanceM", label: "距对象(m)" }
        ],
        rows: [
          ...result.pipeHits.map(hit => ({
            type: "管段",
            id: hit.id,
            name: hit.road ?? "—",
            kind: hit.material ?? "—",
            diameterMm: hit.diameterMm ?? "—",
            lengthM: hit.lengthM === null ? "—" : round2(hit.lengthM),
            distanceM: round2(hit.distanceM)
          })),
          ...result.pointHits.map(hit => ({
            type: "管点",
            id: hit.id,
            name: hit.pno ?? hit.feature ?? "—",
            kind: hit.scode ?? "—",
            diameterMm: "—",
            lengthM: "—",
            distanceM: round2(hit.distanceM)
          }))
        ]
      },
      bufferRadiusM: session.bufferRadiusM,
      bufferMembership: session.bufferMembership,
      bufferRoad: result.source.kind === "road" ? result.source.id : null,
      batchRadiusM: null,
      batchBaseId: null,
      batchGapLabel: null,
      region: null,
      demolition: null,
      fire: null
    };
  }
  if (isBatchKind(session.kind)) {
    const result = session.batch;
    const gapLabel = batchGapLabel(session.kind) ?? "净距";
    const radiusM = session.batchRadiusM;
    if (!result) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点图中一根管段作为基准线，按半径（默认 5 m）普查与它相邻的管；半径随时可改。"
      );
    }
    const { stats } = result;
    const standardM =
      session.kind === "verticalBatch"
        ? CLEARANCE_LIMITS.verticalM
        : CLEARANCE_LIMITS.horizontalM;
    const lines: ReadoutLine[] = [
      line("邻域半径", meters(radiusM)),
      line("全库管段", `${stats.total} 段`),
      line("进窗候选", `${stats.scanned} 段（含基准线自身）`),
      line("剔除·共端点", `${stats.sharedEndpoint} 段`, "muted"),
      line("剔除·管径缺失", `${stats.missingDiameter} 段`, "muted")
    ];
    if (session.kind === "verticalBatch") {
      lines.push(line("剔除·埋深缺采", `${stats.missingCover} 段`, "muted"));
    }
    lines.push(
      line("成对核算", `${stats.computed} 对`),
      line(
        `不达标（<${standardM} m）`,
        `${stats.nonCompliant} 对`,
        stats.nonCompliant ? "warn" : "ok"
      ),
      line(
        "区间交叠",
        `${stats.overlapping} 对`,
        stats.overlapping ? "warn" : "ok"
      )
    );
    return {
      kind: session.kind,
      title: `${title}（基准管段 ${result.baseId} · ${meters(radiusM)}）`,
      step: "done",
      hint: `点另一根管段换基准线，改半径立刻重算；图上红线是基准线，橙线是${gapLabel}不达标的邻管。`,
      error: session.error,
      lines,
      oneTimeText: null,
      oneTimeValves: [],
      valves: [],
      ineffectiveValves: [],
      warnings: [],
      disclaimer: batchDisclaimer(gapLabel),
      table: {
        columns: [
          { key: "id", label: "管段OBJECTID" },
          { key: "material", label: "材质" },
          { key: "diameterMm", label: "管径(mm)" },
          { key: "startCoverM", label: "起点埋深(m)" },
          { key: "endCoverM", label: "终点埋深(m)" },
          { key: "centerGapM", label: "中心距(m)" },
          { key: "gapM", label: `${gapLabel}(m)` },
          { key: "standardM", label: "标准(m)" },
          { key: "verdict", label: "判定" }
        ],
        rows: result.rows.map(row => ({
          id: row.id,
          material: row.material ?? "—",
          diameterMm: row.diameterMm,
          startCoverM: row.startCoverM === null ? "—" : round2(row.startCoverM),
          endCoverM: row.endCoverM === null ? "—" : round2(row.endCoverM),
          centerGapM: round2(row.centerGapM),
          gapM: round2(row.gapM),
          standardM: row.standardM,
          verdict: row.compliant
            ? "达标"
            : `不达标${row.overlapping ? "（交叠）" : ""}`
        }))
      },
      bufferRadiusM: null,
      bufferMembership: null,
      bufferRoad: null,
      batchRadiusM: radiusM,
      batchBaseId: result.baseId,
      batchGapLabel: gapLabel,
      region: null,
      demolition: null,
      fire: null
    };
  }
  if (session.kind === "connectivity") {
    const result = session.connectivity;
    if (!result) {
      return waiting(
        session,
        title,
        "pick-burst",
        "点图中任意管段或管点，给出与它相连的整个范围（无向 BFS，不区分上下游）；再点一个管点可算两点最短路径。"
      );
    }
    const path = session.shortestPath;
    const lines: ReadoutLine[] = [
      line("连通管段", `${result.stats.edges} 段`),
      line(
        "合计里程",
        result.stats.unknownLengthEdges
          ? `${meters(result.stats.lengthM)}（${result.stats.unknownLengthEdges} 段缺管长）`
          : meters(result.stats.lengthM)
      ),
      line("连通节点", `${result.stats.nodes} 个`),
      line("范围内阀门", `${result.stats.valves} 个`),
      line(
        "边界已关阀",
        `${result.boundaryValves.length} 个`,
        result.boundaryValves.length ? "warn" : "ok"
      )
    ];
    const warnings = [...result.warnings];
    let table: AnalysisTable | null = null;
    let hint = session.pathFromNodeId
      ? "再点一个管点，给这两点之间的最短连通路径（可选）；点别的要素重新开始。"
      : "这根管段按两端两颗种子出范围；要算两点路径，请先点一个管点当起点。";
    if (path) {
      lines.push(
        path.reachable
          ? line(
              "两点路径",
              `所选起点与终点之间存在连通性，连通距离为 ${round2(path.knownLengthM)} 米！`
            )
          : line("两点路径", "所选起点与终点之间不能连通！", "warn")
      );
      lines.push(line("起止节点", `${path.fromNodeId} → ${path.toNodeId}`));
      if (path.reachable) {
        lines.push(line("路径段数", `${path.hops} 段`));
        lines.push(
          line(
            "路径上阀门",
            `${path.valvesOnPath} 个${path.unknownLengthEdges ? `（${path.unknownLengthEdges} 段缺管长）` : ""}`
          )
        );
        table = pathTable(path);
      } else {
        lines.push(
          line(
            "不通原因",
            path.sameComponentIgnoringValves
              ? `同一分量，被已关闭阀门切断（边界 ${path.boundaryClosedValves} 个）`
              : "两点不在同一连通分量",
            "warn"
          )
        );
      }
      warnings.unshift(...path.warnings);
      hint = path.reachable
        ? "点第三个要素重新开始；路径里程按各段 LLENGTH 累加，可与上面的合计里程比着看。"
        : "点第三个要素重新开始；上面给的是分诊原因，先看是不是中间有已关闭阀门。";
    }
    return {
      kind: session.kind,
      title: `${title}（${result.seeds.join(" / ")}）`,
      step: "done",
      hint,
      error: session.error,
      lines,
      oneTimeText: null,
      oneTimeValves: [],
      valves: result.boundaryValves.map(valveLine),
      ineffectiveValves: [],
      warnings,
      disclaimer: path
        ? "无向连通按 S_POINT/E_POINT 字符串建图；已关闭阀门是断点，其余状态放行（空 = 不知道，不当关闭）。两点路径在同一张无向图上做 Dijkstra，路径上的已关闭阀门到得了、穿不过。"
        : "无向连通按 S_POINT/E_POINT 字符串建图；已关闭阀门是断点，其余状态放行（空 = 不知道，不当关闭）。",
      table,
      bufferRadiusM: null,
      bufferMembership: null,
      bufferRoad: null,
      batchRadiusM: null,
      batchBaseId: null,
      batchGapLabel: null,
      region: null,
      demolition: null,
      fire: null
    };
  }
  if (!session.burstEdgeId || !session.burstEnds) {
    return waiting(
      session,
      title,
      "pick-burst",
      "先点图中一根要分析的爆管管段。"
    );
  }
  if (!session.sourceNodeId) {
    return waiting(
      session,
      title,
      "pick-source",
      `已选管段 ${session.burstEdgeId}；再点它的水源侧端点（${session.burstEnds[0]} 或 ${session.burstEnds[1]}，靠水源的那一端）。`
    );
  }
  const result = session.burst;
  if (!result) {
    return waiting(
      session,
      title,
      "pick-source",
      "点选水源侧端点后重新计算；若提示失败，按上面的原因换一端。"
    );
  }
  const boundary = result.boundaryValves.map(valveLine);
  const ineffective = result.ineffectiveValves.map(valveLine);
  const oneTime = result.oneTimeValves.map(valveLine);
  const lines: ReadoutLine[] = [
    line("影响管段", `${result.stats.affectedEdges} 段（含爆管本身）`),
    line(
      "影响里程",
      result.stats.unknownLengthEdges
        ? `${meters(result.stats.affectedLengthM)}（${result.stats.unknownLengthEdges} 段缺管长）`
        : meters(result.stats.affectedLengthM)
    ),
    line("围界阀门", `${result.stats.boundaryValves} 个`),
    line(
      "待关阀门",
      `${result.stats.valvesToClose} 个`,
      result.stats.valvesToClose ? "warn" : "ok"
    ),
    line("已关闭", `${result.stats.alreadyClosedValves} 个`),
    line(
      "失效穿透",
      `${result.stats.failedValves} 个`,
      result.stats.failedValves ? "warn" : "ok"
    ),
    line(
      "两侧仍连通",
      result.looped ? "是（环网）" : "否",
      result.looped ? "warn" : "ok"
    ),
    line(
      "能否隔离",
      result.isolatable ? "能（按围界阀估算）" : "不能（围界内无阀）",
      result.isolatable ? "ok" : "warn"
    )
  ];
  const oneTimeText = result.oneTimeComplete
    ? "爆管两端都是可依赖阀门：可先按一次关阀处理。"
    : "爆管两端不全是可依赖阀门，一次关阀不完整；请按围界阀（二次关阀建议）操作。";
  return {
    kind: session.kind,
    title: `${KIND_TITLES[session.kind]}（管段 ${result.edgeId}）`,
    step: "done",
    hint: "点另一根管重新分析；点当前爆管的另一端点可切换水源侧。",
    error: session.error,
    lines,
    oneTimeText,
    oneTimeValves: oneTime,
    valves: boundary,
    ineffectiveValves: ineffective,
    warnings: result.warnings,
    disclaimer: `${BURST_DISCLAIMER} ${VALVE_MODEL_NOTE}`,
    table: null,
    bufferRadiusM: null,
    bufferMembership: null,
    bufferRoad: null,
    batchRadiusM: null,
    batchBaseId: null,
    batchGapLabel: null,
    region: null,
    demolition: null,
    fire: null
  };
}

/** 演示口径：读数里必须能一眼看出"这不是管网实况" */
const DEMO_RESULT_NOTICE =
  "演示数据：当前为固定样例结果，不代表真实管网；接入商业版后由服务端算法按实际数据计算。";

/**
 * 视图层唯一入口。演示构建下把免责口径换成"演示 + 技术说明"两段，
 * 商业构建（`ENGINE_MODE === "http"`）原样返回技术口径。
 */
export function analysisReadout(
  session: AnalysisSession | null
): AnalysisReadout | null {
  const readout = buildReadout(session);
  if (!readout || ENGINE_MODE !== "demo") return readout;
  return {
    ...readout,
    disclaimer: readout.disclaimer
      ? `${DEMO_RESULT_NOTICE} ${readout.disclaimer}`
      : DEMO_RESULT_NOTICE
  };
}
