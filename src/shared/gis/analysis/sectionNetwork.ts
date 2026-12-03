import type { RawFeature, RawPipeProperties } from "@/api/gis";
import { featureCoordinates } from "@/shared/gis/layers/layerData";
import {
  buildLongitudinalSection,
  readCover,
  readElevation,
  toNumber,
  type LongitudinalSection,
  type Measure,
  type SectionEnd
} from "./section";
import {
  distanceMeters,
  polylineLengthMeters,
  valueAlong,
  type Position
} from "./measure";
import type { Topology, TopologyEdge } from "./topology";
export const CHAIN_MAX_SEGMENTS = 100;
export const CROSS_SECTION_HALF_M = 15;
export const JOINT_ELEVATION_TOLERANCE_M = 0.05;
export type ChainStopReason =
  | "dead-end"
  | "branch"
  | "valve"
  | "loop"
  | "limit"
  | "missing";
export interface ChainStop {
  readonly reason: ChainStopReason;
  readonly nodeId: string | null;
  readonly candidates: number;
  readonly text: string;
}
export interface ChainSegment {
  readonly edgeId: string;
  readonly from: string;
  readonly to: string;
  readonly reversed: boolean;
}
export interface PipeChain {
  readonly segments: readonly ChainSegment[];
  readonly headStop: ChainStop;
  readonly tailStop: ChainStop;
}
function stopOf(
  topology: Topology,
  reason: ChainStopReason,
  nodeId: string | null,
  candidates = 0,
  maxSegments = CHAIN_MAX_SEGMENTS
): ChainStop {
  const node = nodeId ? topology.nodes.get(nodeId) : null;
  const label = nodeId ?? "—";
  let text: string;
  switch (reason) {
    case "dead-end":
      text = `到头：节点 ${label} 没有其他管段`;
      break;
    case "branch":
      text = `分支：节点 ${label} 还有 ${candidates} 条管段，不猜走向`;
      break;
    case "valve":
      text = `阀门：节点 ${label}${node?.pno ? `（${node.pno}）` : ""}，断面在此收口`;
      break;
    case "loop":
      text = `环网：回到已串过的管段，在节点 ${label} 停止`;
      break;
    case "limit":
      text = `上限：已串到 ${maxSegments} 段，停止`;
      break;
    case "missing":
      text = `缺数据：节点 ${label} 的管段缺端点，停止`;
      break;
  }
  return { reason, nodeId, candidates, text };
}
function edgeOther(edge: TopologyEdge, nodeId: string): string {
  return edge.a === nodeId ? edge.b : edge.a;
}
function reverseSegment(segment: ChainSegment): ChainSegment {
  return {
    ...segment,
    from: segment.to,
    to: segment.from,
    reversed: !segment.reversed
  };
}
interface SideWalk {
  readonly segments: readonly ChainSegment[];
  readonly stop: ChainStop;
}
function walkSide(
  topology: Topology,
  startEdgeId: string,
  startNodeId: string,
  used: Set<string>,
  budget: number,
  maxSegments: number
): SideWalk {
  const segments: ChainSegment[] = [];
  let edgeId = startEdgeId;
  let nodeId = startNodeId;
  for (;;) {
    const node = topology.nodes.get(nodeId);
    if (node?.isValve) {
      return { segments, stop: stopOf(topology, "valve", nodeId) };
    }
    const adjacent = topology.adjacency.get(nodeId) ?? [];
    const others = adjacent.filter(id => id !== edgeId);
    if (others.length === 0) {
      return { segments, stop: stopOf(topology, "dead-end", nodeId) };
    }
    const available = others.filter(id => !used.has(id));
    if (available.length === 0) {
      return { segments, stop: stopOf(topology, "loop", nodeId) };
    }
    if (available.length > 1) {
      return {
        segments,
        stop: stopOf(topology, "branch", nodeId, available.length)
      };
    }
    if (segments.length >= budget) {
      return {
        segments,
        stop: stopOf(topology, "limit", nodeId, 0, maxSegments)
      };
    }
    const nextId = available[0];
    const next = topology.edges.get(nextId);
    if (!next) {
      return { segments, stop: stopOf(topology, "missing", nodeId) };
    }
    const to = edgeOther(next, nodeId);
    used.add(nextId);
    segments.push({
      edgeId: nextId,
      from: nodeId,
      to,
      reversed: next.a !== nodeId
    });
    edgeId = nextId;
    nodeId = to;
  }
}
export function chainPipes(
  topology: Topology,
  startEdgeId: string,
  maxSegments: number = CHAIN_MAX_SEGMENTS
): PipeChain | null {
  const start = topology.edges.get(startEdgeId);
  if (!start || start.a === start.b) return null;
  const used = new Set<string>([startEdgeId]);
  const headBudget = Math.max(0, maxSegments - 1);
  const head = walkSide(
    topology,
    startEdgeId,
    start.a,
    used,
    headBudget,
    maxSegments
  );
  const tailBudget = Math.max(0, maxSegments - 1 - head.segments.length);
  const tail = walkSide(
    topology,
    startEdgeId,
    start.b,
    used,
    tailBudget,
    maxSegments
  );
  const headOrdered = [...head.segments].reverse().map(reverseSegment);
  return {
    segments: [
      ...headOrdered,
      { edgeId: startEdgeId, from: start.a, to: start.b, reversed: false },
      ...tail.segments
    ],
    headStop: head.stop,
    tailStop: tail.stop
  };
}
export type ChainLengthSource = "llength" | "geometry" | "none";
export interface ChainRun {
  readonly edgeId: string;
  readonly from: string;
  readonly to: string;
  readonly reversed: boolean;
  readonly selected: boolean;
  readonly stationStart: number;
  readonly stationEnd: number;
  readonly lengthM: number;
  readonly lengthSource: ChainLengthSource;
  readonly material: string | null;
  readonly diameterMm: number | null;
  readonly chordM: number | null;
  readonly fromPoint: ChainPoint;
  readonly toPoint: ChainPoint;
}
export interface ChainPoint {
  readonly stationM: number;
  readonly nodeId: string | null;
  readonly end: "from" | "to";
  readonly pointId: string | null;
  readonly cover: Measure;
  readonly elevation: Measure;
  readonly center: number | null;
  readonly crown: number | null;
  readonly invert: number | null;
  readonly ground: number | null;
}
export interface ChainProfile {
  readonly segments: readonly ChainSegment[];
  readonly runs: readonly ChainRun[];
  readonly points: readonly ChainPoint[];
  readonly headStop: ChainStop;
  readonly tailStop: ChainStop;
  readonly totalLengthM: number;
  readonly firstLastGapM: number | null;
  readonly lengthIsApprox: boolean;
  readonly drawable: boolean;
  readonly elevationRange: readonly [number, number] | null;
  readonly warnings: readonly string[];
}
function chainPointOf(
  stationM: number,
  nodeId: string,
  end: "from" | "to",
  item: SectionEnd
): ChainPoint {
  return {
    stationM,
    nodeId,
    end,
    pointId: item.pointId,
    cover: item.cover,
    elevation: item.elevation,
    center: item.center,
    crown: item.crown,
    invert: item.invert,
    ground: item.ground
  };
}
export function buildChainProfile(
  topology: Topology,
  startEdgeId: string,
  pipes: ReadonlyMap<string, RawFeature<RawPipeProperties>>,
  maxSegments: number = CHAIN_MAX_SEGMENTS
): ChainProfile | null {
  const chain = chainPipes(topology, startEdgeId, maxSegments);
  if (!chain) return null;
  const runs: ChainRun[] = [];
  const points: ChainPoint[] = [];
  const warnings: string[] = [];
  const okElevations: number[] = [];
  const grounds: number[] = [];
  let station = 0;
  let geometryFallbacks = 0;
  let unknownLengths = 0;
  let missingElevationEnds = 0;
  let suspectElevationEnds = 0;
  let missingCoverEnds = 0;
  let suspectCoverEnds = 0;
  let missingDiameterRuns = 0;
  let missingFeatures = 0;
  let jointMismatches = 0;
  let maxJointDelta = 0;
  let previousTo: ChainPoint | null = null;
  let chainStart: Position | null = null;
  let chainEnd: Position | null = null;
  const collect = (point: ChainPoint): void => {
    if (point.elevation.state === "ok" && point.center !== null) {
      okElevations.push(point.center);
    }
    if (
      point.ground !== null &&
      point.elevation.state === "ok" &&
      point.cover.state === "ok"
    ) {
      grounds.push(point.ground);
    }
  };
  for (const segment of chain.segments) {
    const feature = pipes.get(segment.edgeId);
    if (!feature) {
      missingFeatures += 1;
      continue;
    }
    const section = buildLongitudinalSection(feature.properties);
    const coordinates = featureCoordinates(feature as never) as Position[];
    const geometryLength =
      section.lengthM === null ? polylineLengthMeters(coordinates) : null;
    const lengthSource: ChainLengthSource =
      section.lengthM !== null
        ? "llength"
        : geometryLength !== null && geometryLength > 0
          ? "geometry"
          : "none";
    if (lengthSource === "geometry") geometryFallbacks += 1;
    if (lengthSource === "none") unknownLengths += 1;
    const lengthM = section.lengthM ?? geometryLength ?? 0;
    const chordM =
      coordinates.length >= 2
        ? distanceMeters(coordinates[0], coordinates[coordinates.length - 1])
        : null;
    const fromEnd = segment.reversed ? section.ends[1] : section.ends[0];
    const toEnd = segment.reversed ? section.ends[0] : section.ends[1];
    const fromPosition = segment.reversed
      ? coordinates[coordinates.length - 1]
      : coordinates[0];
    const toPosition = segment.reversed
      ? coordinates[0]
      : coordinates[coordinates.length - 1];
    if (chainStart === null && fromPosition) chainStart = fromPosition;
    if (toPosition) chainEnd = toPosition;
    for (const item of [fromEnd, toEnd]) {
      if (item.elevation.state === "unknown") missingElevationEnds += 1;
      if (item.elevation.state === "suspect") suspectElevationEnds += 1;
      if (item.cover.state === "unknown") missingCoverEnds += 1;
      if (item.cover.state === "suspect") suspectCoverEnds += 1;
    }
    if (section.diameterMm === null) missingDiameterRuns += 1;
    const fromPoint = chainPointOf(station, segment.from, "from", fromEnd);
    const toPoint = chainPointOf(station + lengthM, segment.to, "to", toEnd);
    runs.push({
      edgeId: segment.edgeId,
      from: segment.from,
      to: segment.to,
      reversed: segment.reversed,
      selected: segment.edgeId === startEdgeId,
      stationStart: station,
      stationEnd: station + lengthM,
      lengthM,
      lengthSource,
      material: section.material,
      diameterMm: section.diameterMm,
      chordM,
      fromPoint,
      toPoint
    });
    if (
      previousTo &&
      previousTo.center !== null &&
      fromPoint.center !== null &&
      previousTo.elevation.state === "ok" &&
      fromPoint.elevation.state === "ok"
    ) {
      const delta = Math.abs(previousTo.center - fromPoint.center);
      if (delta > JOINT_ELEVATION_TOLERANCE_M) {
        jointMismatches += 1;
        if (delta > maxJointDelta) maxJointDelta = delta;
      }
    }
    collect(fromPoint);
    collect(toPoint);
    points.push(fromPoint, toPoint);
    previousTo = toPoint;
    station += lengthM;
  }
  const totalLengthM = station;
  const axisValues = [...okElevations, ...grounds];
  const elevationRange: readonly [number, number] | null = axisValues.length
    ? [Math.min(...axisValues), Math.max(...axisValues)]
    : null;
  const drawable = points.some(point => point.center !== null);
  if (missingFeatures > 0) {
    warnings.push(
      `${missingFeatures} 段管段在已装载数据里找不到，剖面里跳过了。`
    );
  }
  if (missingElevationEnds > 0) {
    warnings.push(
      `${missingElevationEnds} 个端点中心高程缺采（库里存 0），对应折线断开。`
    );
  }
  if (suspectElevationEnds > 0) {
    warnings.push(
      `${suspectElevationEnds} 个端点高程疑似单位录错，照原值保留但不参与坐标量程。`
    );
  }
  if (missingCoverEnds > 0) {
    warnings.push(
      `${missingCoverEnds} 个端点埋深缺采（约 37% 为 0），地面线相应断开。`
    );
  }
  if (suspectCoverEnds > 0) {
    warnings.push(
      `${suspectCoverEnds} 个端点埋深超阈值，照原值保留但不参与坐标量程。`
    );
  }
  if (missingDiameterRuns > 0) {
    warnings.push(
      `${missingDiameterRuns} 段管径缺失，只能画中心线，管顶/管底/地面推不出来。`
    );
  }
  if (geometryFallbacks > 0) {
    warnings.push(
      `${geometryFallbacks} 段管长（LLENGTH）缺采，横轴按几何长度估算。`
    );
  }
  if (unknownLengths > 0) {
    warnings.push(
      `${unknownLengths} 段既无 LLENGTH 也无几何长度，横轴上按 0 m 计。`
    );
  }
  if (jointMismatches > 0) {
    warnings.push(
      `${jointMismatches} 处相邻管段端点高程不一致（最大 ${maxJointDelta.toFixed(2)} m），图上保留为竖直跳变。`
    );
  }
  return {
    segments: chain.segments,
    runs,
    points,
    headStop: chain.headStop,
    tailStop: chain.tailStop,
    totalLengthM,
    firstLastGapM:
      chainStart && chainEnd ? distanceMeters(chainStart, chainEnd) : null,
    lengthIsApprox: geometryFallbacks > 0 || unknownLengths > 0,
    drawable,
    elevationRange,
    warnings
  };
}
export type ChainSeriesKey = "center" | "crown" | "invert" | "ground";
export function chainSeriesOf(
  profile: ChainProfile,
  key: ChainSeriesKey
): ReadonlyArray<readonly [number, number | null]> {
  return profile.points.map(point => [point.stationM, point[key]]);
}
export interface CrossSectionItem {
  readonly edgeId: string;
  readonly selected: boolean;
  readonly offsetM: number;
  readonly fraction: number;
  readonly material: string | null;
  readonly diameterMm: number | null;
  readonly sPoint: string | null;
  readonly ePoint: string | null;
  readonly coverM: number | null;
  readonly centerM: number | null;
  readonly crownM: number | null;
  readonly invertM: number | null;
  readonly groundM: number | null;
  readonly missing: readonly string[];
}
export interface CutLine {
  readonly from: Position;
  readonly to: Position;
}
export const MIN_CUT_LINE_M = 0.5;
export interface CrossSection {
  readonly mode: "auto" | "custom";
  readonly anchor: [number, number];
  readonly halfWidthM: number;
  readonly cutLine: CutLine | null;
  readonly cutLengthM: number | null;
  readonly axisMin: number;
  readonly axisMax: number;
  readonly offsetLabel: string;
  readonly items: readonly CrossSectionItem[];
  readonly drawable: boolean;
  readonly elevationRange: readonly [number, number] | null;
  readonly warnings: readonly string[];
}
const EARTH_R = 6378137;
interface PlanarFrame {
  toXY(lon: number, lat: number): [number, number];
  toLonLat(x: number, y: number): [number, number];
}
function frameAt(lon0: number, lat0: number): PlanarFrame {
  const kx = (Math.PI / 180) * EARTH_R * Math.cos((lat0 * Math.PI) / 180);
  const ky = (Math.PI / 180) * EARTH_R;
  return {
    toXY: (lon, lat) => [(lon - lon0) * kx, (lat - lat0) * ky],
    toLonLat: (x, y) => [lon0 + x / kx, lat0 + y / ky]
  };
}
interface Midpoint {
  readonly point: [number, number];
  readonly direction: [number, number];
}
function midpointOf(points: readonly [number, number][]): Midpoint | null {
  if (points.length < 2) return null;
  const cumulative = [0];
  for (let i = 1; i < points.length; i += 1) {
    cumulative.push(
      cumulative[i - 1] +
        Math.hypot(
          points[i][0] - points[i - 1][0],
          points[i][1] - points[i - 1][1]
        )
    );
  }
  const total = cumulative[cumulative.length - 1];
  if (!(total > 0)) return null;
  const target = total / 2;
  for (let i = 1; i < points.length; i += 1) {
    if (cumulative[i] < target) continue;
    const segmentLength = cumulative[i] - cumulative[i - 1];
    const ratio =
      segmentLength === 0 ? 0 : (target - cumulative[i - 1]) / segmentLength;
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const length = Math.hypot(dx, dy) || 1;
    return {
      point: [points[i - 1][0] + dx * ratio, points[i - 1][1] + dy * ratio],
      direction: [dx / length, dy / length]
    };
  }
  return null;
}
interface Crossing {
  readonly offsetM: number;
  readonly fraction: number;
}
function crossingsOf(
  planar: readonly [number, number][],
  a: readonly [number, number],
  b: readonly [number, number],
  spanM: number,
  fromMiddle: boolean
): Crossing[] {
  if (planar.length < 2) return [];
  const cumulative = [0];
  for (let i = 1; i < planar.length; i += 1) {
    cumulative.push(
      cumulative[i - 1] +
        Math.hypot(
          planar[i][0] - planar[i - 1][0],
          planar[i][1] - planar[i - 1][1]
        )
    );
  }
  const total = cumulative[cumulative.length - 1];
  if (!(total > 0)) return [];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const hits: Crossing[] = [];
  for (let i = 0; i < planar.length - 1; i += 1) {
    const ex = planar[i + 1][0] - planar[i][0];
    const ey = planar[i + 1][1] - planar[i][1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const px = planar[i][0] - a[0];
    const py = planar[i][1] - a[1];
    const t = (px * ey - py * ex) / den;
    const s = (px * dy - py * dx) / den;
    if (t < 0 || t > 1 || s < 0 || s > 1) continue;
    const segmentLength = cumulative[i + 1] - cumulative[i];
    hits.push({
      offsetM: (t - (fromMiddle ? 0.5 : 0)) * spanM,
      fraction: (cumulative[i] + s * segmentLength) / total
    });
  }
  const unique: Crossing[] = [];
  for (const hit of hits) {
    if (unique.some(item => Math.abs(item.offsetM - hit.offsetM) < 0.05)) {
      continue;
    }
    unique.push(hit);
  }
  return unique.sort((left, right) => left.offsetM - right.offsetM);
}
function usable(read: (raw: unknown) => Measure, raw: unknown): number | null {
  const measure = read(raw);
  return measure.state === "ok" ? measure.value : null;
}
function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}
export function buildCrossSection(
  selected: RawFeature<RawPipeProperties>,
  pipes: readonly RawFeature<RawPipeProperties>[],
  cut?: CutLine | null
): CrossSection | null {
  const selectedCoordinates = featureCoordinates(
    selected as never
  ) as Position[];
  if (selectedCoordinates.length < 2) return null;
  const lat0 =
    selectedCoordinates.reduce((sum, point) => sum + point[1], 0) /
    selectedCoordinates.length;
  const frame = frameAt(selectedCoordinates[0][0], lat0);
  const selectedPlanar = selectedCoordinates.map(([lon, lat]) =>
    frame.toXY(lon, lat)
  ) as [number, number][];
  const midpoint = midpointOf(selectedPlanar);
  if (!midpoint) return null;
  const [dx, dy] = midpoint.direction;
  const perpendicular: [number, number] = [-dy, dx];
  const autoA: [number, number] = [
    midpoint.point[0] - perpendicular[0] * CROSS_SECTION_HALF_M,
    midpoint.point[1] - perpendicular[1] * CROSS_SECTION_HALF_M
  ];
  const autoB: [number, number] = [
    midpoint.point[0] + perpendicular[0] * CROSS_SECTION_HALF_M,
    midpoint.point[1] + perpendicular[1] * CROSS_SECTION_HALF_M
  ];
  const fallbacks: string[] = [];
  let a = autoA;
  let b = autoB;
  let mode: CrossSection["mode"] = "auto";
  let cutLine: CutLine | null = null;
  let cutLengthM: number | null = null;
  if (cut) {
    const from = frame.toXY(cut.from[0], cut.from[1]);
    const to = frame.toXY(cut.to[0], cut.to[1]);
    const span = distanceMeters(cut.from, cut.to);
    if (span >= MIN_CUT_LINE_M) {
      a = from;
      b = to;
      mode = "custom";
      cutLine = cut;
      cutLengthM = span;
    } else {
      fallbacks.push(
        `切割线两端点相距 ${span.toFixed(2)} m，短于 ${MIN_CUT_LINE_M} m，按误点处理——已退回自动垂线。`
      );
    }
  }
  const spanM = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const custom = mode === "custom";
  const selectedObjectId =
    selected.properties?.OBJECTID === null ||
    selected.properties?.OBJECTID === undefined
      ? null
      : String(selected.properties.OBJECTID);
  const items: CrossSectionItem[] = [];
  for (const pipe of pipes) {
    const coordinates = featureCoordinates(pipe as never) as Position[];
    if (coordinates.length < 2) continue;
    const planar = coordinates.map(([lon, lat]) => frame.toXY(lon, lat)) as [
      number,
      number
    ][];
    for (const hit of crossingsOf(planar, a, b, spanM, !custom)) {
      const props = pipe.properties ?? ({} as RawPipeProperties);
      const edgeId =
        props.OBJECTID === null || props.OBJECTID === undefined
          ? "—"
          : String(props.OBJECTID);
      const elevation = valueAlong(
        [usable(readElevation, props.S_H), usable(readElevation, props.E_H)],
        hit.fraction
      );
      const cover = valueAlong(
        [usable(readCover, props.S_DEEP), usable(readCover, props.E_DEEP)],
        hit.fraction
      );
      const diameterMm = toNumber(props.D_S);
      const radius =
        diameterMm === null || diameterMm <= 0 ? null : diameterMm / 2000;
      const crown =
        elevation === null || radius === null ? null : elevation + radius;
      const invert =
        elevation === null || radius === null ? null : elevation - radius;
      const ground = crown === null || cover === null ? null : crown + cover;
      const missing: string[] = [];
      if (elevation === null) {
        const suspect = [props.S_H, props.E_H].some(
          raw => readElevation(raw).state === "suspect"
        );
        missing.push(suspect ? "高程疑似录错" : "中心高程缺采");
      }
      if (cover === null) {
        const suspect = [props.S_DEEP, props.E_DEEP].some(
          raw => readCover(raw).state === "suspect"
        );
        missing.push(suspect ? "埋深疑似录错" : "埋深缺采");
      }
      if (radius === null) missing.push("管径缺失");
      items.push({
        edgeId,
        selected: selectedObjectId !== null && edgeId === selectedObjectId,
        offsetM: hit.offsetM,
        fraction: hit.fraction,
        material: text(props.MATERIAL),
        diameterMm,
        sPoint: text(props.S_POINT),
        ePoint: text(props.E_POINT),
        coverM: cover,
        centerM: elevation,
        crownM: crown,
        invertM: invert,
        groundM: ground,
        missing
      });
    }
  }
  items.sort((left, right) => left.offsetM - right.offsetM);
  const chartable = items.filter(item => item.centerM !== null);
  const drawable = chartable.length > 0;
  const axisValues: number[] = [];
  for (const item of chartable) {
    if (item.centerM !== null) axisValues.push(item.centerM);
    if (item.crownM !== null) axisValues.push(item.crownM);
    if (item.invertM !== null) axisValues.push(item.invertM);
    if (item.groundM !== null) axisValues.push(item.groundM);
  }
  const elevationRange: readonly [number, number] | null = axisValues.length
    ? [Math.min(...axisValues), Math.max(...axisValues)]
    : null;
  const warnings: string[] = [...fallbacks];
  if (items.length === 0) {
    warnings.push(
      custom
        ? `切割线 ${spanM.toFixed(1)} m 范围内没有相交管线；换一条线或改回自动垂线。`
        : `垂线 ±${CROSS_SECTION_HALF_M} m 内没有相交管线；换一根管或放大后重试。`
    );
  } else if (!drawable) {
    warnings.push("相交管线都推不出中心高程（缺采或疑似录错），画不出横断面。");
  } else {
    const missingCenter = items.filter(item => item.centerM === null).length;
    if (missingCenter > 0) {
      warnings.push(
        `${missingCenter} 根相交管线推不出中心高程（缺采或疑似录错），未画。`
      );
    }
    const missingGround = items.filter(item => item.groundM === null).length;
    if (missingGround > 0) {
      warnings.push(
        `${missingGround} 根相交管线推不出地面高程，地面线在该处断开。`
      );
    }
    const missingDiameter = items.filter(
      item => item.diameterMm === null
    ).length;
    if (missingDiameter > 0) {
      warnings.push(
        `${missingDiameter} 根相交管线缺管径，只能画中心点，管顶/管底推不出来。`
      );
    }
  }
  return {
    mode,
    anchor: custom
      ? frame.toLonLat((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      : frame.toLonLat(midpoint.point[0], midpoint.point[1]),
    halfWidthM: CROSS_SECTION_HALF_M,
    cutLine,
    cutLengthM,
    axisMin: custom ? 0 : -CROSS_SECTION_HALF_M,
    axisMax: custom ? spanM : CROSS_SECTION_HALF_M,
    offsetLabel: custom ? "沿切割线距起点（m）" : "距选中管段中线（m）",
    items,
    drawable,
    elevationRange,
    warnings
  };
}
export interface SectionColumn {
  readonly key: string;
  readonly label: string;
}
export interface SectionTable {
  readonly columns: readonly SectionColumn[];
  readonly rows: readonly Record<string, string>[];
  readonly footer: string;
  readonly warnings: readonly string[];
}
export const CHAIN_COLUMNS: readonly SectionColumn[] = [
  { key: "station", label: "里程(m)" },
  { key: "point", label: "ID" },
  { key: "ground", label: "地面高程(m)" },
  { key: "center", label: "管线高程(m)" },
  { key: "diameter", label: "管径(mm)" },
  { key: "slope", label: "坡度" },
  { key: "gap", label: "间距(m)" },
  { key: "edgeId", label: "管段ID" }
];
export const CROSS_COLUMNS: readonly SectionColumn[] = [
  { key: "offset", label: "横向距(m)" },
  { key: "from", label: "起点号" },
  { key: "to", label: "终点号" },
  { key: "material", label: "管类-材质" },
  { key: "diameter", label: "管径（mm）" },
  { key: "cover", label: "埋深（m）" },
  { key: "center", label: "管线高程（m）" },
  { key: "edgeId", label: "要素ID" }
];
function meters2(value: number | null): string {
  return value === null ? "" : value.toFixed(2);
}
export function legacySlopePercent(
  deltaElevationM: number,
  chordM: number
): string {
  if (!(chordM > 0)) return "—";
  const rounded = Number(Math.abs(deltaElevationM).toFixed(2));
  return `${Math.round((rounded / chordM) * 10000) / 100}%`;
}
interface RowForward {
  readonly edgeId: string;
  readonly diameterMm: number | null;
  readonly chordM: number | null;
  readonly next: ChainPoint;
}
interface RowSeed {
  readonly stationM: number;
  readonly point: ChainPoint;
  readonly forward: RowForward | null;
  readonly borrowedDiameterMm: number | null;
}
function centerText(point: ChainPoint): string {
  if (point.elevation.state === "unknown") return "未采集";
  if (point.center === null) return "推不出";
  return `${meters2(point.center)}${point.elevation.state === "suspect" ? " ⚠" : ""}`;
}
function groundText(point: ChainPoint): string {
  if (point.elevation.state === "unknown") return "未采集";
  if (point.ground === null) return "推不出";
  const dirty =
    point.elevation.state === "suspect" || point.cover.state === "suspect";
  return `${meters2(point.ground)}${dirty ? " ⚠" : ""}`;
}
function slopeOf(seed: RowSeed, forward: RowForward): string {
  if (
    seed.point.elevation.state === "suspect" ||
    forward.next.elevation.state === "suspect"
  ) {
    return "—（疑似录错）";
  }
  if (
    forward.chordM === null ||
    seed.point.center === null ||
    forward.next.center === null
  ) {
    return "—";
  }
  return legacySlopePercent(
    seed.point.center - forward.next.center,
    forward.chordM
  );
}
function rowOf(seed: RowSeed): Record<string, string> {
  const forward = seed.forward;
  const diameter = forward ? forward.diameterMm : seed.borrowedDiameterMm;
  return {
    station: meters2(seed.stationM),
    point: seed.point.pointId ?? "—",
    ground: groundText(seed.point),
    center: centerText(seed.point),
    diameter: diameter === null ? "未采集" : meters2(diameter),
    slope: forward ? slopeOf(seed, forward) : "—",
    gap: forward ? meters2(forward.chordM) || "—" : "—",
    edgeId: forward ? forward.edgeId : "—"
  };
}
export const CHORD_LENGTH_TOLERANCE_M = 0.5;
function chordWarnings(
  items: ReadonlyArray<{
    lengthM: number;
    chordM: number | null;
  }>
): string[] {
  const curved = items.filter(
    item =>
      item.chordM !== null &&
      item.lengthM > 0 &&
      Math.abs(item.chordM - item.lengthM) > CHORD_LENGTH_TOLERANCE_M
  ).length;
  if (!curved) return [];
  return [
    `${curved} 段的端点直线距离与管长（LLENGTH）相差 ${CHORD_LENGTH_TOLERANCE_M} m 以上（弯管）：间距与坡度按直线距离计，横轴里程用管长，两者对不上是正常的。`
  ];
}
export function buildChainTable(profile: ChainProfile): SectionTable {
  const seeds: RowSeed[] = profile.runs.map(run => ({
    stationM: run.stationStart,
    point: run.fromPoint,
    forward: {
      edgeId: run.edgeId,
      diameterMm: run.diameterMm,
      chordM: run.chordM,
      next: run.toPoint
    },
    borrowedDiameterMm: null
  }));
  const last = profile.runs[profile.runs.length - 1];
  if (last) {
    seeds.push({
      stationM: last.stationEnd,
      point: last.toPoint,
      forward: null,
      borrowedDiameterMm: last.diameterMm
    });
  }
  const warnings = chordWarnings(
    profile.runs.map(run => ({ lengthM: run.lengthM, chordM: run.chordM }))
  );
  if (profile.lengthIsApprox) {
    warnings.push("里程列含几何长度估算的段，不是台账管长。");
  }
  return {
    columns: CHAIN_COLUMNS,
    rows: seeds.map(rowOf),
    footer:
      profile.firstLastGapM === null
        ? `合计里程 ${meters2(profile.totalLengthM)} m · 首末端点间距推不出（缺几何）`
        : `合计里程 ${meters2(profile.totalLengthM)} m · 首末端点间距 ${meters2(profile.firstLastGapM)} m`,
    warnings
  };
}
export function buildSectionTable(
  section: LongitudinalSection,
  coordinates: readonly Position[] | null,
  edgeId = ""
): SectionTable {
  const chordM =
    coordinates && coordinates.length >= 2
      ? distanceMeters(coordinates[0], coordinates[coordinates.length - 1])
      : null;
  const [from, to] = section.ends;
  const fromPoint = chainPointOf(0, from.pointId ?? "", "from", from);
  const toPoint = chainPointOf(
    section.lengthM ?? 0,
    to.pointId ?? "",
    "to",
    to
  );
  const forward: RowForward = {
    edgeId,
    diameterMm: section.diameterMm,
    chordM,
    next: toPoint
  };
  return {
    columns: CHAIN_COLUMNS,
    rows: [
      rowOf({
        stationM: 0,
        point: fromPoint,
        forward,
        borrowedDiameterMm: null
      }),
      rowOf({
        stationM: section.lengthM ?? 0,
        point: toPoint,
        forward: null,
        borrowedDiameterMm: section.diameterMm
      })
    ],
    footer:
      chordM === null
        ? "首末端点间距推不出（这根管段没有几何）"
        : `首末端点间距 ${meters2(chordM)} m`,
    warnings: chordWarnings([{ lengthM: section.lengthM ?? 0, chordM }])
  };
}
function crossCell(
  value: number | null,
  missing: readonly string[],
  suspectReason: string
): string {
  if (value !== null) return meters2(value);
  return missing.includes(suspectReason) ? "—（疑似录错）" : "未采集";
}
export function buildCrossTable(cross: CrossSection): SectionTable {
  return {
    columns: CROSS_COLUMNS,
    rows: cross.items.map(item => ({
      offset: meters2(item.offsetM),
      from: item.sPoint ?? "—",
      to: item.ePoint ?? "—",
      material: item.material ?? "未采集",
      diameter: item.diameterMm === null ? "未采集" : meters2(item.diameterMm),
      cover: crossCell(item.coverM, item.missing, "埋深疑似录错"),
      center: crossCell(item.centerM, item.missing, "高程疑似录错"),
      edgeId: item.edgeId
    })),
    footer:
      cross.mode === "custom"
        ? `自定义切割线 ${meters2(cross.cutLengthM ?? 0)} m · 交点 ${cross.items.length} 个`
        : `自动垂线 ±${cross.halfWidthM} m · 交点 ${cross.items.length} 个`,
    warnings: cross.warnings
  };
}
