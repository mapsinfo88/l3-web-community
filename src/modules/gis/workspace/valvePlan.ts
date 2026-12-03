import type { RawValvePlanRow, ValvePlanKind } from "@/api/gis";
import type {
  BurstResult,
  Topology,
  ValveRef,
  ValveState
} from "@/shared/gis/analysis/topology";
export const PLAN_NAME_MAX = 64;
const VALVE_STATES: readonly ValveState[] = [
  "open",
  "closed",
  "fault",
  "unknown"
];
const STAT_KEYS = [
  "affectedEdges",
  "affectedLengthM",
  "unknownLengthEdges",
  "boundaryValves",
  "valvesToClose",
  "alreadyClosedValves",
  "failedValves"
] as const;
export function dateStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}
export function defaultPlanName(
  kind: ValvePlanKind,
  edgeId: string | null,
  date: Date = new Date()
): string {
  const label = kind === "burst" ? "爆管预案" : "关阀预案";
  return `${label}-${edgeId || "未选管段"}-${dateStamp(date)}`.slice(
    0,
    PLAN_NAME_MAX
  );
}
export function planNameProblem(name: string): string | null {
  const value = String(name ?? "").trim();
  if (!value) return "请先给预案起个名字。";
  if (value.length > PLAN_NAME_MAX) {
    return `预案名称过长：限 ${PLAN_NAME_MAX} 字，当前 ${value.length} 字。`;
  }
  if (value.includes("/")) {
    return "预案名称不能包含 /：读取按名字走路径，带斜杠的名字存进去就取不出来。";
  }
  return null;
}
function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}
function isTextArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}
function isValveLike(value: unknown): value is ValveRef {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const nullableText =
    (typeof v.pointObjectId === "string" || v.pointObjectId == null) &&
    (typeof v.pno === "string" || v.pno == null);
  return (
    isText(v.nodeId) &&
    nullableText &&
    VALVE_STATES.includes(v.state as ValveState) &&
    typeof v.failed === "boolean" &&
    typeof v.faulty === "boolean" &&
    typeof v.alreadyClosed === "boolean" &&
    typeof v.actionable === "boolean"
  );
}
export interface StoredBurst {
  readonly ok: boolean;
  readonly result: BurstResult | null;
  readonly reason: string | null;
}
const bad = (reason: string): StoredBurst => ({
  ok: false,
  result: null,
  reason
});
export function encodeBurst(result: BurstResult): Record<string, unknown> {
  return JSON.parse(JSON.stringify(result)) as Record<string, unknown>;
}
export function decodeBurst(features: unknown): StoredBurst {
  if (!features || typeof features !== "object" || Array.isArray(features)) {
    return bad("预案内容不是 JSON 对象。");
  }
  const f = features as Record<string, unknown>;
  if (!isText(f.edgeId)) return bad("预案内容缺爆管管段号。");
  if (!isText(f.sourceNodeId)) return bad("预案内容缺水源侧端点号。");
  if (!isText(f.farNodeId)) return bad("预案内容缺另一端端点号。");
  for (const key of ["oneTimeComplete", "isolatable", "looped"] as const) {
    if (typeof f[key] !== "boolean") return bad(`预案内容缺 ${key} 判词。`);
  }
  for (const key of [
    "affectedEdgeIds",
    "affectedNodeIds",
    "warnings"
  ] as const) {
    if (!isTextArray(f[key])) return bad(`预案内容缺 ${key} 清单。`);
  }
  if (!f.stats || typeof f.stats !== "object") {
    return bad("预案内容缺统计表。");
  }
  const stats = f.stats as Record<string, unknown>;
  const badStats = STAT_KEYS.filter(
    key => typeof stats[key] !== "number" || !Number.isFinite(stats[key])
  );
  if (badStats.length) {
    return bad(`预案统计里 ${badStats.join(" / ")} 不是数字。`);
  }
  const lists = [
    ["一次关阀", f.oneTimeValves],
    ["围界阀门", f.boundaryValves],
    ["失效穿透阀", f.ineffectiveValves]
  ] as const;
  for (const [label, list] of lists) {
    if (!Array.isArray(list)) return bad(`预案内容缺${label}清单。`);
    if (!list.every(isValveLike)) {
      return bad(`预案内容里的${label}有条目形状不对，已拒绝复原清单。`);
    }
  }
  return {
    ok: true,
    result: {
      edgeId: f.edgeId,
      sourceNodeId: f.sourceNodeId,
      farNodeId: f.farNodeId,
      oneTimeValves: f.oneTimeValves as ValveRef[],
      oneTimeComplete: f.oneTimeComplete as boolean,
      boundaryValves: f.boundaryValves as ValveRef[],
      ineffectiveValves: f.ineffectiveValves as ValveRef[],
      affectedEdgeIds: f.affectedEdgeIds as string[],
      affectedNodeIds: f.affectedNodeIds as string[],
      isolatable: f.isolatable as boolean,
      looped: f.looped as boolean,
      stats: stats as unknown as BurstResult["stats"],
      warnings: f.warnings as string[]
    },
    reason: null
  };
}
export function failedValvesOf(result: BurstResult): string[] {
  const ids = new Set<string>();
  for (const list of [
    result.oneTimeValves,
    result.boundaryValves,
    result.ineffectiveValves
  ]) {
    for (const valve of list) {
      if (valve.failed) ids.add(valve.nodeId);
    }
  }
  return [...ids];
}
export function planStaleness(
  result: BurstResult,
  topology: Topology | null
): string[] {
  if (!topology) {
    return ["管网拓扑还没装载完，暂无法核对这份预案与现状是否一致。"];
  }
  const notes: string[] = [];
  const edge = topology.edges.get(result.edgeId);
  if (!edge) {
    notes.push(
      `爆管管段 ${result.edgeId} 在当前拓扑里已经找不到了（管段删过或端点缺失），` +
        "下面这份清单是存预案当时的结果。"
    );
    return notes;
  }
  if (result.sourceNodeId !== edge.a && result.sourceNodeId !== edge.b) {
    notes.push(
      `当时点的水源侧端点 ${result.sourceNodeId} 已不属于管段 ${result.edgeId}，` +
        "清单按当时的结果展示，不随现状重算。"
    );
  }
  const gone = [...result.boundaryValves, ...result.ineffectiveValves]
    .filter(valve => !topology.nodes.has(valve.nodeId))
    .map(valve => valve.nodeId);
  if (gone.length) {
    const head = gone.slice(0, 6).join("、");
    notes.push(
      `这些阀门节点在当前拓扑里已经不存在：${head}` +
        `${gone.length > 6 ? ` 等 ${gone.length} 个` : ""}。关阀清单按预案原文展示。`
    );
  }
  return notes;
}
export function planRowsOfKind(
  rows: readonly RawValvePlanRow[],
  kind: ValvePlanKind
): RawValvePlanRow[] {
  return rows.filter(row => row.kind === kind);
}
export interface ValvePlanUiState {
  readonly enabled: boolean;
  readonly canSave: boolean;
  readonly defaultName: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly rows: readonly RawValvePlanRow[];
  readonly listLoading: boolean;
  readonly listError: string | null;
  readonly source: {
    name: string;
    createdAt: string;
  } | null;
  readonly notes: readonly string[];
}
