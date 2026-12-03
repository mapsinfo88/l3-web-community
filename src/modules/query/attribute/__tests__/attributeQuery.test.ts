import { describe, expect, it } from "vitest";
import type { RawAttributeQueryResult } from "@/api/gis";
import {
  appliedLabels,
  attributeBounds,
  attributeCsvName,
  attributeFeatures,
  attributeRows,
  defaultKindFor,
  diameterRangeError,
  EMPTY_FILTERS,
  LIMIT_DEFAULT,
  LIMIT_MAX,
  LIMIT_PRESETS,
  MAX_DIAMETER,
  hasAnyCondition,
  kindOptions,
  normalizeAttributeFilters,
  normalizeLimit,
  rowsToCsv,
  switchTarget,
  truncated,
  truncationNotes,
  type AttributeFilters
} from "../attributeQuery";
import { kindCounts } from "../../shared/rows";
const line = (objectid: number, over: Record<string, unknown> = {}) => ({
  type: "Feature" as const,
  geometry: {
    type: "LineString",
    coordinates: [
      [116.178, 39.931],
      [116.179, 39.932]
    ]
  },
  properties: {
    OBJECTID: objectid,
    MATERIAL: "PE",
    D_S: "200",
    ROAD: "",
    ADDRESS: "学院路",
    STATUS: "Open",
    S_POINT: "P1",
    E_POINT: "P2",
    LLENGTH: "120.5",
    S_DEEP: 1.2,
    E_DEEP: 1.3,
    S_H: 50.1,
    E_H: 50.2,
    ...over
  }
});
const point = (objectid: number, scode: string) => ({
  type: "Feature" as const,
  geometry: { type: "Point", coordinates: [116.1782, 39.9312] },
  properties: {
    OBJECTID: objectid,
    SCODE: scode,
    FEATURE: "阀门井",
    PNO: `P${objectid}`,
    MATERIAL: "铸铁",
    SPEC: "150",
    DEEP: 1.4,
    ROAD: "",
    ONOFF: "",
    STAURS: "",
    EXP_NO: "",
    ADDRESS: "学院路"
  }
});
const filters = (over: Partial<AttributeFilters> = {}): AttributeFilters => ({
  ...EMPTY_FILTERS,
  ...over
});
const result = (over: Partial<RawAttributeQueryResult> = {}) => {
  const lines = { type: "FeatureCollection" as const, features: [line(1)] };
  const points = {
    type: "FeatureCollection" as const,
    features: [point(2, "阀门"), point(3, "水表")]
  };
  return {
    applied: {
      target: "line" as const,
      material: "PE",
      status: null,
      minDiameter: null,
      maxDiameter: null,
      pointType: null,
      feature: null,
      onoff: null,
      keyword: null,
      bbox: null,
      rings: null
    },
    lines,
    points,
    summary: {
      lineCount: 1,
      pointCount: 2,
      valveCount: 1,
      totalLength: 120.5,
      limit: LIMIT_DEFAULT
    },
    truncated: { lines: false, points: false },
    ...over
  } satisfies RawAttributeQueryResult;
};
describe("属性查询条件校验（发请求前的防线）", () => {
  it("一个条件都不给时必须拒绝：零条件等价于拉全量 5~7 MB", () => {
    const checked = normalizeAttributeFilters(filters());
    expect(checked.ok).toBe(false);
    expect(checked.conditions).toBe(0);
    expect(checked.error).toContain("至少填一个管段条件");
  });
  it("只改查询对象不算条件：target 只是作用域，不是筛选", () => {
    const checked = normalizeAttributeFilters(filters({ target: "point" }));
    expect(checked.ok).toBe(false);
    expect(checked.conditions).toBe(0);
    expect(checked.error).toContain("至少填一个管点条件");
  });
  it("管径下限大于上限时当场拒绝，不让用户等一次往返", () => {
    const checked = normalizeAttributeFilters(
      filters({ minDiameter: 300, maxDiameter: 100 })
    );
    expect(checked.ok).toBe(false);
    expect(checked.error).toBe("管径下限不能大于上限");
  });
  it("管径越界或非有限数一律拒绝（NaN 会让 SQL 比较恒假、结果静默为空）", () => {
    for (const bad of [-1, MAX_DIAMETER + 1, Number.NaN, Infinity]) {
      const checked = normalizeAttributeFilters(filters({ minDiameter: bad }));
      expect(checked.ok, `${bad} 应当被拒绝`).toBe(false);
      expect(checked.error).toContain("管径下限");
    }
  });
  it("正常条件只带用户填了的键，空串不占位", () => {
    const checked = normalizeAttributeFilters(
      filters({
        material: " PE ",
        pointType: "阀门",
        target: "point"
      })
    );
    expect(checked.ok).toBe(true);
    expect(checked.value).toEqual({
      target: "point",
      pointType: "阀门",
      limit: LIMIT_DEFAULT
    });
    expect(checked.conditions).toBe(1);
  });
  it("管点状态（ONOFF）计入条件数并原样发出", () => {
    const checked = normalizeAttributeFilters(
      filters({ target: "point", onoff: " 开启 " })
    );
    expect(checked.ok).toBe(true);
    expect(checked.value.onoff).toBe("开启");
    expect(checked.conditions).toBe(1);
  });
});
describe("条件必须跟着查询对象走（能静默拉回全量的那条路）", () => {
  it("管点 + 只填管径：不发管径，且按零条件拒绝", () => {
    const checked = normalizeAttributeFilters(
      filters({ target: "point", minDiameter: 100, maxDiameter: 200 })
    );
    expect(checked.ok).toBe(false);
    expect(checked.value.minDiameter).toBeUndefined();
    expect(checked.value.maxDiameter).toBeUndefined();
    expect(checked.conditions).toBe(0);
  });
  it("管段 + 只填管点类型：不发管点类型，且按零条件拒绝", () => {
    const checked = normalizeAttributeFilters(
      filters({ target: "line", pointType: "阀门", onoff: "开启" })
    );
    expect(checked.ok).toBe(false);
    expect(checked.value.pointType).toBeUndefined();
    expect(checked.value.onoff).toBeUndefined();
    expect(checked.conditions).toBe(0);
  });
  it("管段 + 管径越界：先报管径错，不因为条件被丢弃就误报零条件", () => {
    const checked = normalizeAttributeFilters(
      filters({ target: "line", minDiameter: -5 })
    );
    expect(checked.ok).toBe(false);
    expect(checked.error).toContain("管径下限");
  });
  it("switchTarget 切到管点后清掉管段条件", () => {
    const next = switchTarget(
      filters({ material: "PE", minDiameter: 100, maxDiameter: 200 }),
      "point"
    );
    expect(next.target).toBe("point");
    expect(next.material).toBe("");
    expect(next.minDiameter).toBeNull();
    expect(next.maxDiameter).toBeNull();
  });
  it("switchTarget 切到管段后清掉管点条件", () => {
    const next = switchTarget(
      filters({
        target: "point",
        pointType: "阀门",
        feature: "阀门井",
        onoff: "开启"
      }),
      "line"
    );
    expect(next.target).toBe("line");
    expect(next.pointType).toBe("");
    expect(next.feature).toBe("");
    expect(next.onoff).toBe("");
  });
  it("switchTarget 幂等：v-model 已经改过 target 时仍然清理（否则会跳过）", () => {
    const already = filters({
      target: "point",
      material: "PE",
      minDiameter: 300
    });
    const next = switchTarget(already, "point");
    expect(next.material).toBe("");
    expect(next.minDiameter).toBeNull();
  });
  it("switchTarget 没有要清的东西时返回原对象（不给响应式制造无谓新引用）", () => {
    const clean = filters({ material: "PE" });
    expect(switchTarget(clean, "line")).toBe(clean);
  });
});
describe("表单行内校验", () => {
  it("管径区间：空值放行、越界与倒置报错", () => {
    expect(diameterRangeError(null, null)).toBe("");
    expect(diameterRangeError(100, null)).toBe("");
    expect(diameterRangeError(100, 200)).toBe("");
    expect(diameterRangeError(300, 100)).toBe("管径下限不能大于上限");
    expect(diameterRangeError(-1, null)).toContain("管径下限");
    expect(diameterRangeError(null, MAX_DIAMETER + 1)).toContain("管径上限");
  });
  it("hasAnyCondition 认当前对象的条件与地图框选", () => {
    expect(hasAnyCondition(filters())).toBe(false);
    expect(hasAnyCondition(filters({ material: "PE" }))).toBe(true);
    expect(hasAnyCondition(filters({ maxDiameter: 200 }))).toBe(true);
    expect(hasAnyCondition(filters({ pointType: "阀门" }))).toBe(false);
    expect(
      hasAnyCondition(filters({ target: "point", pointType: "阀门" }))
    ).toBe(true);
    const rings: number[][][] = [
      [
        [116.177, 39.931],
        [116.179, 39.931],
        [116.179, 39.933],
        [116.177, 39.931]
      ]
    ];
    expect(hasAnyCondition(filters({ target: "point" }), rings)).toBe(true);
  });
  it("单层上限：默认值、超上限收敛、非法值报错", () => {
    expect(normalizeLimit(null).value).toBe(LIMIT_DEFAULT);
    expect(normalizeLimit(undefined).value).toBe(LIMIT_DEFAULT);
    expect(normalizeLimit(LIMIT_MAX + 5000).value).toBe(LIMIT_MAX);
    expect(normalizeLimit(0).ok).toBe(false);
    expect(normalizeLimit(Number.NaN).ok).toBe(false);
    expect(normalizeLimit(1234.9).value).toBe(1234);
  });
  it("上限档位都在合法区间内", () => {
    for (const preset of LIMIT_PRESETS) {
      expect(preset).toBeGreaterThan(0);
      expect(preset).toBeLessThanOrEqual(LIMIT_MAX);
    }
  });
  it("上限随请求发出，并计入 conditions 之外（它不是筛选条件）", () => {
    const checked = normalizeAttributeFilters(
      filters({ material: "PE", limit: 500 })
    );
    expect(checked.ok).toBe(true);
    expect(checked.value.limit).toBe(500);
    expect(checked.conditions).toBe(1);
  });
});
describe("属性查询结果的展示换算", () => {
  it("行模型管段在前、管点在后，阀门单独可数", () => {
    const rows = attributeRows(result());
    expect(rows.map(row => row.kind)).toEqual(["line", "point", "point"]);
    expect(rows.filter(row => row.isValve)).toHaveLength(1);
  });
  it("高亮要素两份 FC 合并，null 不炸", () => {
    expect(attributeFeatures(result())).toHaveLength(3);
    expect(attributeFeatures(null)).toEqual([]);
  });
  it("条件回显带上默认作用域，便于用户确认查的是什么", () => {
    expect(appliedLabels(result().applied)[0]).toBe("管段");
    expect(appliedLabels(result().applied)).toContain("材质 PE");
    expect(appliedLabels(null)).toEqual([]);
  });
  it("条件回显把管点标成管点（不能一律写管段）", () => {
    const pointApplied = {
      ...result().applied,
      target: "point" as const,
      material: null,
      pointType: "阀门",
      feature: "阀门井",
      onoff: "开启"
    };
    const labels = appliedLabels(pointApplied);
    expect(labels[0]).toBe("管点");
    expect(labels).toContain("管点类型 阀门");
    expect(labels).toContain("节点类型 阀门井");
    expect(labels).toContain("状态 开启");
  });
  it("地图框选多边形单独算一个条件，且计入生效条件数", () => {
    const rings: number[][][] = [
      [
        [116.177, 39.931],
        [116.179, 39.931],
        [116.179, 39.933],
        [116.177, 39.933],
        [116.177, 39.931]
      ]
    ];
    const checked = normalizeAttributeFilters(filters(), rings);
    expect(checked.ok).toBe(true);
    expect(checked.value.rings).toEqual(rings);
    expect(checked.conditions).toBe(1);
  });
  it("只画了范围、没填其它条件时不算空，不退化成全量", () => {
    const rings: number[][][] = [
      [
        [116.177, 39.931],
        [116.179, 39.931],
        [116.179, 39.933],
        [116.177, 39.933],
        [116.177, 39.931]
      ]
    ];
    const checked = normalizeAttributeFilters(filters(), rings);
    expect(checked.ok).toBe(true);
  });
  it("truncated 只认后端给的两层标记，不看渲染后条数", () => {
    expect(truncated(result())).toBe(false);
    expect(
      truncated(result({ truncated: { lines: false, points: true } }))
    ).toBe(true);
    expect(truncated(null)).toBe(false);
  });
  it("截断提示逐层说：只满管段时不提管点", () => {
    expect(truncationNotes(result())).toEqual([]);
    const onlyLines = truncationNotes(
      result({ truncated: { lines: true, points: false } })
    );
    expect(onlyLines).toHaveLength(1);
    expect(onlyLines[0]).toContain("管段");
    expect(onlyLines[0]).not.toContain("管点");
    const both = truncationNotes(
      result({ truncated: { lines: true, points: true } })
    );
    expect(both).toHaveLength(2);
    expect(truncationNotes(null)).toEqual([]);
  });
  it("过滤档跟着查询对象走：管段不给档，管点只给「管点 / 阀门」", () => {
    const counts = kindCounts(attributeRows(result()));
    expect(kindOptions("line", counts)).toEqual([]);
    const pointOptions = kindOptions("point", counts);
    expect(pointOptions.map(item => item.key)).toEqual(["point", "valve"]);
    expect(pointOptions.map(item => item.count)).toEqual([2, 1]);
  });
  it("默认档落在可用集合内（父级重置成 all 时不能一个档都不选中）", () => {
    expect(defaultKindFor("point")).toBe("point");
    expect(defaultKindFor("line")).toBe("line");
    const available = kindOptions("point", kindCounts(attributeRows(result())));
    expect(available.map(item => item.key)).toContain(defaultKindFor("point"));
  });
  it("视野口径的包围盒优先用后端回显，坏值不拿去 fitBounds", () => {
    const withBox = result({
      applied: {
        ...result().applied,
        bbox: { minX: 116.17, minY: 39.93, maxX: 116.18, maxY: 39.94 }
      }
    });
    expect(attributeBounds(withBox)).toEqual({
      minX: 116.17,
      minY: 39.93,
      maxX: 116.18,
      maxY: 39.94
    });
    expect(attributeBounds(result())).toBeNull();
  });
});
describe("导出 CSV", () => {
  const rows = attributeRows(result());
  it("表头固定，行顺序与表格一致（管段在前）", () => {
    const lines = rowsToCsv(rows).split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe("类型,OBJECTID,材质,管径/规格,状态,长度(米),详情");
    expect(lines[1].startsWith("管段,1,PE,200,Open,120.5")).toBe(true);
    expect(lines[2].startsWith("阀门,2,")).toBe(true);
    expect(lines[3].startsWith("节点,3,")).toBe(true);
  });
  it("含逗号与引号的字段被正确转义（否则在 Excel 里会列错位）", () => {
    const tricky = attributeRows(
      result({
        lines: {
          type: "FeatureCollection" as const,
          features: [line(9, { MATERIAL: 'PE, 含"引号"', ADDRESS: "a,b" })]
        },
        points: { type: "FeatureCollection" as const, features: [] }
      })
    );
    const csv = rowsToCsv(tricky);
    expect(csv).toContain('"PE, 含""引号"""');
    expect(csv).not.toContain('PE, 含"引号"');
  });
  it("节点没有长度：留空而不是 0 或 null（0 会被人当成真的零长）", () => {
    const csv = rowsToCsv(attributeRows(result()));
    const nodeLine = csv.split("\r\n")[3];
    expect(nodeLine).not.toContain("null");
    expect(nodeLine.split(",")[5]).toBe("");
  });
  it("空结果只出一条表头（不能是空字符串，Excel 会认为文件坏了）", () => {
    expect(rowsToCsv([])).toBe(
      "类型,OBJECTID,材质,管径/规格,状态,长度(米),详情"
    );
  });
  it("文件名带查询对象与时间，两次导出不会互相覆盖", () => {
    const at = new Date(2026, 10, 11, 9, 5);
    expect(attributeCsvName("line", at)).toBe(
      "属性查询_管段_20261111-0905.csv"
    );
    expect(attributeCsvName("point", at)).toBe(
      "属性查询_管点_20261111-0905.csv"
    );
  });
});
