export interface AnalysisMenuItem {
  code: string;
  title: string;
  status: "ready" | "planned";
  design: string;
  dataNeed: string;
  impl?: string;
  blocker?: string;
  prereq?: readonly AnalysisPrereq[];
}
export type PrereqOwner = "backend" | "decision" | "frontend";
export interface AnalysisPrereq {
  owner: PrereqOwner;
  text: string;
}
export const PREREQ_OWNER_LABEL: Record<PrereqOwner, string> = {
  backend: "后端",
  decision: "决策",
  frontend: "前端"
};
export const ANALYSIS_MENU: readonly AnalysisMenuItem[] = [
  {
    code: "4.1.6.1",
    title: "关阀预案",
    status: "ready",
    design:
      "爆管管段 + 水源侧端点 → 上游 BFS 求一次关阀/围界阀/已穿透阀门及阀态。",
    dataNeed: "jsline 的 S_POINT/E_POINT、jspoint 的 EXP_NO/ONOFF",
    impl: "分析工作台「关阀建议」；analysisSession.ts 的 BFS + 失效阀重算。"
  },
  {
    code: "4.1.6.2",
    title: "火灾分析",
    status: "ready",
    design:
      "口径：选火灾点（点图或手输 X/Y）+ 查询半径 → 点缓冲 → 查 SCODE='消防栓' → 出「ID / 设施类别 / 点号」三列清单，标签「分析结果：共 N 条记录」。另含第二页签「受影响管段」：半径内最近管段作爆管段、可换一根重算，影响域复用关阀围界 BFS。",
    dataNeed: "消防栓点位 + 管段几何/端点，均随主图一起装载",
    impl: "分析工作台「火灾分析」+ workspace/FirePanel.vue 两页签。读数由注入的分析引擎给出：社区版是固定样例回放，不代表真实管网；商业版由服务端分析服务按实际数据计算。查询半径默认 100 m，可手输覆盖；手输 X/Y 为 WGS84 经纬度。水源侧自动取离火灾点较远的一端，只决定两侧称呼，受影响管段与围界阀不随它变"
  },
  {
    code: "4.1.6.3",
    title: "连通性分析",
    status: "ready",
    design:
      "无向 BFS 求连通块（基于 S_POINT/E_POINT + EXP_NO）；第二次点管点给两点最短路径。",
    dataNeed: "jsline 端点字段 + jspoint.EXP_NO 拓扑外键",
    impl: "分析工作台「连通」；shared/gis/analysis/topology.ts 的 analyzeConnectivity + analyzeShortestPath（在同一张无向图上做 Dijkstra，权 = LLENGTH；已关闭阀门到得了穿不过）。"
  },
  {
    code: "4.1.6.4",
    title: "管线、水表预警分析",
    status: "planned",
    design:
      "一期管龄日期窗：SUR_DATE + 方向 + 年数（预警 [今天, 今天+N]、超期 [今天−N, 今天]，N 默认 5）+ SCODE 类别下拉 + 分页 500。二期才是叠加 alarm 的空间预警。",
    dataNeed:
      "SUR_DATE（测绘/入库日期）+ SCODE；字段已在 jsline/jspoint 数据中，尚未投影到主图属性",
    blocker:
      "该分析需要管道敷设日期，当前主图属性里没有这一项；预警窗口的时间口径也尚未确认",
    prereq: [
      {
        owner: "backend",
        text: "LINE_SQL / POINT_SQL 补 SUR_DATE 投影（现在只有阀门图层的 VALVE_COLS 带这一列），契约 pipeLines/pipePoints properties 同步 + 版本 bump"
      },
      {
        owner: "decision",
        text: "预警窗口语义二选一：按日历天数的前瞻窗口，或「入库早于 N 年」的超期语义。实现做成通用日期窗，两种都能落，但选哪种要定"
      },
      {
        owner: "frontend",
        text: "一期是纯前端日期窗 + 分页 500 + 高亮导出，不需要新表、不需要新服务"
      },
      {
        owner: "backend",
        text: "二期 SCADA 空间预警才依赖报警的空间关联（现有 selectAlarmInfoByMaxTime 无空间字段），不在一期范围"
      }
    ]
  },
  {
    code: "4.1.6.5",
    title: "水平净距分析",
    status: "ready",
    design: "点选两管，先按 10 m 窗口判水平净距；与垂直净距共用一次量测会话。",
    dataNeed: "两段管线的 GEOM_LL 几何",
    impl: "两管精确对：底部工具条「垂直净距」量测；邻域普查：分析工作台「净距批量」（整管包络口径）"
  },
  {
    code: "4.1.6.6",
    title: "垂直净距分析",
    status: "ready",
    design: "点选两管 → 最小垂直净距 / 埋深差及是否违规（限值见配置）。",
    dataNeed: "GEOM_LL 几何 + S_DEEP/E_DEEP/S_H/E_H 埋深高程",
    impl: "两管精确对：底部工具条「垂直净距」量测；邻域普查：分析工作台「垂距批量」（整管包络 + 重叠照报负值）"
  },
  {
    code: "4.1.6.7",
    title: "区域综合分析",
    status: "ready",
    design:
      "合规普查口径：圈一片区域 → 区内管线两两算水平/垂直净距 + 逐管算覆土 → 两页签只列违规行（净距违规 / 覆土不达标）分页 100 + 各自导出 8 列。组合违规 hor<1 || (ver<0.15 && hor<10)。选区支持拉框与手绘多边形。",
    dataNeed: "sde.jsline 的 GEOM_LL + S_DEEP/E_DEEP + D_S，已随主图装载",
    impl: "分析工作台「区域综合」+ workspace/RegionPanel.vue 两页签。读数由注入的分析引擎给出：社区版是固定样例回放，不代表真实管网；商业版由服务端分析服务按实际数据计算。缺埋深/缺管径一律剔除并计数，不填假值"
  },
  {
    code: "4.1.6.8",
    title: "横断面分析",
    status: "ready",
    design: "过管段中点 ±15 m 切横断面，基于埋深/高程四列插值；缺采不画假线。",
    dataNeed: "管段埋深/高程四列 + 相邻管段几何",
    impl: "分析工作台「横纵断面」；panels/SectionPanel.vue"
  },
  {
    code: "4.1.6.9",
    title: "纵断面分析",
    status: "ready",
    design: "沿管轴串链画纵断面，埋深 0 一律当「未采集」断开并标注。",
    dataNeed: "管段埋深/高程四列 + 拓扑串链",
    impl: "分析工作台「横纵断面」；panels/SectionPanel.vue"
  },
  {
    code: "4.1.6.10",
    title: "范围拆迁分析",
    status: "ready",
    design:
      "范围内清点口径：手绘多边形（Draw.POLYGON）+ 勾选基础地理图层 → 页签（分析结果 / 管点数据 / 管线数据）分页 100。分析结果 = 管点总数与按 SCODE 分项计数 + 管线总记录数与总长度（米）。基础地理页签待后端端点，界面上明示；工程量估算类统计不在本项范围。",
    dataNeed:
      "管点、管线页签用 jspoint / jsline，已在主图，零新端点零 DDL。基础地理页签需要 sde.gis_resl500 / gis_resr500 / gis_resp500 / gis_resr500_3d 四张底图表及图层清单端点",
    impl: "分析工作台「范围拆迁」+ workspace/DemolitionPanel.vue 三页签，分页 100、管点与管线各自导出 CSV。读数由注入的分析引擎给出：社区版是固定样例回放，不代表真实管网；商业版由服务端分析服务按实际数据计算。「平方米」只落在拆迁范围自己的面积（等距圆柱鞋带）。基础地理页签仍欠后端：需要按图层出 GeoJSON 与图层清单接口"
  }
];
export const PLANNED_ANALYSIS_ITEMS: readonly AnalysisMenuItem[] =
  ANALYSIS_MENU.filter(item => item.status === "planned");
