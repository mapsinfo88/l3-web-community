import type { CutLine } from "../analysis/sectionNetwork";
import type { Position } from "../analysis/measure";
export interface SectionCutFeature {
  type: "Feature";
  geometry:
    | {
        type: "LineString";
        coordinates: [Position, Position];
      }
    | {
        type: "Point";
        coordinates: Position;
      };
  properties: {
    role: "cut" | "anchor";
  };
}
function lineOf(from: Position, to: Position): SectionCutFeature {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates: [from, to] },
    properties: { role: "cut" }
  };
}
function anchorOf(point: Position): SectionCutFeature {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: point },
    properties: { role: "anchor" }
  };
}
export function sectionCutFeatures(
  cut: CutLine | null,
  draft: Position | null,
  cursor: Position | null
): SectionCutFeature[] {
  if (draft) {
    return cursor
      ? [lineOf(draft, cursor), anchorOf(draft)]
      : [anchorOf(draft)];
  }
  if (!cut) return [];
  return [lineOf(cut.from, cut.to), anchorOf(cut.from), anchorOf(cut.to)];
}
