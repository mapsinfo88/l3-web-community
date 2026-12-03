import { describe, expect, it } from "vitest";
import {
  buildLeakScope,
  hasScopeGeometry,
  leakAreaDisplay,
  leakScopeSummary,
  leakScopeThumb,
  parseLeakScope
} from "../scope";
describe("leak/scope parseLeakScope", () => {
  it("空值 / 非 JSON / 结构不符都回空结构，不抛", () => {
    expect(parseLeakScope(null)).toEqual({
      area: "",
      line: "",
      polyline: [],
      polygon: []
    });
    expect(parseLeakScope("")).toEqual({
      area: "",
      line: "",
      polyline: [],
      polygon: []
    });
    expect(parseLeakScope("{oops")).toEqual({
      area: "",
      line: "",
      polyline: [],
      polygon: []
    });
    expect(parseLeakScope("[]")).toEqual({
      area: "",
      line: "",
      polyline: [],
      polygon: []
    });
  });
  it("解析老结构：文字 + 折线 + 面", () => {
    const raw = JSON.stringify({
      linearea: "杨庄片区",
      linepoint: "1号线",
      polyline: [
        { x: 480000, y: 300000, hasSignIn: 0, signInTime: "" },
        { x: 480100, y: 300100 }
      ],
      polygon: [
        { x: 480000, y: 300000 },
        { x: 480200, y: 300000 },
        { x: 480200, y: 300200 }
      ]
    });
    const scope = parseLeakScope(raw);
    expect(scope.area).toBe("杨庄片区");
    expect(scope.line).toBe("1号线");
    expect(scope.polyline).toHaveLength(2);
    expect(scope.polygon).toHaveLength(3);
    expect(scope.polyline[0]).toEqual({ x: 480000, y: 300000 });
  });
  it("过滤坐标非数字的脏点", () => {
    const scope = parseLeakScope(
      JSON.stringify({ polyline: [{ x: 1, y: 2 }, { x: "a", y: 3 }, { y: 4 }] })
    );
    expect(scope.polyline).toEqual([{ x: 1, y: 2 }]);
  });
});
describe("leak/scope buildLeakScope", () => {
  it("折线点补 hasSignIn/signInTime 占位（老手持端字段）", () => {
    const raw = buildLeakScope({
      area: "杨庄片区",
      line: "1号线",
      polyline: [{ x: 1.234, y: 2.345 }],
      polygon: []
    });
    const root = JSON.parse(raw);
    expect(root.linearea).toBe("杨庄片区");
    expect(root.linepoint).toBe("1号线");
    expect(root.polyline[0]).toEqual({
      x: 1.234,
      y: 2.345,
      hasSignIn: 0,
      signInTime: ""
    });
    expect(root.polygon).toBeUndefined();
  });
  it("只有面时不写 polyline 键（老 mapToolArea 只写画过的几何）", () => {
    const root = JSON.parse(
      buildLeakScope({
        area: "",
        line: "",
        polyline: [],
        polygon: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
          { x: 5, y: 6 }
        ]
      })
    );
    expect(root.polygon).toHaveLength(3);
    expect(root.polyline).toBeUndefined();
  });
  it("build → parse 往返一致", () => {
    const input = {
      area: "A",
      line: "B",
      polyline: [{ x: 480000.12, y: 300000.34 }],
      polygon: []
    };
    expect(parseLeakScope(buildLeakScope(input))).toEqual(input);
  });
});
describe("leak/scope 展示口径", () => {
  it("未选 / 只有文字 / 有几何分别有明确文案", () => {
    expect(leakScopeSummary(null)).toBe("未选择");
    expect(leakScopeSummary("")).toBe("未选择");
    expect(leakScopeSummary(JSON.stringify({ linearea: "A" }))).toBe(
      "已存地图数据（无顶点）"
    );
    expect(
      leakScopeSummary(
        JSON.stringify({
          polyline: [
            { x: 1, y: 2 },
            { x: 3, y: 4 }
          ]
        })
      )
    ).toBe("折线 2 点");
    expect(
      leakScopeSummary(
        JSON.stringify({
          polyline: [{ x: 1, y: 2 }],
          polygon: [
            { x: 1, y: 2 },
            { x: 3, y: 4 },
            { x: 5, y: 6 }
          ]
        })
      )
    ).toBe("折线 1 点，区域面 3 点");
  });
  it("hasScopeGeometry 只认顶点，不认文字", () => {
    expect(
      hasScopeGeometry(parseLeakScope(JSON.stringify({ linearea: "A" })))
    ).toBe(false);
    expect(
      hasScopeGeometry(
        parseLeakScope(JSON.stringify({ polyline: [{ x: 1, y: 2 }] }))
      )
    ).toBe(true);
  });
});
describe("leak/scope leakAreaDisplay（列表单元格）", () => {
  it("三列都空 → 无内容，单元格文字为空（页面渲染灰色 —）", () => {
    const d = leakAreaDisplay({});
    expect(d.hasContent).toBe(false);
    expect(d.hasText).toBe(false);
    expect(d.hasGeometry).toBe(false);
    expect(d.text).toBe("");
    expect(d.scopeSummary).toBe("未选择");
  });
  it("有区域文字 → 有内容，显示区域；同时带出线路点", () => {
    const d = leakAreaDisplay({ leakArea: "杨庄片区", leakLine: "1 号线" });
    expect(d.hasContent).toBe(true);
    expect(d.hasText).toBe(true);
    expect(d.text).toBe("杨庄片区 / 1 号线");
    expect(d.area).toBe("杨庄片区");
    expect(d.line).toBe("1 号线");
  });
  it("列字段为空时回落到 map_Scope 里的文字", () => {
    const d = leakAreaDisplay({
      leakArea: "",
      leakLine: null,
      mapScope: JSON.stringify({ linearea: "老区域", linepoint: "老线路" })
    });
    expect(d.hasContent).toBe(true);
    expect(d.text).toBe("老区域 / 老线路");
  });
  it("只画了图没写文字 → 有内容，文字回落「已画地图范围」", () => {
    const d = leakAreaDisplay({
      mapScope: JSON.stringify({
        polyline: [
          { x: 1, y: 2 },
          { x: 3, y: 4 }
        ]
      })
    });
    expect(d.hasContent).toBe(true);
    expect(d.hasText).toBe(false);
    expect(d.hasGeometry).toBe(true);
    expect(d.text).toBe("已画地图范围");
    expect(d.scopeSummary).toBe("折线 2 点");
  });
  it("脏 map_Scope 不影响判定（按没有图处理，文字仍生效）", () => {
    const d = leakAreaDisplay({ leakArea: "A", mapScope: "{oops" });
    expect(d.hasContent).toBe(true);
    expect(d.hasGeometry).toBe(false);
    expect(d.text).toBe("A");
  });
});
describe("单元格美化：迷你缩略图（纯函数口径）", () => {
  it("leakScopeThumb 把投影坐标等比归一化进 viewBox 并翻转 y 轴", () => {
    const thumb = leakScopeThumb(
      JSON.stringify({
        polyline: [
          { x: 0, y: 0 },
          { x: 0, y: 100 },
          { x: 0, y: 200 },
          { x: 0, y: 300 }
        ]
      })
    );
    expect(thumb).not.toBeNull();
    expect(thumb!.pointCount).toBe(4);
    expect(thumb!.polygon).toBe("");
    const ys = thumb!.polyline.split(" ").map(s => Number(s.split(",")[1]));
    expect(ys[0]).toBeGreaterThan(ys[3]);
    const xs = thumb!.polyline.split(" ").map(s => Number(s.split(",")[0]));
    expect(new Set(xs).size).toBe(1);
    expect(thumb!.lineEnds).toHaveLength(2);
    expect(thumb!.lineEnds[0].y).toBeCloseTo(ys[0], 1);
    expect(thumb!.lineEnds[1].y).toBeCloseTo(ys[3], 1);
  });
  it("leakScopeThumb 面与线并存时共用同一包络，脏 JSON 回 null", () => {
    const thumb = leakScopeThumb(
      JSON.stringify({
        polygon: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 50, y: 100 }
        ],
        polyline: [
          { x: 0, y: 0 },
          { x: 100, y: 100 }
        ]
      })
    );
    expect(thumb).not.toBeNull();
    expect(thumb!.polygon.split(" ")).toHaveLength(3);
    expect(thumb!.polyline.split(" ")).toHaveLength(2);
    expect(thumb!.pointCount).toBe(5);
    expect(leakScopeThumb(null)).toBeNull();
    expect(leakScopeThumb("")).toBeNull();
    expect(leakScopeThumb("{broken")).toBeNull();
    expect(leakScopeThumb(JSON.stringify({ polyline: [] }))).toBeNull();
  });
});
