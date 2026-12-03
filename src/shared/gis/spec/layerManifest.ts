export type LayerGroup = "底图" | "管网" | "监测";
export interface GisLayerSpec {
  id: string;
  title: string;
  group: LayerGroup;
  kind: "static" | "api";
  api?: "pipeLines" | "pipePoints" | "devicePoints";
  url?: string;
  source: string;
  basemapGroup?: "L1" | "L2";
  defaultOn: boolean;
  coverage?: string;
  propertyOrder?: string[];
  pending?: {
    reason: string;
  };
}
export const GIS_LAYERS: GisLayerSpec[] = [
  {
    id: "district",
    title: "行政区界",
    group: "底图",
    kind: "static",
    url: "gis/boundary/xianjie.json",
    source: "district",
    defaultOn: true,
    coverage: "石景山及邻区（海淀/门头沟/丰台），WGS84",
    propertyOrder: ["NAME"]
  },
  {
    id: "pipes",
    title: "管线",
    group: "管网",
    kind: "api",
    api: "pipeLines",
    source: "pipes",
    defaultOn: true,
    coverage: "约 20003 条，覆盖 116.153–116.234 / 39.872–39.946",
    propertyOrder: [
      "OBJECTID",
      "MATERIAL",
      "D_S",
      "LLENGTH",
      "ROAD",
      "STATUS",
      "S_POINT",
      "E_POINT",
      "S_DEEP",
      "E_DEEP",
      "S_H",
      "E_H"
    ]
  },
  {
    id: "points",
    title: "管点",
    group: "管网",
    kind: "api",
    api: "pipePoints",
    source: "points",
    defaultOn: true,
    coverage: "约 19681 个；阀门/消防栓等按 SCODE 着色",
    propertyOrder: [
      "OBJECTID",
      "SCODE",
      "FEATURE",
      "PNO",
      "MATERIAL",
      "SPEC",
      "DEEP",
      "ROAD",
      "ONOFF",
      "STAURS",
      "EXP_NO"
    ]
  },
  {
    id: "devices",
    title: "监测设备",
    group: "监测",
    kind: "api",
    api: "devicePoints",
    source: "devices",
    defaultOn: true,
    coverage:
      "水源井 + 监测点（接口 SQL 固定这两类）；条目类别行与无坐标行不进图，剔除数见下方装载状态",
    propertyOrder: [
      "code",
      "deviceName",
      "deviceType",
      "parentcode",
      "levels",
      "isleaf"
    ]
  },
  {
    id: "basemap-district-scale",
    title: "全区 1:500 底图",
    group: "底图",
    kind: "static",
    source: "basemap",
    defaultOn: true,
    basemapGroup: "L1",
    coverage:
      "全区：道路 8737 条、铁路、水系、绿地、单位点 4285 个、路名注记 3163 条；建筑面 27180 个（14 级起）、单位点 15 级起、注记 15–16 级起。真 1:500 线划仅试点片 3.4km²"
  },
  {
    id: "basemap-pilot-tile",
    title: "精细 1:500（试点片）",
    group: "底图",
    kind: "static",
    source: "basemap",
    defaultOn: false,
    basemapGroup: "L2",
    coverage:
      "只覆盖约 2.5km × 1.3km 的一块样片（区外无数据）：缩放到 16 级以上且视口进入该矩形才请求"
  }
];
