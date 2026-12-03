import { describe, expect, it } from "vitest";
import type { RawFeature, RawPointProperties } from "@/api/gis";
import {
  DEFAULT_DEVICE_FILTERS,
  DEVICE_STATUS_NOTE,
  LEGACY_DEVICE_TYPES,
  computeDeviceStats,
  deviceRows,
  deviceTypes,
  emptyDeviceState,
  rowsInScope,
  type DeviceFilters
} from "../deviceStats";
let nextId = 1;
const point = (
  scode: string,
  feature: string,
  pno: string,
  lng = 116.18,
  lat = 39.93,
  onoff = ""
): RawFeature<RawPointProperties> => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: {
    OBJECTID: nextId++,
    SCODE: scode,
    FEATURE: feature,
    PNO: pno,
    MATERIAL: null,
    SPEC: null,
    DEEP: null,
    ROAD: null,
    ONOFF: onoff,
    STAURS: null,
    EXP_NO: `E${nextId}`
  }
});
const ROWS = deviceRows([
  point("阀门", "阀门井", "FM-1", 116.18, 39.93, "开启"),
  point("阀门", "阀门井", "FM-2", 116.181, 39.931, ""),
  point("测压点", "三通", "PM-1", 116.19, 39.94),
  point("节点", "弯头", "", 116.2, 39.95)
]);
const filters = (over: Partial<DeviceFilters> = {}): DeviceFilters => ({
  ...DEFAULT_DEVICE_FILTERS,
  types: [],
  ...over
});
const RING = [
  [
    [116.175, 39.925],
    [116.185, 39.925],
    [116.185, 39.935],
    [116.175, 39.935],
    [116.175, 39.925]
  ]
];
describe("管点 → 统计行", () => {
  it("SCODE 进 type、FEATURE 进 category、PNO 进 code", () => {
    const row = ROWS[0];
    expect(row.type).toBe("阀门");
    expect(row.category).toBe("阀门井");
    expect(row.code).toBe("FM-1");
  });
  it("坐标不是有限数直接跳过（与装载时的剔除口径一致）", () => {
    const broken = point("阀门", "阀门井", "X");
    broken.geometry = { type: "Point", coordinates: [Number.NaN, 39.9] };
    expect(deviceRows([broken])).toHaveLength(0);
  });
  it("编号为空与类型为空各有兜底，不会出现无名分组", () => {
    const rows = deviceRows([point("", "", "")]);
    expect(rows[0].code).toBe("");
    expect(rows[0].type).toBe("（未标注类型）");
    expect(rows[0].category).toBe("");
  });
});
describe("范围口径", () => {
  it("全网返回全部行", () => {
    expect(rowsInScope(ROWS, filters(), {})).toHaveLength(4);
  });
  it("视野按矩形裁；拿不到视野时返回空，不静默退回全网", () => {
    const view = { minX: 116.175, minY: 39.925, maxX: 116.185, maxY: 39.935 };
    expect(
      rowsInScope(ROWS, filters({ scope: "view" }), { view })
    ).toHaveLength(2);
    expect(
      rowsInScope(ROWS, filters({ scope: "view" }), { view: null })
    ).toEqual([]);
  });
  it("绘制范围按环裁；没画范围时返回空", () => {
    const scoped = rowsInScope(
      ROWS,
      filters({ scope: "draw", rings: RING }),
      {}
    );
    expect(scoped.map(row => row.code)).toEqual(["FM-1", "FM-2"]);
    expect(rowsInScope(ROWS, filters({ scope: "draw" }), {})).toEqual([]);
    expect(
      rowsInScope(ROWS, filters({ scope: "draw", rings: [] }), {})
    ).toEqual([]);
  });
});
describe("类型多选", () => {
  it("选 3 个就统计这 3 个，选 2 个就统计 2 个", () => {
    const three = computeDeviceStats(
      ROWS,
      filters({ types: ["阀门", "测压点", "节点"] }),
      {}
    );
    expect(three.total).toBe(4);
    const two = computeDeviceStats(
      ROWS,
      filters({ types: ["阀门", "测压点"] }),
      {}
    );
    expect(two.total).toBe(3);
    expect(two.rows.map(row => row.type)).not.toContain("节点");
  });
  it("空数组 = 全部类型（不是「一个都不选」）", () => {
    expect(computeDeviceStats(ROWS, filters(), {}).total).toBe(4);
  });
  it("命中数、条形、清单是同一批行", () => {
    const stats = computeDeviceStats(ROWS, filters({ types: ["阀门"] }), {});
    expect(stats.total).toBe(2);
    expect(stats.byType).toHaveLength(1);
    expect(stats.byType[0].count).toBe(stats.total);
    expect(stats.rows.every(row => row.type === "阀门")).toBe(true);
  });
  it("多选与绘制范围叠加：先裁范围再筛类型", () => {
    const stats = computeDeviceStats(
      ROWS,
      filters({ scope: "draw", rings: RING, types: ["阀门"] }),
      {}
    );
    expect(stats.total).toBe(2);
    const onlyPoint = computeDeviceStats(
      ROWS,
      filters({ scope: "draw", rings: RING, types: ["测压点"] }),
      {}
    );
    expect(onlyPoint.total).toBe(0);
  });
});
describe("分组与口径说明", () => {
  it("按类型与节点类型分组，份额保留 3 位", () => {
    const stats = computeDeviceStats(ROWS, filters(), {});
    expect(stats.byType[0]).toEqual({ key: "阀门", count: 2, share: 0.5 });
    expect(stats.byCategory.map(item => item.key)).toContain("阀门井");
  });
  it("口径说明随范围变化", () => {
    expect(computeDeviceStats(ROWS, filters(), {}).scopeNote).toContain(
      "全网口径"
    );
    expect(
      computeDeviceStats(ROWS, filters({ scope: "draw" }), {}).scopeNote
    ).toContain("绘制范围口径");
    expect(
      computeDeviceStats(ROWS, filters({ scope: "view" }), { view: null })
        .scopeNote
    ).toContain("视野口径");
  });
});
describe("类型候选值", () => {
  it("十类固定占位、顺序固定；数据里的非十类 SCODE 追加在后面", () => {
    const types = deviceTypes(ROWS);
    expect(types.slice(0, 10)).toEqual([...LEGACY_DEVICE_TYPES]);
    expect(types).toHaveLength(10);
    expect(deviceTypes([])).toEqual([...LEGACY_DEVICE_TYPES]);
    const withExtra = deviceTypes([
      ...ROWS,
      ...deviceRows([
        point("消防栓", "", "XH-1"),
        point("消防栓", "", "XH-2"),
        point("特殊构筑物", "", "TS-1")
      ])
    ]);
    expect(withExtra.slice(0, 10)).toEqual([...LEGACY_DEVICE_TYPES]);
    expect(withExtra.slice(10)).toEqual(["特殊构筑物"]);
  });
  it("十类逐字对齐老 JSP 的复选框（maps2.jsp:923-932 的 value）", () => {
    expect(LEGACY_DEVICE_TYPES).toEqual([
      "测压点",
      "阀门",
      "节点",
      "排泥阀",
      "排气阀",
      "其它管点",
      "水表",
      "水库",
      "消防栓",
      "用户"
    ]);
  });
});
describe("老十类补 0 行", () => {
  it("全网：库里没出现的类别照样出行，计数 0、份额 0", () => {
    const stats = computeDeviceStats(ROWS, filters(), {});
    expect(stats.byType).toHaveLength(10);
    expect(stats.byType.map(item => item.key)).toEqual(
      expect.arrayContaining([...LEGACY_DEVICE_TYPES])
    );
    const missing = stats.byType.filter(item => item.count === 0);
    expect(missing.map(item => item.key).sort()).toEqual(
      ["排泥阀", "排气阀", "其它管点", "水表", "水库", "消防栓", "用户"].sort()
    );
    expect(missing.every(item => item.share === 0)).toBe(true);
    expect(stats.byType.reduce((sum, item) => sum + item.count, 0)).toBe(
      stats.total
    );
  });
  it("范围收窄后仍占位：框选里只有阀门，其余九类是 0 而不是消失", () => {
    const stats = computeDeviceStats(
      ROWS,
      filters({ scope: "draw", rings: RING }),
      {}
    );
    expect(stats.total).toBe(2);
    expect(
      stats.byType.filter(item => item.count > 0).map(item => item.key)
    ).toEqual(["阀门"]);
    expect(stats.byType).toHaveLength(10);
  });
  it("勾了哪几类就只看哪几类：勾选的子集里缺的也补 0，不牵连未勾选的类别", () => {
    const stats = computeDeviceStats(
      ROWS,
      filters({ types: ["阀门", "水库"] }),
      {}
    );
    expect(stats.byType.map(item => item.key)).toEqual(["阀门", "水库"]);
    expect(stats.byType[1]).toEqual({ key: "水库", count: 0, share: 0 });
    expect(stats.total).toBe(2);
  });
  it("空 SCODE 的兜底类不会被十类枚举吃掉", () => {
    const rows = [...ROWS, ...deviceRows([point("", "", "Z-1")])];
    const stats = computeDeviceStats(rows, filters(), {});
    expect(stats.byType.map(item => item.key)).toContain("（未标注类型）");
    expect(stats.byType.reduce((sum, item) => sum + item.count, 0)).toBe(
      stats.total
    );
  });
});
describe("口径提醒与初始态", () => {
  it("阀门开关为空是「未知」而不是「关闭」这件事必须写在界面文案里", () => {
    expect(DEVICE_STATUS_NOTE).toContain("空表示「未知」");
    expect(DEVICE_STATUS_NOTE).toContain("不是「关闭」");
  });
  it("初始态：全网、不筛类型、没查过", () => {
    const state = emptyDeviceState();
    expect(state.filters).toEqual(DEFAULT_DEVICE_FILTERS);
    expect(state.filters.types).toEqual([]);
    expect(state.searched).toBe(false);
    expect(state.result).toBeNull();
  });
});
