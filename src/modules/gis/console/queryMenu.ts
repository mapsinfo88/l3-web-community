export type QueryMode =
  | "road"
  | "attribute"
  | "length"
  | "comprehensive"
  | "deviceCount"
  | "regionLength"
  | "regionComprehensive"
  | "regionDeviceCount"
  | "objectid"
  | "pno"
  | "device"
  | "valves"
  | "loadState"
  | "extentStats";
export const QUERY_GROUPS = ["查询统计", "图上定位", "运行状态"] as const;
export type QueryGroup = (typeof QUERY_GROUPS)[number];
export type QueryIconKey =
  | "road"
  | "filter"
  | "ruler"
  | "bars"
  | "gauge"
  | "region-ruler"
  | "region-bars"
  | "region-dots";
export interface QueryMenuItem {
  id: QueryMode;
  code?: string;
  icon: QueryIconKey;
  title: string;
  group: QueryGroup;
  status: "ready" | "planned";
  input?: string;
  output?: string;
  impl?: string;
  blocker?: string;
  notice?: string;
}
export const QUERY_MENU: readonly QueryMenuItem[] = [
  {
    id: "road",
    code: "4.1.3.1",
    icon: "road",
    title: "按道路名查询",
    group: "查询统计",
    status: "ready",
    input: "道路名 + 中心线走廊缓冲（km，默认 0.025 ≈ 25 m，可调 0~5）",
    output: "空间范围 + 该范围内管段/节点 + 地图按范围定位高亮",
    impl: "gis.queryByRoad（bufferKm 可调）；范围来源 road-layer（中心线走廊）/ address（属性并集）",
    notice:
      "按道路查询时先解析空间范围再检索：有道路信息的按走廊范围查，没有的退回地址匹配，" +
      "结果里会标明使用的定位范围。缓冲范围只对走廊口径生效，地址匹配不做空间扩展。"
  },
  {
    id: "attribute",
    code: "4.1.3.2",
    icon: "filter",
    title: "按要素属性查询",
    group: "查询统计",
    status: "ready",
    input:
      "要素类型（管段/管点，条件随对象变化）+ 材质 / 管径区间（管段）或 管点类型 / 节点类型 / 状态（管点）+ 地图框选",
    output: "命中要素清单 + 四张汇总卡 + 地图红色高亮，点行脉冲定位",
    impl: "gis.queryByAttribute（POST /gis/query/byAttribute）；下拉候选来自 gis.statsFacets（库内真实取值）",
    notice:
      "条件至少给一个——零条件等价于一次拉回 2 万管段 + 1.97 万管点，后端直接拒绝。" +
      "单层上限 2000 条（最高 3000），到顶会在结果里标「可能不完整」并以「查库行数」为判据，" +
      "不是渲染后条数。管点「状态」按阀门 ONOFF 判读：为空表示「不知道」，不是「关闭」。"
  },
  {
    id: "length",
    code: "4.1.3.3",
    icon: "ruler",
    title: "管线长度统计",
    group: "查询统计",
    status: "ready",
    input:
      "范围（全网 / 当前视野 / 地图框选）+ 主维度（材质 / 管径 / 地址 / 状态）",
    output: "各维度总长度与占比排行 + 总量卡 + 「框到地图」把统计范围画到图上",
    impl: "gis.statsPipes（POST /gis/stats/pipes）；长度取 LLENGTH 标量列，不重算几何",
    notice:
      "「按道路」维度在界面上叫「地址」：大部分管段没有道路字段，按地址统计后其余归入" +
      "「（未标注地址）」。地址维度只显示长度前 15 条，其余按「另有 N 个地址未展示」提示。"
  },
  {
    id: "comprehensive",
    code: "4.1.3.4",
    icon: "bars",
    title: "管线综合统计",
    group: "查询统计",
    status: "ready",
    input: "范围（全网 / 当前视野 / 地图框选）",
    output:
      "长度 + 管段数 + 管点数 + 阀门数一次给全，并同时摊开材质/管径/状态/地址/管点类型/节点类型六个维度",
    impl: "同 gis.statsPipes，前端把六个维度全部展开（不额外请求）",
    notice: "状态列当前只有一档，不能作为「全部在线」的依据。"
  },
  {
    id: "deviceCount",
    code: "4.1.3.5",
    icon: "gauge",
    title: "设备数量统计",
    group: "查询统计",
    status: "ready",
    input:
      "范围（全网 / 当前视野）+ 设备类型（可多选：阀门 / 测压点 / 节点 …）",
    output: "按设备类型 / 节点类型的计数与占比 + 管点清单（点行定位）",
    impl: "前端统计（deviceStats.ts）：管点已在主图装载（19681 个），不值得为它加一条后端端点",
    notice:
      "统计范围是地图上已加载的管点，不含监测设备。阀门开关大量为空，空表示「未知」，不是「关闭」。"
  },
  {
    id: "regionLength",
    code: "4.1.3.6",
    icon: "region-ruler",
    title: "区域内管线长度统计",
    group: "查询统计",
    status: "ready",
    input: "范围（全网 / 当前视野 / 地图框选）+ 主维度",
    output: "区域内管段总长度、按材质/管径/地址/状态细分 + 「框到地图」",
    impl: "同 gis.statsPipes，scope=polygon：SQL 按 LL_* 包围盒粗筛，Java 射线法按代表点定归属",
    notice:
      "区域归属按**代表点**判定（管段取包围盒中心），跨边界不按长度切分——" +
      "sde 库没有 geometry 列，几何是 GEOM_LL 里的 WGS84 GeoJSON 文本，ST_Contains 用不上。" +
      "这句话就是结果里的 scopeNote，原样展示、不要在界面上另编一句。"
  },
  {
    id: "regionComprehensive",
    code: "4.1.3.7",
    icon: "region-bars",
    title: "区域内管线综合统计",
    group: "查询统计",
    status: "ready",
    input: "范围（全网 / 当前视野 / 地图框选）",
    output: "区域长度 + 管段/管点/阀门数 + 六个维度分布",
    impl: "同 gis.statsPipes，scope=polygon",
    notice:
      "与 4.1.3.6 同一口径：跨区界的管段只计入它中心点所在的那个区，" +
      "所以各区长度相加大致等于全网，但不会精确相等。"
  },
  {
    id: "regionDeviceCount",
    code: "4.1.3.8",
    icon: "region-dots",
    title: "区域内设备数量统计",
    group: "查询统计",
    status: "ready",
    input: "地图上现画的范围（矩形 / 多边形 / 圆）+ 设备类型（可多选）",
    output: "范围内按设备类型的计数与占比 + 管点清单（点行定位）",
    impl: "前端统计 + 图上绘制（scopeDraw.ts）：矩形 / 多边形 / 圆统一成环，射线法判点在面内",
    notice:
      "范围直接在图上画：矩形拖一下、多边形逐点点击后双击闭合、圆从圆心拖出半径。" +
      "圆是 64 边形近似；管点按坐标判定是否落在范围内，不做边界切割。"
  }
];
export const DEFAULT_QUERY_MODE: QueryMode = "road";
export function findQueryMenuItem(id: QueryMode): QueryMenuItem | undefined {
  return QUERY_MENU.find(item => item.id === id);
}
export function groupedQueryMenu(): Array<{
  group: QueryGroup;
  items: QueryMenuItem[];
}> {
  return QUERY_GROUPS.map(group => ({
    group,
    items: QUERY_MENU.filter(item => item.group === group)
  })).filter(entry => entry.items.length > 0);
}
export const STAT_CODE_PREFIX = "4.1.3.";
export function statItems(): QueryMenuItem[] {
  return QUERY_MENU.filter(item => item.code?.startsWith(STAT_CODE_PREFIX));
}
export const DRAWER_QUERY_MODES: readonly QueryMode[] = [
  "road",
  "attribute",
  "length",
  "comprehensive",
  "deviceCount",
  "regionLength",
  "regionComprehensive",
  "regionDeviceCount"
];
export function isDrawerMode(id: QueryMode): boolean {
  return DRAWER_QUERY_MODES.includes(id);
}
