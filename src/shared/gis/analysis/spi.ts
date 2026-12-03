import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import type { ClippedPiece, Position } from "@/shared/gis/analysis/measure";
import type { BurstResult, Topology } from "@/shared/gis/analysis/topology";

export type EngineMode = "demo" | "http";

export type BufferMembership = "intersects" | "contains";
export const DEFAULT_BUFFER_RADIUS_M = 500;
export const MIN_BUFFER_RADIUS_M = 1;
export const MAX_BUFFER_RADIUS_M = 50000;
export interface BufferSource {
  readonly kind: "pipe" | "point" | "road";
  readonly id: string;
  readonly label: string;
  readonly lines: readonly (readonly Position[])[];
  readonly points: readonly Position[];
}
export interface BufferPipeHit {
  readonly id: string;
  readonly road: string | null;
  readonly material: string | null;
  readonly diameterMm: number | null;
  readonly lengthM: number | null;
  readonly distanceM: number;
}
export interface BufferPointHit {
  readonly id: string;
  readonly nodeId: string | null;
  readonly scode: string | null;
  readonly feature: string | null;
  readonly pno: string | null;
  readonly distanceM: number;
  readonly position: Position;
}
export interface BufferStats {
  readonly pipes: number;
  readonly points: number;
  readonly pipeLengthM: number;
  readonly unknownLengthPipes: number;
}
export interface BufferResult {
  readonly source: BufferSource;
  readonly radiusM: number;
  readonly membership: BufferMembership;
  readonly pipeHits: readonly BufferPipeHit[];
  readonly pointHits: readonly BufferPointHit[];
  readonly stats: BufferStats;
}
export function clampBufferRadius(radiusM: number): number {
  if (!Number.isFinite(radiusM)) return DEFAULT_BUFFER_RADIUS_M;
  return Math.min(MAX_BUFFER_RADIUS_M, Math.max(MIN_BUFFER_RADIUS_M, radiusM));
}

export const DEFAULT_BATCH_RADIUS_M = 5;
export const MIN_BATCH_RADIUS_M = 1;
export const MAX_BATCH_RADIUS_M = 1000;
export function clampBatchRadius(radiusM: number): number {
  if (!Number.isFinite(radiusM)) return DEFAULT_BATCH_RADIUS_M;
  return Math.min(MAX_BATCH_RADIUS_M, Math.max(MIN_BATCH_RADIUS_M, radiusM));
}
export interface BatchPair {
  readonly id: string;
  readonly material: string | null;
  readonly diameterMm: number;
  readonly startCoverM: number | null;
  readonly endCoverM: number | null;
  readonly centerGapM: number;
}
export interface VerticalBatchRow extends BatchPair {
  readonly startCoverM: number;
  readonly endCoverM: number;
  readonly verticalM: number;
  readonly standardM: number;
  readonly compliant: boolean;
  readonly overlapping: boolean;
}
export interface HorizontalBatchRow extends BatchPair {
  readonly horizontalM: number;
  readonly standardM: number;
  readonly compliant: boolean;
  readonly overlapping: boolean;
}
export interface ClearanceBatchStats {
  readonly total: number;
  readonly scanned: number;
  readonly self: number;
  readonly sharedEndpoint: number;
  readonly missingCover: number;
  readonly missingDiameter: number;
  readonly computed: number;
  readonly nonCompliant: number;
  readonly overlapping: number;
}
export interface ClearanceBatchResult<Row> {
  readonly rows: readonly Row[];
  readonly stats: ClearanceBatchStats;
  readonly baseline: readonly [string, boolean];
}
export interface Envelope {
  readonly topM: number;
  readonly bottomM: number;
}

export interface CoverRow {
  readonly id: string;
  readonly road: string | null;
  readonly material: string | null;
  readonly diameterMm: number;
  readonly coverDepthM: number;
  readonly compliant: boolean;
  readonly deficitM: number;
}
export interface CoverStats {
  readonly total: number;
  readonly computed: number;
  readonly nonCompliant: number;
  readonly missingCover: number;
  readonly missingDiameter: number;
}
export interface CoverResult {
  readonly rows: readonly CoverRow[];
  readonly stats: CoverStats;
}

export interface DemolitionPointRow {
  readonly id: string;
  readonly scode: string | null;
  readonly expNo: string | null;
  readonly position: Position;
}
export interface DemolitionPipeRow {
  readonly id: string;
  readonly material: string | null;
  readonly startCover: number | string | null;
  readonly endCover: number | string | null;
  readonly clippedLengthM: number;
  readonly fullyInside: boolean;
  readonly pieces: readonly ClippedPiece[];
}
export interface DemolitionScodeCount {
  readonly scode: string | null;
  readonly count: number;
}
export interface DemolitionStats {
  readonly pointTotal: number;
  readonly pipeTotal: number;
  readonly pipeLengthM: number;
  readonly rangeAreaM2: number | null;
  readonly noGeometryPipes: number;
}
export interface DemolitionResult {
  readonly points: readonly DemolitionPointRow[];
  readonly pipes: readonly DemolitionPipeRow[];
  readonly scodeCounts: readonly DemolitionScodeCount[];
  readonly stats: DemolitionStats;
  readonly ring: readonly Position[];
}

export const HYDRANT_SCODE = "消防栓";
export const DEFAULT_FIRE_RADIUS_M = 100;
export function clampFireRadius(radiusM: number): number {
  if (!Number.isFinite(radiusM)) return DEFAULT_FIRE_RADIUS_M;
  return Math.min(MAX_BUFFER_RADIUS_M, Math.max(MIN_BUFFER_RADIUS_M, radiusM));
}
export interface FireHydrantRow {
  readonly id: string;
  readonly scode: string | null;
  readonly expNo: string | null;
  readonly distanceM: number;
  readonly position: Position;
}
export interface FirePipeRow {
  readonly id: string;
  readonly road: string | null;
  readonly material: string | null;
  readonly diameterMm: number | null;
  readonly lengthM: number | null;
  readonly distanceM: number;
}
export interface FireAffectedRow {
  readonly id: string;
  readonly road: string | null;
  readonly material: string | null;
  readonly diameterMm: number | null;
  readonly lengthM: number | null;
  readonly distanceM: number | null;
  readonly inRadius: boolean;
  readonly isBurstEdge: boolean;
}
export interface FireStats {
  readonly hydrants: number;
  readonly pipes: number;
  readonly pipeLengthM: number;
  readonly unknownLengthPipes: number;
  readonly affectedEdges: number;
  readonly affectedLengthM: number;
  readonly boundaryValves: number;
}
export interface FireResult {
  readonly center: Position;
  readonly radiusM: number;
  readonly hydrants: readonly FireHydrantRow[];
  readonly pipes: readonly FirePipeRow[];
  readonly edgeId: string | null;
  readonly sourceNodeId: string | null;
  readonly edgePickedBy: "user" | "nearest" | null;
  readonly burst: BurstResult | null;
  readonly affectedPipes: readonly FireAffectedRow[];
  readonly burstReason: string | null;
  readonly notes: readonly string[];
  readonly stats: FireStats;
}
export interface FireInput {
  readonly center: Position;
  readonly radiusM: number;
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly points: readonly RawFeature<RawPointProperties>[];
  readonly topology: Topology | null;
  readonly edgeId?: string | null;
}

export interface RegionPairRow {
  readonly idA: string;
  readonly idB: string;
  readonly horizontalM: number;
  readonly horizontalDeficitM: number;
  readonly verticalM: number | null;
  readonly verticalDeficitM: number | null;
  readonly horizontalOverlapping: boolean;
  readonly verticalOverlapping: boolean;
}
export interface RegionCoverRow {
  readonly id: string;
  readonly material: string | null;
  readonly diameterMm: number;
  readonly startCoverM: number;
  readonly endCoverM: number;
  readonly coverDepthM: number;
  readonly deficitM: number;
}
export interface RegionSweepStats {
  readonly total: number;
  readonly pairs: number;
  readonly pairRows: number;
  readonly coverRows: number;
  readonly missingCover: number;
  readonly missingDiameter: number;
  readonly pairsMissingCover: number;
  readonly pairsMissingDiameter: number;
}
export interface RegionSweepResult {
  readonly pairs: readonly RegionPairRow[];
  readonly covers: readonly RegionCoverRow[];
  readonly stats: RegionSweepStats;
}

export interface BufferInput {
  readonly source: BufferSource;
  readonly radiusM: number;
  readonly membership: BufferMembership;
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly points: readonly RawFeature<RawPointProperties>[];
}
export interface CoverInput {
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly ring: readonly Position[] | null;
}
export interface RegionSweepInput {
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly ring: readonly Position[] | null;
}
export interface DemolitionInput {
  readonly points: readonly RawFeature<RawPointProperties>[];
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly ring: readonly Position[];
}
export type BatchKind = "vertical" | "horizontal";
export interface ClearanceBatchInput<Kind extends BatchKind = BatchKind> {
  readonly kind: Kind;
  readonly baseline: RawFeature<RawPipeProperties>;
  readonly pipes: readonly RawFeature<RawPipeProperties>[];
  readonly radiusM: number;
}
export type BatchRowFor<Kind extends BatchKind> = Kind extends "vertical"
  ? VerticalBatchRow
  : HorizontalBatchRow;

/**
 * 分析引擎 SPI。
 *
 * 六个方法一律返回 Promise：社区版 DemoEngine 是纯内存计算（同步也能算），
 * 但商业版 HttpAnalysisEngine 要走网络，不能为了社区版好看就把接口钉成同步
 * ——那会逼商业实现去做同步 XHR。上层的用法统一为 `await`，两种实现无差别。
 */
export interface AnalysisEngine {
  analyzeBuffer(input: BufferInput): Promise<BufferResult>;
  analyzeCoverDepth(input: CoverInput): Promise<CoverResult>;
  analyzeRegionSweep(input: RegionSweepInput): Promise<RegionSweepResult>;
  analyzeDemolition(input: DemolitionInput): Promise<DemolitionResult>;
  analyzeFire(input: FireInput): Promise<FireResult>;
  analyzeBatch<Kind extends BatchKind>(
    input: ClearanceBatchInput<Kind>
  ): Promise<ClearanceBatchResult<BatchRowFor<Kind>>>;
}
