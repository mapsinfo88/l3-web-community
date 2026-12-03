import type {
  ExpressionSpecification,
  LayerSpecification,
  SymbolLayerSpecification
} from "maplibre-gl";
import type { BasemapLayerEntry } from "@/shared/gis/layers/basemapTypes";
export const BASEMAP_FONT = "L3MapLabel";
export const BASEMAP_FONT_FILE = "gis/fonts/arimo.ttf";
interface BasemapPaint {
  readonly line?: {
    color: string;
    width: number | ExpressionSpecification;
    opacity?: number;
    dash?: number[];
  };
  readonly fill?: {
    color: string;
    opacity: number;
  };
  readonly circle?: {
    color: string;
    radius: number;
    stroke?: string;
  };
  readonly label?: LabelPaint;
}
interface LabelPaint {
  readonly field: ExpressionSpecification;
  readonly placement: "line" | "point";
  readonly minzoom: number;
  readonly size: [number, number, number, number];
  readonly color: string;
  readonly halo: string;
  readonly maxAngle?: number;
  readonly spacing?: number;
  readonly offset?: readonly [number, number];
  readonly anchor?: "center" | "top" | "bottom" | "left" | "right";
}
const GENERIC_ROAD_NAMES = [
  "内部路",
  "支路",
  "次干路",
  "乡村路",
  "立交桥",
  "主干路",
  "环路",
  "高速",
  "快速路"
];
const ROAD_LABEL_FIELD: ExpressionSpecification = [
  "case",
  ["!=", ["coalesce", ["get", "NAME"], ""], ""],
  ["get", "NAME"],
  ["in", ["coalesce", ["get", "RNAME"], ""], ["literal", GENERIC_ROAD_NAMES]],
  "",
  ["coalesce", ["get", "RNAME"], ""]
];
const POI_LABEL_FIELD: ExpressionSpecification = [
  "coalesce",
  ["get", "UNITNAME"],
  ["get", "ADDR"],
  ""
];
const PAINT: Record<string, BasemapPaint> = {
  road: {
    line: {
      color: "#3a4a6b",
      width: ["interpolate", ["linear"], ["zoom"], 12, 1, 16, 2, 20, 4.5],
      opacity: 0.9
    },
    label: {
      field: ROAD_LABEL_FIELD,
      placement: "line",
      minzoom: 15,
      size: [15, 10, 20, 13],
      color: "#9db0d4",
      halo: "#0b1020",
      maxAngle: 0.52,
      spacing: 260
    }
  },
  railway: {
    line: { color: "#57506e", width: 1.2, opacity: 0.9, dash: [3, 2] }
  },
  water: {
    line: { color: "#2a6d95", width: 1.2, opacity: 0.95 },
    fill: { color: "#14405c", opacity: 0.8 }
  },
  green: { fill: { color: "#1b3a2a", opacity: 0.75 } },
  poi: {
    circle: { color: "#4a5f85", radius: 2.6, stroke: "#0b1020" },
    label: {
      field: POI_LABEL_FIELD,
      placement: "point",
      minzoom: 16,
      size: [16, 10, 20, 13],
      color: "#8095bb",
      halo: "#0b1020",
      offset: [0, 0.35],
      anchor: "top"
    }
  },
  "pilot-resl": { line: { color: "#46527a", width: 0.8, opacity: 0.8 } },
  "pilot-resr": {
    line: { color: "#3d4a68", width: 0.6, opacity: 0.7 },
    fill: { color: "#1e2840", opacity: 0.7 }
  },
  "pilot-tral": { line: { color: "#4f5a7a", width: 1, opacity: 0.85 } },
  "pilot-vegr": { fill: { color: "#1b3a2a", opacity: 0.7 } }
};
const OUTLINE: Record<string, string> = {
  water: "#2a6d95",
  green: "#2b5a3d",
  "pilot-resr": "#33405e",
  "pilot-vegr": "#2b5a3d"
};
const AREA_TYPES = ["Polygon", "MultiPolygon"];
const LINE_TYPES = ["LineString", "MultiLineString"];
export function basemapLayersFor(
  entry: BasemapLayerEntry
): LayerSpecification[] {
  const paint = PAINT[entry.id];
  if (!paint) return [];
  const source = `basemap-${entry.id}`;
  const types = new Set(entry.geometryTypes);
  const layers: LayerSpecification[] = [];
  if (paint.fill && AREA_TYPES.some(type => types.has(type))) {
    layers.push({
      id: `${source}-fill`,
      type: "fill",
      source,
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "fill-color": paint.fill.color,
        "fill-opacity": paint.fill.opacity,
        ...(OUTLINE[entry.id]
          ? { "fill-outline-color": OUTLINE[entry.id] }
          : {})
      }
    });
  }
  if (paint.line && LINE_TYPES.some(type => types.has(type))) {
    layers.push({
      id: `${source}-line`,
      type: "line",
      source,
      filter: ["==", ["geometry-type"], "LineString"],
      paint: {
        "line-color": paint.line.color,
        "line-width": paint.line.width,
        "line-opacity": paint.line.opacity ?? 1,
        ...(paint.line.dash ? { "line-dasharray": paint.line.dash } : {})
      }
    });
  }
  if (paint.circle && types.has("Point")) {
    layers.push({
      id: `${source}-point`,
      type: "circle",
      source,
      minzoom: entry.minzoom,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-color": paint.circle.color,
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          15,
          paint.circle.radius * 0.8,
          20,
          paint.circle.radius * 1.6
        ],
        ...(paint.circle.stroke
          ? {
              "circle-stroke-color": paint.circle.stroke,
              "circle-stroke-width": 1
            }
          : {})
      }
    });
  }
  return layers;
}
export function basemapLabelLayersFor(
  entry: BasemapLayerEntry
): SymbolLayerSpecification[] {
  const label = PAINT[entry.id]?.label;
  if (!label) return [];
  const source = `basemap-${entry.id}`;
  return [
    {
      id: `${source}-label`,
      type: "symbol",
      source,
      minzoom: label.minzoom,
      layout: {
        "text-field": label.field,
        "text-font": [BASEMAP_FONT],
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          label.size[0],
          label.size[1],
          label.size[2],
          label.size[3]
        ],
        ...(label.placement === "line"
          ? {
              "symbol-placement": "line" as const,
              "symbol-spacing": label.spacing ?? 250,
              "text-max-angle": label.maxAngle ?? 0.5,
              "text-rotation-alignment": "map" as const,
              "text-pitch-alignment": "map" as const
            }
          : {
              "symbol-placement": "point" as const,
              "text-anchor": label.anchor ?? "center",
              ...(label.offset
                ? { "text-offset": label.offset as [number, number] }
                : {})
            }),
        "text-allow-overlap": false,
        "text-ignore-placement": false,
        "text-padding": 3,
        ...(label.placement === "point" ? { "text-optional": true } : {})
      },
      paint: {
        "text-color": label.color,
        "text-halo-color": label.halo,
        "text-halo-width": 1.4,
        "text-halo-blur": 0.4
      }
    }
  ];
}
