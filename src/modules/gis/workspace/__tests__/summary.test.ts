import { describe, expect, it } from "vitest";
import type { RawPipeProperties, RawPointProperties } from "@/api/gis";
import {
  rawRows,
  summarizePipe,
  summarizePoint,
  summarizeSelected
} from "../summary";
const PIPE_ORDER = [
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
];
const POINT_ORDER = [
  "OBJECTID",
  "SCODE",
  "FEATURE",
  "PNO",
  "MATERIAL",
  "SPEC",
  "DEEP",
  "ROAD",
  "ONOFF",
  "STAURS"
];
function pipe(overrides: Partial<RawPipeProperties> = {}): RawPipeProperties {
  return {
    OBJECTID: 1,
    MATERIAL: "铸铁",
    D_S: 300,
    ROAD: "古城路",
    STATUS: "Open",
    S_POINT: "P1",
    E_POINT: "P2",
    LLENGTH: 42.5,
    S_DEEP: 1.2,
    E_DEEP: 1.4,
    S_H: 55.3,
    E_H: 55.1,
    ...overrides
  };
}
function point(
  overrides: Partial<RawPointProperties> = {}
): RawPointProperties {
  return {
    OBJECTID: 7,
    SCODE: "阀门",
    FEATURE: "阀门井",
    PNO: "V-007",
    MATERIAL: "铸铁",
    SPEC: "DN300",
    DEEP: 1.6,
    ROAD: "古城路",
    ONOFF: "开",
    STAURS: null,
    EXP_NO: "JS7",
    ...overrides
  };
}
describe("选中要素的统分派（右侧抽屉与鼠标浮卡同源）", () => {
  it("LineString 走管段摘要，与直接调 summarizePipe 逐字一致", () => {
    const props = pipe();
    const got = summarizeSelected(
      { geometry: { type: "LineString" }, properties: props },
      "pipes"
    );
    expect(got?.kind).toBe("管段");
    expect(got?.headline).toBe(summarizePipe(props).headline);
    expect(got?.fields).toEqual(summarizePipe(props).fields);
  });
  it("Point + 管网图层走管点摘要", () => {
    const got = summarizeSelected(
      { geometry: { type: "Point" }, properties: point() },
      "points"
    );
    expect(got?.kind).toBe("管点");
    expect(got?.headline).toBe(summarizePoint(point()).headline);
  });
  it("Point + devices 图层必须走设备摘要，不能误读成管点", () => {
    const got = summarizeSelected(
      {
        geometry: { type: "Point" },
        properties: {
          deviceName: "1#压力计",
          deviceType: "测压点",
          code: "P-001",
          parentcode: "水厂"
        }
      },
      "devices"
    );
    expect(got?.kind).toBe("监测设备");
    expect(got?.headline).toContain("P-001");
    expect(got?.badges.some(badge => badge.level === "warn")).toBe(true);
  });
  it("没有选中要素时不产生摘要", () => {
    expect(summarizeSelected(null, "pipes")).toBeNull();
  });
});
describe("管段摘要", () => {
  it("数据齐时主行是「DN · 材质 · 管长 · 道路」，且不出任何警示", () => {
    const summary = summarizePipe(pipe());
    expect(summary.kind).toBe("管段");
    expect(summary.headline).toBe("DN300 · 铸铁 · 42.50 m · 古城路");
    expect(summary.badges).toEqual([]);
    expect(summary.hasSection).toBe(true);
    expect(summary.fields.map(field => field.label)).toEqual([
      "OBJECTID",
      "起止点",
      "状态"
    ]);
  });
  it('管径写成文本也要认（契约示例是 "DN200"，真库是裸数字）', () => {
    expect(summarizePipe(pipe({ D_S: "DN200" })).headline).toMatch(/^DN200 · /);
  });
  it("四项全缺时逐条写「未知」，不留空串", () => {
    const summary = summarizePipe(
      pipe({ D_S: null, MATERIAL: null, LLENGTH: null, ROAD: null })
    );
    expect(summary.headline).toBe("DN 未知 · 材质未知 · 管长未知 · 道路未知");
  });
  it("两端埋深都是 0 ⇒ 一条「未采集」徽标，而不是『埋深 0 米』", () => {
    const summary = summarizePipe(pipe({ S_DEEP: 0, E_DEEP: 0 }));
    expect(summary.badges.map(badge => badge.text)).toEqual([
      "两端埋深未采集（库存 0，不当 0 米读）"
    ]);
    expect(summary.badges[0].level).toBe("warn");
  });
  it("只有一端缺采时点出是哪一端", () => {
    const texts = summarizePipe(pipe({ E_DEEP: 0 })).badges.map(
      badge => badge.text
    );
    expect(texts).toContain("终点埋深未采集");
    expect(texts.some(text => text.includes("两端埋深"))).toBe(false);
  });
  it("高程超阈值的那一端单独点名，且说不参与坐标量程", () => {
    const badges = summarizePipe(pipe({ S_H: 5752.183 })).badges;
    expect(badges).toHaveLength(1);
    expect(badges[0].text).toContain("起点高程 5752.183 m 疑似单位录入错误");
    expect(badges[0].level).toBe("warn");
  });
  it("两端高程都缺 ⇒ 说「画不出纵断面」，与断面段空态同一句话", () => {
    const badges = summarizePipe(pipe({ S_H: 0, E_H: 0 })).badges;
    expect(badges.map(badge => badge.text)).toContain(
      "两端高程未采集：画不出纵断面"
    );
  });
  it("管径未知说明垂直净距判不出（缺半径就推不出管顶管底）", () => {
    const badges = summarizePipe(pipe({ D_S: null })).badges;
    expect(badges.some(badge => badge.text.includes("垂直净距"))).toBe(true);
  });
});
describe("管点摘要", () => {
  it("阀门且 ONOFF 为空时必须写「状态未知」，不能读成关闭", () => {
    const badges = summarizePoint(point({ ONOFF: null })).badges;
    expect(badges).toHaveLength(1);
    expect(badges[0].text).toContain("开关状态未知（库里无值，不是关闭）");
  });
  it("有开关值就不出徽标；非阀门的管点空 ONOFF 也不报警", () => {
    expect(summarizePoint(point({ ONOFF: "关" })).badges).toEqual([]);
    expect(
      summarizePoint(point({ SCODE: "节点", ONOFF: null })).badges
    ).toEqual([]);
  });
  it("埋深 0/缺采算「未采集」，小于 0.7 m 才报警（阈值仍是老 config 那条）", () => {
    expect(summarizePoint(point({ DEEP: 0 })).badges[0].text).toBe(
      "埋深未采集"
    );
    expect(summarizePoint(point({ DEEP: null })).badges[0].text).toBe(
      "埋深未采集"
    );
    const shallow = summarizePoint(point({ DEEP: 0.5 })).badges;
    expect(shallow[0].level).toBe("warn");
    expect(shallow[0].text).toContain("小于最小埋深 0.7 m");
  });
  it("管点没有断面：hasSection 恒为 false", () => {
    expect(summarizePoint(point()).hasSection).toBe(false);
    expect(summarizePoint(point()).headline).toBe(
      "阀门 · 阀门井 · V-007 · DN300 · 古城路"
    );
  });
});
describe("原始字段段", () => {
  it("声明过的键一个都不能少：wire 上整键缺失也要补成一行「—」", () => {
    const rows = rawRows({ OBJECTID: 1 } as RawPipeProperties, PIPE_ORDER);
    expect(rows.map(row => row.key)).toEqual(PIPE_ORDER);
    expect(rows.filter(row => row.value === "—")).toHaveLength(
      PIPE_ORDER.length - 1
    );
  });
  it("库里多出来的键不藏，排到声明顺序之后", () => {
    const rows = rawRows(
      { ...pipe(), VALUE_X: 12 } as RawPipeProperties & {
        VALUE_X: number;
      },
      PIPE_ORDER
    );
    expect(rows[rows.length - 1]).toEqual({
      key: "VALUE_X",
      value: "12",
      note: null
    });
  });
  it("断面 4 列的 0 带「未采集」标注，其它键的 0 不带", () => {
    expect(
      rawRows(pipe({ S_DEEP: 0 }), PIPE_ORDER).find(r => r.key === "S_DEEP")
    ).toEqual({ key: "S_DEEP", value: "0", note: "未采集" });
    expect(
      rawRows(pipe({ LLENGTH: 0 }), PIPE_ORDER).find(r => r.key === "LLENGTH")
    ).toEqual({ key: "LLENGTH", value: "0", note: null });
  });
  it("ONOFF 空值在原始段也写成「状态未知」，与摘要段同一口径", () => {
    const row = rawRows(point({ ONOFF: null }), POINT_ORDER).find(
      item => item.key === "ONOFF"
    );
    expect(row?.value).toBe("状态未知");
  });
  it("空字符串与 null 一样当缺采，不当成『空名字』", () => {
    const row = rawRows(point({ PNO: "" }), POINT_ORDER).find(
      item => item.key === "PNO"
    );
    expect(row?.value).toBe("—");
  });
});
