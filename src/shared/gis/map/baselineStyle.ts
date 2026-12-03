import type { StyleSpecification } from "maplibre-gl";
import {
  DEVICE_COLOR,
  DEVICE_RADIUS,
  PIPE_LINE_COLOR,
  PIPE_LINE_WIDTH
} from "../layers/classifyPaint";
import { BASEMAP_FONT } from "./basemapStyle";
export const SOURCE_DISTRICT = "district";
export const SOURCE_PIPES = "pipes";
export const SOURCE_POINTS = "points";
export const SOURCE_DEVICES = "devices";
export const SOURCE_HIGHLIGHT = "highlight";
export const SOURCE_MEASURE = "measure";
export const SOURCE_ANALYSIS = "analysis";
export const SOURCE_ROAD = "road-query";
export const SOURCE_FLASH = "flash";
export const SOURCE_SCOPE = "scope-draw";
export const SOURCE_SECTION_CUT = "section-cut";
export const LAYER_DISTRICT_FILL = "district-fill";
export const LAYER_DISTRICT_OUTLINE = "district-outline";
export const LAYER_PIPES = "pipes-line";
export const LAYER_POINTS_ICON = "points-icon";
export const LAYER_DEVICES = "devices-circle";
export const LAYER_HIGHLIGHT = "highlight-line";
export const LAYER_HIGHLIGHT_POINT = "highlight-point";
export const LAYER_MEASURE_LINE = "measure-line";
export const LAYER_MEASURE_POINT = "measure-point";
export const LAYER_ANALYSIS_LINE = "analysis-line";
export const LAYER_ANALYSIS_POINT = "analysis-point";
export const LAYER_SELECTED_LINE = "selected-halo-line";
export const LAYER_SELECTED_POINT = "selected-halo-point";
export const LAYER_ROAD_LINE = "road-query-line";
export const LAYER_ROAD_POINT = "road-query-point";
export const LAYER_FLASH_LINE = "flash-line";
export const LAYER_FLASH_POINT = "flash-point";
export const LAYER_SCOPE_FILL = "scope-fill";
export const LAYER_SCOPE_LINE = "scope-line";
export const LAYER_SCOPE_POINT = "scope-point";
export const LAYER_SECTION_CUT_LINE = "section-cut-line";
export const LAYER_SECTION_CUT_POINT = "section-cut-point";
export const HIT_LAYERS = [
  LAYER_PIPES,
  LAYER_POINTS_ICON,
  LAYER_DEVICES
] as const;
export const TOPO_HIT_LAYERS = [LAYER_PIPES, LAYER_POINTS_ICON] as const;
const emptyCollection = {
  type: "geojson" as const,
  data: { type: "FeatureCollection" as const, features: [] }
};
export interface BaselineStyleOptions {
  fontUrl?: string;
}
export function baselineStyle(
  options: BaselineStyleOptions = {}
): StyleSpecification {
  return {
    version: 8,
    ...(options.fontUrl
      ? { "font-faces": { [BASEMAP_FONT]: options.fontUrl } }
      : {}),
    sources: {
      [SOURCE_DISTRICT]: emptyCollection,
      [SOURCE_PIPES]: emptyCollection,
      [SOURCE_POINTS]: emptyCollection,
      [SOURCE_DEVICES]: emptyCollection,
      [SOURCE_HIGHLIGHT]: emptyCollection,
      [SOURCE_MEASURE]: emptyCollection,
      [SOURCE_ANALYSIS]: emptyCollection,
      [SOURCE_ROAD]: emptyCollection,
      [SOURCE_FLASH]: emptyCollection,
      [SOURCE_SCOPE]: emptyCollection,
      [SOURCE_SECTION_CUT]: emptyCollection
    },
    layers: [
      {
        id: "canvas",
        type: "background",
        paint: { "background-color": "#0b1020" }
      },
      {
        id: LAYER_DISTRICT_FILL,
        type: "fill",
        source: SOURCE_DISTRICT,
        paint: {
          "fill-color": [
            "match",
            ["coalesce", ["get", "NAME"], ""],
            "石景山区",
            "#16203a",
            "#111828"
          ],
          "fill-opacity": 0.9
        }
      },
      {
        id: LAYER_DISTRICT_OUTLINE,
        type: "line",
        source: SOURCE_DISTRICT,
        paint: {
          "line-color": [
            "match",
            ["coalesce", ["get", "NAME"], ""],
            "石景山区",
            "#5d8bd8",
            "#2c3a5c"
          ],
          "line-width": [
            "case",
            ["==", ["coalesce", ["get", "NAME"], ""], "石景山区"],
            1.6,
            0.8
          ]
        }
      },
      {
        id: LAYER_PIPES,
        type: "line",
        source: SOURCE_PIPES,
        paint: {
          "line-color": PIPE_LINE_COLOR,
          "line-width": PIPE_LINE_WIDTH,
          "line-opacity": 0.92
        }
      },
      {
        id: LAYER_DEVICES,
        type: "circle",
        source: SOURCE_DEVICES,
        paint: {
          "circle-color": DEVICE_COLOR,
          "circle-radius": DEVICE_RADIUS,
          "circle-stroke-color": "#0b1020",
          "circle-stroke-width": 1.2,
          "circle-opacity": 0.95
        }
      },
      {
        id: LAYER_HIGHLIGHT,
        type: "line",
        source: SOURCE_HIGHLIGHT,
        filter: ["!=", ["geometry-type"], "Point"],
        paint: {
          "line-color": "#ffd166",
          "line-width": 5,
          "line-opacity": 0.9
        }
      },
      {
        id: LAYER_HIGHLIGHT_POINT,
        type: "circle",
        source: SOURCE_HIGHLIGHT,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": "#ffd166",
          "circle-radius": 9,
          "circle-opacity": 0.45,
          "circle-stroke-color": "#ffd166",
          "circle-stroke-width": 1.5
        }
      },
      {
        id: LAYER_ROAD_LINE,
        type: "line",
        source: SOURCE_ROAD,
        filter: ["!=", ["geometry-type"], "Point"],
        paint: {
          "line-color": "#ff2f4f",
          "line-width": 6.5,
          "line-opacity": 1
        }
      },
      {
        id: LAYER_ROAD_POINT,
        type: "circle",
        source: SOURCE_ROAD,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": "#ff2f4f",
          "circle-radius": 5,
          "circle-opacity": 0.6,
          "circle-stroke-color": "#2a0d13",
          "circle-stroke-width": 1.2
        }
      },
      {
        id: LAYER_SCOPE_FILL,
        type: "fill",
        source: SOURCE_SCOPE,
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: {
          "fill-color": "#2ec9a8",
          "fill-opacity": 0.16
        }
      },
      {
        id: LAYER_SCOPE_LINE,
        type: "line",
        source: SOURCE_SCOPE,
        paint: {
          "line-color": "#2ec9a8",
          "line-width": 2.5,
          "line-dasharray": [3, 2]
        }
      },
      {
        id: LAYER_SCOPE_POINT,
        type: "circle",
        source: SOURCE_SCOPE,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": "#2ec9a8",
          "circle-radius": 4,
          "circle-stroke-color": "#0b1020",
          "circle-stroke-width": 1.5
        }
      },
      {
        id: LAYER_SECTION_CUT_LINE,
        type: "line",
        source: SOURCE_SECTION_CUT,
        paint: {
          "line-color": "#ff5fd2",
          "line-width": 3,
          "line-opacity": 0.95
        }
      },
      {
        id: LAYER_SECTION_CUT_POINT,
        type: "circle",
        source: SOURCE_SECTION_CUT,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": "#ff5fd2",
          "circle-radius": 5,
          "circle-stroke-color": "#0b1020",
          "circle-stroke-width": 1.5
        }
      },
      {
        id: LAYER_MEASURE_LINE,
        type: "line",
        source: SOURCE_MEASURE,
        paint: {
          "line-color": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "subject",
            "#7de3c0",
            "#4d7fff"
          ],
          "line-width": 3,
          "line-opacity": 0.95,
          "line-dasharray": [2, 1]
        }
      },
      {
        id: LAYER_MEASURE_POINT,
        type: "circle",
        source: SOURCE_MEASURE,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": "#ffd166",
          "circle-radius": 5,
          "circle-stroke-color": "#0b1020",
          "circle-stroke-width": 1
        }
      },
      {
        id: LAYER_SELECTED_LINE,
        type: "line",
        source: SOURCE_ANALYSIS,
        filter: [
          "all",
          ["!=", ["geometry-type"], "Point"],
          ["==", ["coalesce", ["get", "selected"], 0], 1]
        ],
        paint: {
          "line-color": "#ffffff",
          "line-width": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "burst",
            13,
            "path",
            11,
            9
          ],
          "line-opacity": 0.42
        }
      },
      {
        id: LAYER_SELECTED_POINT,
        type: "circle",
        source: SOURCE_ANALYSIS,
        filter: [
          "all",
          ["==", ["geometry-type"], "Point"],
          ["==", ["coalesce", ["get", "selected"], 0], 1]
        ],
        paint: {
          "circle-color": "#ffffff",
          "circle-radius": 14,
          "circle-opacity": 0.34
        }
      },
      {
        id: LAYER_ANALYSIS_LINE,
        type: "line",
        source: SOURCE_ANALYSIS,
        filter: ["!=", ["geometry-type"], "Point"],
        paint: {
          "line-color": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "burst",
            "#ff5a5f",
            "affected",
            "#ff9f43",
            "cover-bad",
            "#ff9f43",
            "cover-scope",
            "#ffd166",
            "buffer-hit",
            "#4dd0e1",
            "buffer-source",
            "#ff5a5f",
            "batch-base",
            "#ff5a5f",
            "batch-bad",
            "#ff9f43",
            "region-bad",
            "#ff9f43",
            "region-scope",
            "#ffd166",
            "demolition-scope",
            "#ffd166",
            "demolition-pipe",
            "#4dd0e1",
            "fire-pipe",
            "#4dd0e1",
            "path",
            "#ff5a5f",
            "#4d7fff"
          ],
          "line-width": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "burst",
            7,
            "affected",
            3.6,
            "cover-bad",
            3.2,
            "cover-scope",
            1.6,
            "buffer-hit",
            2.4,
            "buffer-source",
            3,
            "batch-base",
            4.4,
            "batch-bad",
            3.2,
            "region-bad",
            3.2,
            "region-scope",
            1.6,
            "demolition-scope",
            1.6,
            "demolition-pipe",
            2.4,
            "fire-pipe",
            2.4,
            "path",
            5,
            2.8
          ],
          "line-opacity": 0.95
        }
      },
      {
        id: LAYER_ANALYSIS_POINT,
        type: "circle",
        source: SOURCE_ANALYSIS,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "boundary",
            "#ffd166",
            "closed",
            "#c9a227",
            "ineffective",
            "#8b93a7",
            "source",
            "#4dd0e1",
            "far",
            "#ff9f43",
            "buffer-hit",
            "#4dd0e1",
            "buffer-source",
            "#ff5a5f",
            "path-start",
            "#35d07f",
            "path-end",
            "#b06ef2",
            "fire-hydrant",
            "#4dd0e1",
            "demolition-point",
            "#4dd0e1",
            "fire-center",
            "#ff5a5f",
            "#4d7fff"
          ],
          "circle-radius": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "boundary",
            8,
            "closed",
            6,
            "ineffective",
            5,
            "buffer-hit",
            5,
            "demolition-point",
            5,
            "path-start",
            9,
            "path-end",
            9,
            "fire-center",
            9,
            6
          ],
          "circle-opacity": [
            "match",
            ["coalesce", ["get", "role"], ""],
            "closed",
            0.45,
            "ineffective",
            0.55,
            0.95
          ],
          "circle-stroke-color": "#0b1020",
          "circle-stroke-width": 1.2
        }
      },
      {
        id: LAYER_FLASH_LINE,
        type: "line",
        source: SOURCE_FLASH,
        filter: ["!=", ["geometry-type"], "Point"],
        paint: {
          "line-color": "#ffffff",
          "line-width": 2,
          "line-opacity": 0
        }
      },
      {
        id: LAYER_FLASH_POINT,
        type: "circle",
        source: SOURCE_FLASH,
        filter: ["==", ["geometry-type"], "Point"],
        paint: {
          "circle-color": "rgba(255, 255, 255, 0.18)",
          "circle-radius": 10,
          "circle-opacity": 0,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 4
        }
      }
    ]
  };
}
