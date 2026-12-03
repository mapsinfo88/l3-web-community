export type MonthReportDomain = "repair" | "stopWater";
export interface BucketItem {
  key: string;
  label: string;
}
export interface BucketGroup {
  title: string;
  hint?: string;
  items: BucketItem[];
}
export const monthReportMeta: Record<
  MonthReportDomain,
  {
    title: string;
    subtitle: string;
    fileStem: string;
  }
> = {
  repair: {
    title: "抢修月报",
    subtitle: "调度管理 · 报告周期内跑水抢修",
    fileStem: "抢修月报"
  },
  stopWater: {
    title: "停水/通水月报",
    subtitle: "调度管理 · 报告周期内停水与通水",
    fileStem: "停水月报"
  }
};
export const repairGroups: BucketGroup[] = [
  {
    title: "按管径统计",
    hint: "Pipe_Diameter 是逗号分隔多值串，按「含该档」计数（find_in_set），两档之和可能大于总数",
    items: [
      { key: "countByDiameter1", label: "大于等于 DN80" },
      { key: "countByDiameter2", label: "小于 DN80" }
    ]
  },
  {
    title: "按管材统计",
    hint: "同上：Pipe_Mateial 多值串按含该材质计数",
    items: [
      { key: "countByMaterial", label: "钢管" },
      { key: "countByMaterial2", label: "普通铸铁钢管" },
      { key: "countByMaterial3", label: "球墨铸铁钢管" },
      { key: "countByMaterial4", label: "PE 管" },
      { key: "countByMaterial5", label: "PPR 管" },
      { key: "countByMaterial6", label: "其他" }
    ]
  },
  {
    title: "跑水原因",
    items: [
      { key: "countByReason1", label: "外力破坏" },
      { key: "countByReason2", label: "老化腐蚀" },
      { key: "countByReason3", label: "施工质量" },
      { key: "countByReason4", label: "管材质量" },
      { key: "countByReason5", label: "土壤冻坏" },
      { key: "countByReason6", label: "不均匀沉降" },
      { key: "countByReason7", label: "接口" },
      { key: "countByReason8", label: "温差效应" },
      { key: "countByReason9", label: "其他" }
    ]
  }
];
export const stopWaterGroups: BucketGroup[] = [
  {
    title: "按停水范围（楼数）统计",
    items: [
      { key: "countByArea1", label: "小于 1 栋" },
      { key: "countByArea2", label: "1–5 栋楼" },
      { key: "countByArea3", label: "6–10 栋楼" },
      { key: "countByArea4", label: "11 栋楼以上" },
      { key: "countByArea5", label: "自然村单条胡同" },
      { key: "countByArea6", label: "自然村多条胡同" },
      { key: "countByArea7", label: "整村停水" },
      { key: "countByArea8", label: "单位停水" }
    ]
  },
  {
    title: "按停水时长",
    hint: "四档互不重叠，按真实区间划分",
    items: [
      { key: "countByLastHour1", label: "0 ≤ 时长 < 4 小时" },
      { key: "countByLastHour2", label: "4 ≤ 时长 < 8 小时" },
      { key: "countByLastHour3", label: "8 ≤ 时长 < 24 小时" },
      { key: "countByLastHour4", label: "时长 ≥ 24 小时" }
    ]
  },
  {
    title: "按停水原因统计",
    items: [
      { key: "countByReason1", label: "配合抢修" },
      { key: "countByReason2", label: "配合业务" },
      { key: "countByReason3", label: "配合工程" },
      { key: "countByReason4", label: "用户要求" },
      { key: "countByReason5", label: "外供水停水" },
      { key: "countByReason6", label: "其他" }
    ]
  }
];
export const summaryItems: Record<MonthReportDomain, BucketItem[]> = {
  repair: [{ key: "totalCount1", label: "报告周期内发生跑水抢修" }],
  stopWater: [
    { key: "totalCount1", label: "报告周期内发生停水" },
    { key: "totalCount2", label: "白天停水" },
    { key: "totalCount3", label: "晚上停水" },
    { key: "totalCount4", label: "停水超过 4 小时" }
  ]
};
export const groupsFor = (domain: MonthReportDomain): BucketGroup[] =>
  domain === "repair" ? repairGroups : stopWaterGroups;
export const countKeysFor = (domain: MonthReportDomain): string[] => [
  ...summaryItems[domain].map(item => item.key),
  ...groupsFor(domain).flatMap(group => group.items.map(item => item.key))
];
