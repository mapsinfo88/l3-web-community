import { describe, expect, it } from "vitest";
import {
  boundsIntersect,
  entriesOf,
  parseManifest,
  pilotVisible
} from "../basemapSource";
import type { BasemapLayerEntry } from "../basemapTypes";
const RAW = {
  kind: "l3-basemap-snapshot",
  snapshotAt: "2026-11-04T06:00:00.000Z",
  source: "sde",
  projection: "EPSG:4326",
  layers: [
    {
      id: "road",
      label: "道路",
      group: "L1",
      file: "road.json",
      defaultOn: true,
      bbox: [116.09, 39.86, 116.26, 39.99],
      geometryTypes: ["LineString"],
      features: 8737,
      bytesRaw: 2620000
    },
    {
      id: "pilot-resl",
      label: "居民地线",
      group: "L2",
      file: "pilot-resl.json",
      defaultOn: false,
      bbox: [116.176, 39.899, 116.205, 39.912],
      geometryTypes: ["LineString"],
      features: 11764,
      bytesRaw: 3334710
    }
  ],
  notExported: [{ table: "gis_anno", reason: "需要 glyphs 服务" }],
  empty: ["gis_pinl"]
};
describe("底图清单解析", () => {
  it("认得清单里的层、分组与矩形", () => {
    const manifest = parseManifest(RAW);
    expect(manifest).not.toBeNull();
    expect(manifest?.layers).toHaveLength(2);
    expect(manifest?.layers[1].group).toBe("L2");
    expect(manifest?.layers[1].bbox).toEqual([
      116.176, 39.899, 116.205, 39.912
    ]);
    expect(manifest?.notExported[0].table).toBe("gis_anno");
  });
  it("清单坏掉时返回 null，不让页面拿着半个清单去渲染", () => {
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({})).toBeNull();
    expect(parseManifest({ layers: [] })).toBeNull();
    expect(parseManifest({ layers: [{}] })).toBeNull();
  });
  it("矩形不是四个数就当没有，不拿它判门槛", () => {
    const manifest = parseManifest({
      layers: [{ id: "x", file: "x.json", group: "L2", bbox: [1, 2] }]
    });
    expect(manifest?.layers[0].bbox).toBeNull();
  });
  it("分组筛得出 L1 与 L2", () => {
    const manifest = parseManifest(RAW);
    expect(entriesOf(manifest, "L1").map(e => e.id)).toEqual(["road"]);
    expect(entriesOf(manifest, "L2").map(e => e.id)).toEqual(["pilot-resl"]);
    expect(entriesOf(null, "L1")).toEqual([]);
  });
});
describe("矩形相交", () => {
  it("相交、边贴边都算相交", () => {
    expect(
      boundsIntersect([116.1, 39.9, 116.2, 39.95], {
        west: 116.15,
        south: 39.92,
        east: 116.3,
        north: 39.99
      })
    ).toBe(true);
    expect(
      boundsIntersect([116.1, 39.9, 116.2, 39.95], {
        west: 116.2,
        south: 39.9,
        east: 116.3,
        north: 39.95
      })
    ).toBe(true);
  });
  it("不相交、缺矩形或缺视野都算不相交", () => {
    expect(
      boundsIntersect([116.1, 39.9, 116.2, 39.95], {
        west: 116.3,
        south: 40.1,
        east: 116.4,
        north: 40.2
      })
    ).toBe(false);
    expect(
      boundsIntersect(null, { west: 0, south: 0, east: 1, north: 1 })
    ).toBe(false);
    expect(boundsIntersect([0, 0, 1, 1], null)).toBe(false);
  });
});
describe("试点片加载门槛", () => {
  const entry: BasemapLayerEntry = {
    id: "pilot-resl",
    label: "居民地线",
    group: "L2",
    file: "pilot-resl.json",
    defaultOn: false,
    minzoom: 0,
    bbox: [116.176, 39.899, 116.205, 39.912],
    geometryTypes: ["LineString"],
    features: 11764,
    bytesRaw: 3334710
  };
  const inside = { west: 116.18, south: 39.9, east: 116.2, north: 39.91 };
  const outside = { west: 116.3, south: 40.1, east: 116.4, north: 40.2 };
  it("缩放不够就是不行，哪怕视口压在矩形上", () => {
    expect(pilotVisible(entry, 15.9, inside, 16)).toBe(false);
  });
  it("缩放够了但视口缩出去了，也不行", () => {
    expect(pilotVisible(entry, 16.5, outside, 16)).toBe(false);
  });
  it("缩放够、视口压着矩形，才行", () => {
    expect(pilotVisible(entry, 16, inside, 16)).toBe(true);
    expect(pilotVisible(entry, 18, inside, 16)).toBe(true);
  });
});
