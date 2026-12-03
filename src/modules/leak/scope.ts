import {
  areaDisplay,
  buildScope,
  parseScope,
  scopeSummary,
  scopeThumb,
  type AreaDisplay,
  type ScopeLabels
} from "@/shared/gis/scope/scope";
export { hasScopeGeometry } from "@/shared/gis/scope/scope";
export type {
  AreaDisplay as LeakAreaDisplay,
  ScopeGeometry as LeakScope,
  ScopeLabels,
  ScopePoint,
  ScopeThumb as LeakScopeThumb
} from "@/shared/gis/scope/scope";
export const parseLeakScope = parseScope;
export const buildLeakScope = buildScope;
export const leakScopeSummary = scopeSummary;
export const leakScopeThumb = scopeThumb;
export function leakAreaDisplay(row: {
  leakArea?: string | null;
  leakLine?: string | null;
  mapScope?: string | null;
}): AreaDisplay {
  return areaDisplay({
    area: row.leakArea,
    line: row.leakLine,
    mapScope: row.mapScope
  });
}
export const leakScopeLabels: ScopeLabels = {
  column: "测漏区域 / 线路",
  areaKey: "测漏区域",
  lineKey: "线路点",
  thumbAria: "测漏范围缩略图",
  editTitle: "选择测漏区域 / 线路（地图）",
  readTitle: "查看测漏区域 / 线路（地图）",
  areaField: "线路区域",
  lineField: "线路点",
  areaPlaceholder: "如：杨庄片区",
  linePlaceholder: "如：1 号线 · 青春路口",
  lineColumn: "leak_Line"
} as const;
