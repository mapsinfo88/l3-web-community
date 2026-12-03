import type { StyleSpecification } from "maplibre-gl";
import {
  PIPE_LINE_COLOR,
  PIPE_LINE_WIDTH
} from "@/shared/gis/layers/classifyPaint";
export const OV_SOURCE_DISTRICT = "ov-district";
export const OV_SOURCE_GREEN = "ov-green";
export const OV_SOURCE_WATER = "ov-water";
export const OV_SOURCE_ROAD = "ov-road";
export const OV_SOURCE_PIPES = "ov-pipes";
export const OV_LAYER_BACKGROUND = "ov-background";
export const OV_LAYER_DISTRICT_FILL = "ov-district-fill";
export const OV_LAYER_GREEN_FILL = "ov-green-fill";
export const OV_LAYER_GREEN_LINE = "ov-green-line";
export const OV_LAYER_WATER_FILL = "ov-water-fill";
export const OV_LAYER_WATER_LINE = "ov-water-line";
export const OV_LAYER_ROAD_FILL = "ov-road-fill";
export const OV_LAYER_ROAD_LINE = "ov-road-line";
export const OV_LAYER_DISTRICT_LINE = "ov-district-line";
export const OV_LAYER_PIPE_GLOW = "ov-pipe-glow";
export const OV_LAYER_PIPE_LINE = "ov-pipe-line";
const emptyCollection = {
  type: "geojson" as const,
  data: { type: "FeatureCollection" as const, features: [] }
};
export function overviewStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      [OV_SOURCE_DISTRICT]: emptyCollection,
      [OV_SOURCE_GREEN]: emptyCollection,
      [OV_SOURCE_WATER]: emptyCollection,
      [OV_SOURCE_ROAD]: emptyCollection,
      [OV_SOURCE_PIPES]: emptyCollection
    },
    layers: [
      {
        id: OV_LAYER_BACKGROUND,
        type: "background",
        paint: { "background-color": "#0d1626" }
      },
      {
        id: OV_LAYER_DISTRICT_FILL,
        type: "fill",
        source: OV_SOURCE_DISTRICT,
        paint: {
          "fill-color": "#12233c",
          "fill-opacity": 0.42
        }
      },
      {
        id: OV_LAYER_GREEN_FILL,
        type: "fill",
        source: OV_SOURCE_GREEN,
        paint: {
          "fill-color": "#1d4a3a",
          "fill-opacity": 0.3
        }
      },
      {
        id: OV_LAYER_GREEN_LINE,
        type: "line",
        source: OV_SOURCE_GREEN,
        paint: {
          "line-color": "#2f7d5c",
          "line-width": 0.4,
          "line-opacity": 0.35
        }
      },
      {
        id: OV_LAYER_WATER_FILL,
        type: "fill",
        source: OV_SOURCE_WATER,
        paint: {
          "fill-color": "#123f63",
          "fill-opacity": 0.55
        }
      },
      {
        id: OV_LAYER_WATER_LINE,
        type: "line",
        source: OV_SOURCE_WATER,
        paint: {
          "line-color": "#3a86bd",
          "line-width": 0.6,
          "line-opacity": 0.5
        }
      },
      {
        id: OV_LAYER_ROAD_FILL,
        type: "fill",
        source: OV_SOURCE_ROAD,
        paint: {
          "fill-color": "#1b2c45",
          "fill-opacity": 0.5
        }
      },
      {
        id: OV_LAYER_ROAD_LINE,
        type: "line",
        source: OV_SOURCE_ROAD,
        paint: {
          "line-color": "#4a6c94",
          "line-width": 0.35,
          "line-opacity": 0.42
        }
      },
      {
        id: OV_LAYER_DISTRICT_LINE,
        type: "line",
        source: OV_SOURCE_DISTRICT,
        paint: {
          "line-color": "#4d7fb0",
          "line-width": 1.2,
          "line-opacity": 0.72
        }
      },
      {
        id: OV_LAYER_PIPE_GLOW,
        type: "line",
        source: OV_SOURCE_PIPES,
        paint: {
          "line-color": PIPE_LINE_COLOR,
          "line-width": PIPE_LINE_WIDTH,
          "line-opacity": 0.22,
          "line-blur": 2.4
        }
      },
      {
        id: OV_LAYER_PIPE_LINE,
        type: "line",
        source: OV_SOURCE_PIPES,
        paint: {
          "line-color": PIPE_LINE_COLOR,
          "line-width": 1,
          "line-opacity": 0.88
        }
      }
    ]
  };
}
