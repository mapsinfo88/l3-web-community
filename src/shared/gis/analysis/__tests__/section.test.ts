import { describe, expect, it } from "vitest";
import {
  COVER_SUSPECT_M,
  ELEV_SUSPECT_ABS_M,
  buildLongitudinalSection,
  readCover,
  readElevation,
  seriesOf,
  stationOf,
  toNumber
} from "../section";
const NORMAL = {
  MATERIAL: "铸铁",
  D_S: 300,
  LLENGTH: 42.5,
  S_POINT: "S001",
  E_POINT: "E002",
  S_DEEP: 1.2,
  E_DEEP: 1.4,
  S_H: 55.3,
  E_H: 55.1
};
describe("字段语义（照老 initMapCross.js 的口径）", () => {
  it("S_H/E_H 是管中心高程，管顶 = 中心 + 半径，地面 = 管顶 + 埋深", () => {
    const section = buildLongitudinalSection(NORMAL);
    const start = section.ends[0];
    expect(start.center).toBeCloseTo(55.3, 6);
    expect(start.crown).toBeCloseTo(55.45, 6);
    expect(start.invert).toBeCloseTo(55.15, 6);
    expect(start.ground).toBeCloseTo(56.65, 6);
    expect(start.centerCover).toBeCloseTo(1.35, 6);
  });
  it("里程轴用 LLENGTH：起点 0、终点即管长", () => {
    const section = buildLongitudinalSection(NORMAL);
    expect(stationOf(section, 0)).toBe(0);
    expect(stationOf(section, 1)).toBe(42.5);
  });
  it("缺 LLENGTH 时退化成等距示意并出声，不冒充实测长度", () => {
    const section = buildLongitudinalSection({ ...NORMAL, LLENGTH: null });
    expect(section.lengthM).toBeNull();
    expect(stationOf(section, 1)).toBe(1);
    expect(section.warnings.join("")).toContain("等距示意");
  });
  it("管径缺失只画中心线，管顶/管底/地面推不出来（不假定为 0）", () => {
    const section = buildLongitudinalSection({ ...NORMAL, D_S: 0 });
    for (const end of section.ends) {
      expect(end.crown).toBeNull();
      expect(end.invert).toBeNull();
      expect(end.ground).toBeNull();
      expect(end.centerCover).toBeNull();
    }
    expect(section.drawable).toBe(true);
    expect(section.warnings.join("")).toContain("只能画中心高程线");
  });
});
describe("缺采：0 与负值都当『不知道』，不当 0 米画", () => {
  it("wire 上的 0E-8 解析后就是 0，判成 unknown 并留断口", () => {
    expect(readCover(0e-8).state).toBe("unknown");
    expect(readCover(0).state).toBe("unknown");
    expect(readCover(-0.5).state).toBe("unknown");
    expect(readCover(null).state).toBe("unknown");
    expect(readCover("").state).toBe("unknown");
  });
  it("埋深为 0 的那一端地面线断开，series 里保留 null 而不是 0", () => {
    const section = buildLongitudinalSection({ ...NORMAL, E_DEEP: 0 });
    expect(section.ends[1].ground).toBeNull();
    expect(seriesOf(section, "ground")).toEqual([
      [0, expect.any(Number)],
      [42.5, null]
    ]);
    expect(section.warnings.join("")).toContain("终点埋深缺采");
  });
  it("高程为 0 算未采集；两端都是 0 就画不出剖面", () => {
    const section = buildLongitudinalSection({
      ...NORMAL,
      S_H: 0,
      E_H: 0,
      S_DEEP: 0,
      E_DEEP: 0
    });
    expect(section.drawable).toBe(false);
    expect(section.elevationRange).toBeNull();
    expect(section.warnings).toHaveLength(4);
  });
  it("只有一端有高程也画（另一端留缺口），这是真库多数派的画法", () => {
    const section = buildLongitudinalSection({ ...NORMAL, E_H: 0 });
    expect(section.drawable).toBe(true);
    expect(section.elevationRange).not.toBeNull();
    expect(section.ends[1].center).toBeNull();
  });
});
describe("疑似脏值：照原值带着，但不参与坐标量程", () => {
  it("埋深 >6 m 判 suspect，值不被清洗", () => {
    expect(COVER_SUSPECT_M).toBe(6);
    const measure = readCover(487208.03);
    expect(measure.state).toBe("suspect");
    expect(measure.value).toBe(487208.03);
  });
  it("|高程| >200 m 判 suspect（厘米录成米那 6 条）", () => {
    expect(ELEV_SUSPECT_ABS_M).toBe(200);
    expect(readElevation(7169).state).toBe("suspect");
    expect(readElevation(57.2).state).toBe("ok");
    expect(readElevation(-12).state).toBe("ok");
  });
  it("脏高程不进量程，也不带偏由它推出的地面高程", () => {
    const section = buildLongitudinalSection({ ...NORMAL, E_H: 7169 });
    expect(section.elevationRange?.[1]).toBeLessThan(60);
    expect(section.elevationRange?.[0]).toBeCloseTo(55.3, 6);
    expect(section.elevationRange?.[1]).toBeCloseTo(56.65, 6);
    expect(section.ends[1].center).toBe(7169);
    expect(section.warnings.join("")).toContain("不参与坐标量程");
  });
  it("脏埋深不进量程：48 万的数不能把纵轴撑走", () => {
    const section = buildLongitudinalSection({ ...NORMAL, S_DEEP: 487208.03 });
    expect(section.elevationRange?.[1]).toBeLessThan(60);
  });
  it("整条都是脏值时量程为 null，交给 echarts 自动缩放（不硬造一个轴）", () => {
    const section = buildLongitudinalSection({
      ...NORMAL,
      S_H: 7169,
      E_H: 7200
    });
    expect(section.drawable).toBe(true);
    expect(section.elevationRange).toBeNull();
  });
});
describe("wire 上的数值形态", () => {
  it("十进制字符串与数字同等对待，非法文本按缺采", () => {
    expect(toNumber("300")).toBe(300);
    expect(toNumber(" 55.3 ")).toBe(55.3);
    expect(toNumber("abc")).toBeNull();
    expect(toNumber(Number.NaN)).toBeNull();
    expect(toNumber(undefined)).toBeNull();
  });
  it("字符串形态的断面列一样能算", () => {
    const section = buildLongitudinalSection({
      ...NORMAL,
      D_S: "300",
      S_DEEP: "1.2",
      S_H: "55.3",
      LLENGTH: "42.5"
    });
    expect(section.ends[0].crown).toBeCloseTo(55.45, 6);
    expect(section.lengthM).toBe(42.5);
  });
});
describe("多出来的键与缺键都不改口径", () => {
  it("MapLibre 会把 null 属性整个丢掉：缺键走 unknown，不抛错", () => {
    const section = buildLongitudinalSection({ MATERIAL: "PE" });
    expect(section.drawable).toBe(false);
    expect(section.material).toBe("PE");
    expect(section.diameterMm).toBeNull();
    expect(section.warnings.length).toBeGreaterThan(0);
  });
  it("材质非字符串时不硬转，取 null", () => {
    expect(buildLongitudinalSection({ MATERIAL: 12 }).material).toBeNull();
  });
  it("点名带出来，串链是 S3 的事，这里只保证不丢", () => {
    const section = buildLongitudinalSection(NORMAL);
    expect(section.ends.map(end => end.pointId)).toEqual(["S001", "E002"]);
  });
});
