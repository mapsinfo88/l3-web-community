import { describe, expect, it } from "vitest";
import type {
  RawFeature,
  RawPipeProperties,
  RawPointProperties
} from "@/api/gis";
import type { DeviceFeature } from "../devicePoints";
import { findFeature, parseFocusQuery } from "../focus";
const pipe = {
  type: "Feature",
  geometry: { type: "LineString", coordinates: [] },
  properties: { OBJECTID: 101 }
} as unknown as RawFeature<RawPipeProperties>;
const point = {
  type: "Feature",
  geometry: { type: "Point", coordinates: [] },
  properties: { OBJECTID: 101, PNO: "JS-001", code: "c111" }
} as unknown as RawFeature<RawPointProperties>;
const device = {
  type: "Feature",
  geometry: { type: "Point", coordinates: [116.19, 39.92] },
  properties: {
    code: "c111",
    deviceName: "1#",
    deviceType: "水源井",
    parentcode: "c11",
    levels: "3",
    isleaf: "1"
  }
} as unknown as DeviceFeature;
const pools = { pipes: [pipe], points: [point], devices: [device] };
const empty = { pipes: [], points: [], devices: [] };
describe("parseFocusQuery", () => {
  it("没有 focus 或只有空白时不进入定位", () => {
    expect(parseFocusQuery({})).toBeNull();
    expect(parseFocusQuery({ focus: "" })).toBeNull();
    expect(parseFocusQuery({ focus: "   " })).toBeNull();
    expect(parseFocusQuery({ focus: 123 })).toBeNull();
  });
  it("focus 去空白后保留原值", () => {
    expect(parseFocusQuery({ focus: " 101 " })).toEqual({
      by: "objectid",
      value: "101"
    });
  });
  it("by 认 pno 与 device，缺省、拼错、空串都按 objectid", () => {
    expect(parseFocusQuery({ focus: "JS-001", by: "pno" })?.by).toBe("pno");
    expect(parseFocusQuery({ focus: "c111", by: "device" })?.by).toBe("device");
    expect(parseFocusQuery({ focus: "101" })?.by).toBe("objectid");
    expect(parseFocusQuery({ focus: "101", by: "" })?.by).toBe("objectid");
    expect(parseFocusQuery({ focus: "101", by: "PNO" })?.by).toBe("objectid");
    expect(parseFocusQuery({ focus: "101", by: "objectId" })?.by).toBe(
      "objectid"
    );
    expect(parseFocusQuery({ focus: "c111", by: "devcie" })?.by).toBe(
      "objectid"
    );
  });
});
describe("findFeature", () => {
  it("objectid 先查管段；管段没有才落到管点", () => {
    expect(findFeature(pools, "objectid", "101")).toEqual({
      feature: pipe,
      layerId: "pipes"
    });
    expect(findFeature({ ...pools, pipes: [] }, "objectid", "101")).toEqual({
      feature: point,
      layerId: "points"
    });
  });
  it("OBJECTID 按字符串比较，不因 query 里是文本而失配", () => {
    expect(
      findFeature({ ...pools, pipes: [] }, "objectid", "101")?.feature
    ).toBe(point);
    expect(findFeature({ ...pools, pipes: [] }, "objectid", "0101")).toBeNull();
  });
  it("pno 只查管点，不会误中管段或设备", () => {
    expect(findFeature(pools, "pno", "JS-001")).toEqual({
      feature: point,
      layerId: "points"
    });
    expect(findFeature({ ...pools, points: [] }, "pno", "JS-001")).toBeNull();
  });
  it("device 只查设备层，管点带同名 code 也不算命中", () => {
    expect(findFeature(pools, "device", "c111")).toEqual({
      feature: device,
      layerId: "devices"
    });
    expect(findFeature({ ...pools, devices: [] }, "device", "c111")).toBeNull();
    expect(findFeature(pools, "device", "101")).toBeNull();
  });
  it("空值不匹配缺字段的要素：否则会定位到第一条没这个列的", () => {
    const anonymous = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [116.2, 39.9] },
      properties: { deviceName: "无名设备" }
    } as unknown as DeviceFeature;
    expect(
      findFeature({ pipes: [], points: [], devices: [anonymous] }, "device", "")
    ).toBeNull();
    expect(
      findFeature(
        { pipes: [], points: [], devices: [anonymous] },
        "device",
        "101"
      )
    ).toBeNull();
  });
  it("装载集为空不是失败，照样返回 null", () => {
    expect(findFeature(empty, "objectid", "101")).toBeNull();
    expect(findFeature(empty, "pno", "JS-001")).toBeNull();
    expect(findFeature(empty, "device", "c111")).toBeNull();
  });
  it("找不到返回 null，交给页面提示而不是静默不动", () => {
    expect(findFeature(pools, "objectid", "999")).toBeNull();
    expect(findFeature(pools, "pno", "101")).toBeNull();
    expect(findFeature(pools, "device", "c999")).toBeNull();
  });
});
