export type CursorMode = "pan" | "select";
export type WorkspaceMode = CursorMode | "measure" | "analysis";
export type MeasureKind = "distance" | "area" | "clearance" | "depth";
export type AnalysisKind =
  | "connectivity"
  | "burst"
  | "valve"
  | "cover"
  | "buffer"
  | "verticalBatch"
  | "clearanceBatch"
  | "region"
  | "fire"
  | "demolition";
export interface WorkspaceState {
  mode: WorkspaceMode;
  cursor: CursorMode;
  measure: MeasureKind | null;
  analysis: AnalysisKind | null;
}
export const INITIAL_STATE: WorkspaceState = {
  mode: "pan",
  cursor: "pan",
  measure: null,
  analysis: null
};
export interface MeasureItem {
  kind: MeasureKind;
  label: string;
  subjects: number | "multi";
  hint: string;
  delivered: boolean;
  reason?: string;
}
export const MEASURE_ITEMS: readonly MeasureItem[] = [
  {
    kind: "distance",
    label: "距离",
    subjects: "multi",
    hint: "在图上逐点点击连成折线，双击结束；长度按 WGS84 大球面累加。",
    delivered: true
  },
  {
    kind: "area",
    label: "面积",
    subjects: "multi",
    hint: "逐点围一个多边形，双击闭合；鞋带公式在局部平面上算，是近似值。",
    delivered: true
  },
  {
    kind: "clearance",
    label: "垂直净距",
    subjects: 2,
    hint: "依次点两根管。水平净距进 10 m 窗口内才判垂直净距（老 config 口径）。",
    delivered: true
  },
  {
    kind: "depth",
    label: "埋深",
    subjects: 1,
    hint: "点一根管或一个管点，读两端管顶埋深与中心埋深。",
    delivered: true
  }
];
export interface AnalysisItem {
  kind: AnalysisKind;
  label: string;
  hint: string;
  delivered: boolean;
}
export const ANALYSIS_ITEMS: readonly AnalysisItem[] = [
  {
    kind: "connectivity",
    label: "连通",
    hint: "点任意管段或管点，给出与它相连的整个范围（无向 BFS）；再点一个管点给两点最短路径。",
    delivered: true
  },
  {
    kind: "burst",
    label: "爆管影响",
    hint: "先点爆管管段，再点靠近水源的那一端；算法估算，操作前须现场核实。",
    delivered: true
  },
  {
    kind: "valve",
    label: "关阀建议",
    hint: "输入与爆管影响相同；输出围界阀清单（含当前阀态），不承诺最小割。",
    delivered: true
  },
  {
    kind: "cover",
    label: "覆土深度",
    hint: "拉框或按当前视野批量核算：min(两端埋深) − 管径/2000，<0.7 m 判不达标；埋深缺采剔除并计数。",
    delivered: true
  },
  {
    kind: "buffer",
    label: "缓冲区",
    hint: "点管段/管点或选道路，按半径（默认 500 m）列出缓冲内管段与管点；成员默认相交，可切换全包含。",
    delivered: true
  },
  {
    kind: "verticalBatch",
    label: "垂距批量",
    hint: "点一根基准管段，按半径（默认 5 m）普查周边管：整管包络求垂直净距，<0.15 m 判不达标；重叠照报负值。",
    delivered: true
  },
  {
    kind: "clearanceBatch",
    label: "净距批量",
    hint: "点一根基准管段，按半径（默认 5 m）普查周边管：水平净距 = 中心距 − 两管半径，<1 m 判不达标；交叠夹 0 并另标。",
    delivered: true
  },
  {
    kind: "region",
    label: "区域综合",
    hint: "拉框或手绘多边形圈一片区域：区内管段两两查净距、逐管查覆土，两页签只列违规行（水平<1 m、垂直<0.15 m 且水平<10 m、覆土<0.7 m）。",
    delivered: true
  },
  {
    kind: "fire",
    label: "火灾分析",
    hint: "点图上任意位置作火灾点（或手输经纬度），按半径（默认 100 m）查消防栓；再按半径内最近管段给出向上游关阀的影响域，可换一根重算。",
    delivered: true
  },
  {
    kind: "demolition",
    label: "范围拆迁",
    hint: "手绘多边形圈一块拆迁范围：管点按落在环内、管线按与环相交筛入，三页签（分析结果 / 管点数据 / 管线数据）；管线长度取裁到环内的部分，不是整根长。",
    delivered: true
  }
];
export function setCursor(
  state: WorkspaceState,
  cursor: CursorMode
): WorkspaceState {
  if (state.mode === cursor) return state;
  return { mode: cursor, cursor, measure: null, analysis: null };
}
export function enterMeasure(
  state: WorkspaceState,
  kind: MeasureKind
): WorkspaceState {
  const item = MEASURE_ITEMS.find(entry => entry.kind === kind);
  if (!item?.delivered) return state;
  return {
    mode: "measure",
    cursor: state.cursor,
    measure: kind,
    analysis: null
  };
}
export function enterAnalysis(
  state: WorkspaceState,
  kind: AnalysisKind
): WorkspaceState {
  const item = ANALYSIS_ITEMS.find(entry => entry.kind === kind);
  if (!item?.delivered) return state;
  return {
    mode: "analysis",
    cursor: state.cursor,
    measure: null,
    analysis: item.kind
  };
}
export function exitMode(state: WorkspaceState): WorkspaceState {
  if (state.mode === "pan" || state.mode === "select") return state;
  return {
    mode: state.cursor,
    cursor: state.cursor,
    measure: null,
    analysis: null
  };
}
export function selectionLive(state: WorkspaceState): boolean {
  return state.mode === "select";
}
export function currentMeasureItem(state: WorkspaceState): MeasureItem | null {
  return state.measure
    ? (MEASURE_ITEMS.find(entry => entry.kind === state.measure) ?? null)
    : null;
}
export function currentAnalysisItem(
  state: WorkspaceState
): AnalysisItem | null {
  return state.analysis
    ? (ANALYSIS_ITEMS.find(entry => entry.kind === state.analysis) ?? null)
    : null;
}
export function modeLabel(state: WorkspaceState): string {
  const measure = currentMeasureItem(state);
  if (state.mode === "measure" && measure) return `量测 · ${measure.label}`;
  if (state.mode === "analysis") {
    const item = ANALYSIS_ITEMS.find(entry => entry.kind === state.analysis);
    return `分析 · ${item?.label ?? "未选"}`;
  }
  if (state.mode === "pan") return "平移";
  return "选择";
}
