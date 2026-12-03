import { describe, expect, it } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { baselineStyle } from "../baselineStyle";
import {
  BASEMAP_FONT,
  basemapLabelLayersFor,
  basemapLayersFor
} from "../basemapStyle";
import type { BasemapLayerEntry } from "@/shared/gis/layers/basemapTypes";
const entryOf = (
  id: string,
  geometryTypes: string[],
  minzoom = 0
): BasemapLayerEntry => ({
  id,
  label: id,
  group: "L1",
  file: `${id}.json`,
  defaultOn: true,
  minzoom,
  bbox: [116.1, 39.87, 116.25, 39.99],
  geometryTypes,
  features: 1,
  bytesRaw: 1
});
describe("basemapLabelLayersFor", () => {
  it("道路出行排版注记，字体绑定本地声明的那一族", () => {
    const layers = basemapLabelLayersFor(entryOf("road", ["LineString"]));
    expect(layers).toHaveLength(1);
    const [layer] = layers;
    expect(layer.type).toBe("symbol");
    expect(layer.layout?.["symbol-placement"]).toBe("line");
    expect(layer.layout?.["text-font"]).toEqual([BASEMAP_FONT]);
    expect(layer.minzoom).toBe(15);
  });
  it("单位点出点位注记，且比点符号晚一级", () => {
    const [layer] = basemapLabelLayersFor(entryOf("poi", ["Point"], 15));
    expect(layer.layout?.["symbol-placement"]).toBe("point");
    expect(layer.minzoom).toBe(16);
  });
  it("没有配注记的层不产出 symbol 层", () => {
    expect(basemapLabelLayersFor(entryOf("railway", ["LineString"]))).toEqual(
      []
    );
    expect(basemapLabelLayersFor(entryOf("water", ["Polygon"]))).toEqual([]);
  });
  it("路名表达式先取 NAME、再排除 RNAME 里的道路等级词", () => {
    const [layer] = basemapLabelLayersFor(entryOf("road", ["LineString"]));
    const expr = JSON.stringify(layer.layout?.["text-field"]);
    expect(expr).toContain('"NAME"');
    expect(expr).toContain('"RNAME"');
    expect(expr).toContain("内部路");
    expect(expr).toContain("支路");
    expect(expr).toContain("次干路");
  });
});
describe("basemapLayersFor 的点符号", () => {
  it("单位点出 circle 层，minzoom 跟随清单", () => {
    const layers = basemapLayersFor(entryOf("poi", ["Point"], 15));
    const circle = layers.find(layer => layer.type === "circle");
    expect(circle).toBeDefined();
    expect(circle?.minzoom).toBe(15);
  });
  it("线划层的 minzoom 不设门槛（首屏就要底图）", () => {
    const [line] = basemapLayersFor(entryOf("road", ["LineString"]));
    expect(line.type).toBe("line");
    expect(line.minzoom).toBeUndefined();
  });
});
describe("样式能通过 style-spec 校验", () => {
  const buildStyle = (id: string, types: string[]): StyleSpecification => {
    const style = structuredClone(
      baselineStyle({ fontUrl: "/gis/fonts/arimo.ttf" })
    );
    const entry = entryOf(id, types);
    style.sources[`basemap-${id}`] = {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] }
    };
    style.layers.push(...basemapLayersFor(entry));
    style.layers.push(...basemapLabelLayersFor(entry));
    return style;
  };
  it("没有 glyphs、只有 font-faces 时样式仍然合法", () => {
    const style = buildStyle("road", ["LineString"]);
    expect(style.glyphs).toBeUndefined();
    expect(style["font-faces"]).toEqual({
      [BASEMAP_FONT]: "/gis/fonts/arimo.ttf"
    });
    expect(validateStyleMin(style)).toEqual([]);
  });
  it("道路与单位点的注记层都合法", () => {
    expect(validateStyleMin(buildStyle("poi", ["Point"]))).toEqual([]);
  });
  it("不给 fontUrl 时不声明 font-faces（避免指向不存在的文件）", () => {
    const style = baselineStyle();
    expect(style["font-faces"]).toBeUndefined();
    expect(validateStyleMin(style)).toEqual([]);
  });
});
