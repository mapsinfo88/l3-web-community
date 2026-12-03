import { describe, expect, it } from "vitest";
import {
  LAYER_ANALYSIS_LINE,
  LAYER_ANALYSIS_POINT,
  LAYER_PIPES,
  LAYER_SELECTED_LINE,
  LAYER_SELECTED_POINT,
  SOURCE_ANALYSIS,
  baselineStyle
} from "@/shared/gis/map/baselineStyle";
import {
  BUFFER_ZONE_ANCHOR,
  LAYER_BUFFER_ZONE
} from "@/shared/gis/map/bufferZoneOverlay";
describe("选中光晕层：画在分析芯线之下", () => {
  const style = baselineStyle();
  const ids = style.layers.map(layer => layer.id);
  const layerOf = (id: string) =>
    style.layers.find(layer => layer.id === id) as
      | {
          source?: unknown;
          filter?: unknown;
        }
      | undefined;
  it("光晕在业务层之上、分析芯线之下（当包边而不是盖住颜色）", () => {
    expect(ids.indexOf(LAYER_SELECTED_LINE)).toBeGreaterThan(
      ids.indexOf(LAYER_PIPES)
    );
    expect(ids.indexOf(LAYER_SELECTED_LINE)).toBeLessThan(
      ids.indexOf(LAYER_ANALYSIS_LINE)
    );
    expect(ids.indexOf(LAYER_SELECTED_POINT)).toBeLessThan(
      ids.indexOf(LAYER_ANALYSIS_POINT)
    );
  });
  it("两层共用 analysis 源，且只吃带 selected 的要素", () => {
    for (const id of [LAYER_SELECTED_LINE, LAYER_SELECTED_POINT]) {
      const layer = layerOf(id);
      expect(layer?.source).toBe(SOURCE_ANALYSIS);
      expect(JSON.stringify(layer?.filter)).toContain("selected");
    }
  });
  it("缓冲域插在光晕之下，不压在光晕上", () => {
    expect(BUFFER_ZONE_ANCHOR).toBe(LAYER_SELECTED_LINE);
    expect(LAYER_BUFFER_ZONE).not.toBe(BUFFER_ZONE_ANCHOR);
    expect(ids.indexOf(BUFFER_ZONE_ANCHOR)).toBeLessThan(
      ids.indexOf(LAYER_ANALYSIS_LINE)
    );
  });
});
