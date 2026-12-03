import { callApi } from "@/api/adapters/client";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export interface GisBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export interface RawPipeProperties {
  OBJECTID: number;
  MATERIAL: string | null;
  D_S: number | string | null;
  ROAD: string | null;
  STATUS: string | null;
  S_POINT: string | null;
  E_POINT: string | null;
  LLENGTH: number | string | null;
  S_DEEP: number | string | null;
  E_DEEP: number | string | null;
  S_H: number | string | null;
  E_H: number | string | null;
}
export interface RawPointProperties {
  OBJECTID: number;
  SCODE: string | null;
  FEATURE: string | null;
  PNO: string | null;
  MATERIAL: string | null;
  SPEC: string | null;
  DEEP: number | string | null;
  ROAD: string | null;
  ONOFF: string | null;
  STAURS: string | null;
  EXP_NO: string | null;
}
export interface RawFeature<P> {
  type: "Feature";
  geometry: Record<string, unknown>;
  properties: P;
}
export interface RawFeatureCollection<P> {
  type: "FeatureCollection";
  features: RawFeature<P>[];
}
export interface RawValvePage {
  dataList: Record<string, unknown>[];
  pageNo: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface ValveQuery {
  pno?: string;
  material?: string;
  spec?: string;
  pageNo?: number;
  pageSize?: number;
}
export interface RoadGroup {
  road: string;
  lineCount: number;
  pointCount: number;
  length: number;
}
export interface RoadQuerySummary {
  lineCount: number;
  pointCount: number;
  valveCount: number;
  totalLength: number;
  roadCount: number;
}
export interface RawRoadQueryResult {
  road: string;
  bufferKm?: number;
  bufferApplied?: boolean;
  extent: RoadExtent | null;
  extentSource: "road-layer" | "address" | "none";
  extentCached: boolean;
  lines: RawFeatureCollection<RawPipeProperties>;
  points: RawFeatureCollection<RawPointProperties>;
  roadGroups: RoadGroup[];
  summary: RoadQuerySummary;
}
export interface RoadExtent {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export const GIS_ENDPOINTS = {
  pipeLines: {
    opId: "gis.pipeLines",
    method: "get",
    path: "/gis/pipeLines"
  },
  pipePoints: {
    opId: "gis.pipePoints",
    method: "get",
    path: "/gis/pipePoints"
  },
  valves: { opId: "gis.valves", method: "get", path: "/gis/valves" },
  updateValveState: {
    opId: "gis.updateValveState",
    method: "post",
    path: "/gis/valves/{objectid}/state"
  },
  queryByRoad: {
    opId: "gis.queryByRoad",
    method: "get",
    path: "/gis/query/byRoad"
  },
  queryByAttribute: {
    opId: "gis.queryByAttribute",
    method: "post",
    path: "/gis/query/byAttribute"
  },
  statsPipes: {
    opId: "gis.statsPipes",
    method: "post",
    path: "/gis/stats/pipes"
  },
  statsFacets: {
    opId: "gis.statsFacets",
    method: "get",
    path: "/gis/stats/facets"
  },
  listValvePlans: {
    opId: "gis.listValvePlans",
    method: "get",
    path: "/gis/analysis/plans"
  },
  saveValvePlan: {
    opId: "gis.saveValvePlan",
    method: "post",
    path: "/gis/analysis/plans"
  },
  readValvePlan: {
    opId: "gis.readValvePlan",
    method: "get",
    path: "/gis/analysis/plans/{name}"
  },
  deleteValvePlan: {
    opId: "gis.deleteValvePlan",
    method: "delete",
    path: "/gis/analysis/plans/{name}"
  }
} as const;
function bboxQuery(bbox?: GisBBox): Record<string, number> | undefined {
  if (!bbox) return undefined;
  const values = [bbox.minX, bbox.minY, bbox.maxX, bbox.maxY];
  if (!values.every(Number.isFinite)) return undefined;
  return {
    minX: bbox.minX,
    minY: bbox.minY,
    maxX: bbox.maxX,
    maxY: bbox.maxY
  };
}
function toFeatureCollection<P>(
  outcome: Outcome<RawFeatureCollection<P>>
): Outcome<RawFeatureCollection<P>> {
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as RawFeatureCollection<P> | null;
  const ok =
    !!data && data.type === "FeatureCollection" && Array.isArray(data.features);
  if (!ok) {
    return {
      ok: false,
      kind: "parse",
      message: "图层返回的不是 FeatureCollection，已拒绝交给地图",
      shape: outcome.shape,
      status: 200
    };
  }
  return data.features.length === 0
    ? { ...outcome, data, noData: true }
    : { ...outcome, data };
}
export async function pipeLayers(
  bbox?: GisBBox,
  signal?: AbortSignal
): Promise<Outcome<RawFeatureCollection<RawPipeProperties>>> {
  const endpoint = GIS_ENDPOINTS.pipeLines;
  const outcome = await callApi<RawFeatureCollection<RawPipeProperties>>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      query: bboxQuery(bbox),
      signal
    },
    "object"
  );
  return toFeatureCollection(outcome);
}
export async function pipePoints(
  bbox?: GisBBox,
  signal?: AbortSignal
): Promise<Outcome<RawFeatureCollection<RawPointProperties>>> {
  const endpoint = GIS_ENDPOINTS.pipePoints;
  const outcome = await callApi<RawFeatureCollection<RawPointProperties>>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      query: bboxQuery(bbox),
      signal
    },
    "object"
  );
  return toFeatureCollection(outcome);
}
export async function valvePage(
  params: ValveQuery = {},
  signal?: AbortSignal
): Promise<Outcome<RawValvePage | null>> {
  const endpoint = GIS_ENDPOINTS.valves;
  return callApi<RawValvePage | null>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      query: {
        pno: params.pno,
        material: params.material,
        spec: params.spec,
        pageNo: params.pageNo ?? 1,
        pageSize: params.pageSize ?? 10
      },
      signal
    },
    "object"
  );
}
export async function updateValveState(
  objectid: number,
  onoff: string,
  signal?: AbortSignal
): Promise<Outcome<unknown>> {
  const endpoint = GIS_ENDPOINTS.updateValveState;
  return callApi<unknown>(
    {
      opId: endpoint.opId,
      method: "post",
      path: endpoint.path.replace("{objectid}", String(objectid)),
      form: { onoff },
      signal
    },
    "object"
  );
}
function isFeatureCollection(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const fc = value as {
    type?: unknown;
    features?: unknown;
  };
  return fc.type === "FeatureCollection" && Array.isArray(fc.features);
}
export interface RoadQueryOptions {
  bufferKm?: number;
  signal?: AbortSignal;
}
export async function queryByRoad(
  road: string,
  options: RoadQueryOptions = {}
): Promise<Outcome<RawRoadQueryResult | null>> {
  const keyword = String(road ?? "").trim();
  if (!keyword) {
    return {
      ok: false,
      kind: "business",
      message: "请输入要查询的道路名",
      shape: "bare_json",
      status: 200
    };
  }
  const endpoint = GIS_ENDPOINTS.queryByRoad;
  const query: Record<string, unknown> = { road: keyword };
  if (
    typeof options.bufferKm === "number" &&
    Number.isFinite(options.bufferKm)
  ) {
    query.bufferKm = options.bufferKm;
  }
  const outcome = await callApi<RawRoadQueryResult | null>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      query,
      signal: options.signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as RawRoadQueryResult | null;
  if (
    !data ||
    !isFeatureCollection(data.lines) ||
    !isFeatureCollection(data.points) ||
    !Array.isArray(data.roadGroups) ||
    !data.summary
  ) {
    return {
      ok: false,
      kind: "parse",
      message: "道路查询返回的不是两份 FeatureCollection，已拒绝交给地图",
      shape: outcome.shape,
      status: 200
    };
  }
  return {
    ...outcome,
    data,
    noData:
      data.lines.features.length === 0 && data.points.features.length === 0
  };
}
export interface AttributeQueryParams {
  target?: "line" | "point";
  material?: string;
  status?: string;
  minDiameter?: number;
  maxDiameter?: number;
  pointType?: string;
  feature?: string;
  onoff?: string;
  keyword?: string;
  bbox?: [number, number, number, number];
  rings?: number[][][];
  limit?: number;
}
export interface AttributeApplied {
  target: "line" | "point";
  material: string | null;
  status: string | null;
  minDiameter: number | null;
  maxDiameter: number | null;
  pointType: string | null;
  feature: string | null;
  onoff: string | null;
  keyword: string | null;
  bbox: RoadExtent | null;
  rings: number[][][] | null;
}
export interface AttributeQuerySummary {
  lineCount: number;
  pointCount: number;
  valveCount: number;
  totalLength: number;
  limit: number;
}
export interface RawAttributeQueryResult {
  applied: AttributeApplied;
  lines: RawFeatureCollection<RawPipeProperties>;
  points: RawFeatureCollection<RawPointProperties>;
  summary: AttributeQuerySummary;
  truncated: {
    lines: boolean;
    points: boolean;
  };
}
export async function queryByAttribute(
  params: AttributeQueryParams,
  signal?: AbortSignal
): Promise<Outcome<RawAttributeQueryResult | null>> {
  const endpoint = GIS_ENDPOINTS.queryByAttribute;
  const body: Record<string, unknown> = {};
  for (const key of [
    "target",
    "material",
    "status",
    "minDiameter",
    "maxDiameter",
    "pointType",
    "feature",
    "onoff",
    "keyword",
    "limit"
  ] as const) {
    const value = params[key];
    if (value !== undefined && value !== null && value !== "")
      body[key] = value;
  }
  if (params.bbox && params.bbox.every(Number.isFinite)) {
    body.bbox = params.bbox;
  }
  if (params.rings && params.rings.length > 0) {
    body.rings = params.rings;
  }
  const outcome = await callApi<RawAttributeQueryResult | null>(
    {
      opId: endpoint.opId,
      method: "post",
      path: endpoint.path,
      json: body,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as RawAttributeQueryResult | null;
  if (
    !data ||
    !isFeatureCollection(data.lines) ||
    !isFeatureCollection(data.points) ||
    !data.summary ||
    !data.truncated
  ) {
    return {
      ok: false,
      kind: "parse",
      message: "属性查询返回的不是两份 FeatureCollection，已拒绝交给地图",
      shape: outcome.shape,
      status: 200
    };
  }
  return {
    ...outcome,
    data,
    noData:
      data.lines.features.length === 0 && data.points.features.length === 0
  };
}
export interface StatsBucket {
  key: string;
  lineCount?: number;
  pointCount?: number;
  count?: number;
  length?: number;
  share: number;
}
export interface StatsTotals {
  lineCount: number;
  pointCount: number;
  valveCount: number;
  totalLength: number;
  avgLength: number;
  materialCount: number;
  addressCount: number;
}
export interface RawStatsFacets {
  materials: string[];
  statuses: string[];
  pointTypes: string[];
  features: string[];
  onoffs: string[];
  diameters: number[];
  lineCount: number;
  pointCount: number;
}
export interface RawStatsResult {
  scope: "all" | "bbox" | "polygon";
  scopeBBox: RoadExtent | null;
  scopeNote: string;
  totals: StatsTotals;
  byMaterial: StatsBucket[];
  byDiameter: StatsBucket[];
  byStatus: StatsBucket[];
  byAddress: StatsBucket[];
  byAddressOmitted: number;
  byPointType: StatsBucket[];
  byPointFeature: StatsBucket[];
  facets: RawStatsFacets;
}
export interface StatsQueryParams {
  rings?: number[][][];
  bbox?: GisBBox;
}
export async function statsPipes(
  params: StatsQueryParams = {},
  signal?: AbortSignal
): Promise<Outcome<RawStatsResult | null>> {
  const endpoint = GIS_ENDPOINTS.statsPipes;
  const body: Record<string, unknown> = {};
  if (params.rings && params.rings.length > 0) body.rings = params.rings;
  const bbox = bboxQuery(params.bbox);
  if (bbox) body.bbox = [bbox.minX, bbox.minY, bbox.maxX, bbox.maxY];
  const outcome = await callApi<RawStatsResult | null>(
    {
      opId: endpoint.opId,
      method: "post",
      path: endpoint.path,
      json: body,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as RawStatsResult | null;
  const arrays = data
    ? [
        data.byMaterial,
        data.byDiameter,
        data.byStatus,
        data.byAddress,
        data.byPointType,
        data.byPointFeature
      ]
    : [];
  if (
    !data ||
    !data.totals ||
    !data.facets ||
    arrays.some(a => !Array.isArray(a))
  ) {
    return {
      ok: false,
      kind: "parse",
      message: "统计返回的分组结构不完整，已拒绝渲染",
      shape: outcome.shape,
      status: 200
    };
  }
  return {
    ...outcome,
    data,
    noData: data.totals.lineCount === 0 && data.totals.pointCount === 0
  };
}
export type ValvePlanKind = "burst" | "valve";
export interface RawValvePlanRow {
  name: string;
  kind: ValvePlanKind;
  edgeId: string | null;
  sourceNodeId: string | null;
  createdAt: string;
  createdBy: string | null;
}
export interface RawValvePlan {
  name: string;
  kind: ValvePlanKind;
  edgeId: string | null;
  sourceNodeId: string | null;
  createdAt: string;
  createdBy: string | null;
  features: Record<string, unknown>;
}
export interface ValvePlanPayload {
  name: string;
  kind: ValvePlanKind;
  edgeId?: string | null;
  sourceNodeId?: string | null;
  features: Record<string, unknown>;
}
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export async function listValvePlans(signal?: AbortSignal): Promise<
  Outcome<{
    plans: RawValvePlanRow[];
  } | null>
> {
  const endpoint = GIS_ENDPOINTS.listValvePlans;
  const outcome = await callApi<{
    plans: RawValvePlanRow[];
  } | null>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as {
    plans?: unknown;
  } | null;
  if (!isPlainObject(data) || !Array.isArray(data.plans)) {
    return {
      ok: false,
      kind: "parse",
      message: "预案列表形状不对（缺 plans 数组），已拒绝渲染",
      shape: outcome.shape,
      status: 200
    };
  }
  const plans = data.plans as RawValvePlanRow[];
  return { ...outcome, data: { plans }, noData: plans.length === 0 };
}
export async function saveValvePlan(
  payload: ValvePlanPayload,
  signal?: AbortSignal
): Promise<
  Outcome<{
    name?: string;
    createdAt?: string;
  } | null>
> {
  const endpoint = GIS_ENDPOINTS.saveValvePlan;
  const body: Record<string, unknown> = {
    name: payload.name,
    kind: payload.kind,
    features: payload.features
  };
  if (payload.edgeId) body.edgeId = payload.edgeId;
  if (payload.sourceNodeId) body.sourceNodeId = payload.sourceNodeId;
  return callApi<{
    name?: string;
    createdAt?: string;
  } | null>(
    {
      opId: endpoint.opId,
      method: "post",
      path: endpoint.path,
      json: body,
      signal
    },
    "object"
  );
}
export async function readValvePlan(
  name: string,
  signal?: AbortSignal
): Promise<Outcome<RawValvePlan | null>> {
  const endpoint = GIS_ENDPOINTS.readValvePlan;
  const outcome = await callApi<RawValvePlan | null>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path.replace("{name}", encodeURIComponent(name)),
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as RawValvePlan | null;
  if (!isPlainObject(data) || !isPlainObject(data.features)) {
    return {
      ok: false,
      kind: "parse",
      message: "预案内容形状不对（缺 features 对象），已拒绝复原分析",
      shape: outcome.shape,
      status: 200
    };
  }
  return { ...outcome, data };
}
export async function deleteValvePlan(
  name: string,
  signal?: AbortSignal
): Promise<
  Outcome<{
    name?: string;
    deleted?: number;
  } | null>
> {
  const endpoint = GIS_ENDPOINTS.deleteValvePlan;
  return callApi<{
    name?: string;
    deleted?: number;
  } | null>(
    {
      opId: endpoint.opId,
      method: "delete",
      path: endpoint.path.replace("{name}", encodeURIComponent(name)),
      signal
    },
    "object"
  );
}
export async function statsFacets(
  signal?: AbortSignal
): Promise<Outcome<RawStatsFacets | null>> {
  const endpoint = GIS_ENDPOINTS.statsFacets;
  const outcome = await callApi<RawStatsFacets | null>(
    {
      opId: endpoint.opId,
      method: "get",
      path: endpoint.path,
      signal
    },
    "object"
  );
  if (isFailure(outcome)) return outcome;
  const data = outcome.data as unknown as RawStatsFacets | null;
  if (
    !data ||
    !Array.isArray(data.materials) ||
    !Array.isArray(data.onoffs) ||
    !Array.isArray(data.diameters)
  ) {
    return {
      ok: false,
      kind: "parse",
      message: "统计字典形状不对，已拒绝渲染下拉",
      shape: outcome.shape,
      status: 200
    };
  }
  return { ...outcome, data };
}
