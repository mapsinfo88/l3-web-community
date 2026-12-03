import { describe, expect, it } from "vitest";
import type { RawDevice } from "@/api/monitor";
import {
  COORD_SANITY_BOX,
  skippedNote,
  toDeviceFeatures
} from "../devicePoints";
function row(patch: Partial<RawDevice> = {}): RawDevice {
  return {
    id: 1,
    deviceName: "八角水库水源井",
    code: "c101",
    parentcode: "c1",
    deviceType: "水源井",
    lon: "116.19",
    lat: "39.9",
    levels: "3",
    isleaf: "1",
    ...patch
  };
}
const CATEGORY_ROW = row({
  id: 2,
  code: "c11",
  deviceName: "水源井数据",
  levels: "2",
  isleaf: null,
  lon: null,
  lat: null
});
describe("toDeviceFeatures", () => {
  it("正常行出点：字符串经纬度转成数，属性只带台账六键", () => {
    const { features, skipped } = toDeviceFeatures([row()]);
    expect(features).toHaveLength(1);
    expect(features[0].geometry).toEqual({
      type: "Point",
      coordinates: [116.19, 39.9]
    });
    expect(features[0].properties).toEqual({
      code: "c101",
      deviceName: "八角水库水源井",
      deviceType: "水源井",
      parentcode: "c1",
      levels: "3",
      isleaf: "1"
    });
    expect(skipped).toEqual({ category: 0, noCoord: 0, outOfBox: 0 });
  });
  it("类别行不进图，也不混进坐标缺失的计数里", () => {
    const { features, skipped } = toDeviceFeatures([CATEGORY_ROW]);
    expect(features).toEqual([]);
    expect(skipped.category).toBe(1);
    expect(skipped.noCoord).toBe(0);
  });
  it("经纬度取不出有限数就不画：空串、null、脏文本都算", () => {
    const cases = [
      row({ lon: null, lat: "39.9" }),
      row({ lon: "", lat: "" }),
      row({ lon: "116.19", lat: "39度" }),
      row({ lon: "116.19", lat: null })
    ];
    const { features, skipped } = toDeviceFeatures(cases);
    expect(features).toEqual([]);
    expect(skipped.noCoord).toBe(4);
  });
  it("框外坐标按脏值剔除，规则留给换库后的真数据", () => {
    const inside = row({ lon: "116.19", lat: "39.9" });
    const outside = [
      row({ lon: String(COORD_SANITY_BOX.maxX + 0.01), lat: "39.9" }),
      row({ lon: "116.19", lat: String(COORD_SANITY_BOX.minY - 1) }),
      row({ lon: "117.2013", lat: "39.0842" })
    ];
    const { features, skipped } = toDeviceFeatures([inside, ...outside]);
    expect(features).toHaveLength(1);
    expect(skipped.outOfBox).toBe(3);
  });
  it("行数守恒：出图数 + 三类剔除 = 输入行数", () => {
    const rows = [
      row(),
      row({ code: "c102", deviceType: "监测点" }),
      CATEGORY_ROW,
      row({ lon: "" }),
      row({ lon: "120.5", lat: "39.9" })
    ];
    const { features, skipped } = toDeviceFeatures(rows);
    const total =
      features.length + skipped.category + skipped.noCoord + skipped.outOfBox;
    expect(total).toBe(rows.length);
    expect(features).toHaveLength(2);
  });
  it("空数组不是失败：出图 0 个、剔除全 0", () => {
    expect(toDeviceFeatures([])).toEqual({
      features: [],
      skipped: { category: 0, noCoord: 0, outOfBox: 0 }
    });
  });
});
describe("skippedNote", () => {
  it("一行没剔时不出字，不占控制台位置", () => {
    expect(skippedNote({ category: 0, noCoord: 0, outOfBox: 0 })).toBe("");
  });
  it("把剔除的行数与原因拼成一句", () => {
    expect(
      skippedNote({
        category: 4,
        noCoord: 1,
        outOfBox: 0
      })
    ).toBe("已剔除 4 行是条目类别、1 行无坐标，不进图");
  });
});
