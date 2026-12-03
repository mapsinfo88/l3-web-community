export const COVER_SUSPECT_M = 6;
export const ELEV_SUSPECT_ABS_M = 200;
export type MeasureState = "ok" | "unknown" | "suspect";
export interface Measure {
  readonly state: MeasureState;
  readonly value: number | null;
}
export const UNKNOWN: Measure = { state: "unknown", value: null };
export function toNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "number" ? raw : Number(String(raw).trim());
  return Number.isFinite(n) ? n : null;
}
function classify(
  raw: unknown,
  {
    suspectAbove
  }: {
    suspectAbove: number;
  }
): Measure {
  const n = toNumber(raw);
  if (n === null || n <= 0) return UNKNOWN;
  if (n > suspectAbove) return { state: "suspect", value: n };
  return { state: "ok", value: n };
}
export function readCover(raw: unknown): Measure {
  return classify(raw, { suspectAbove: COVER_SUSPECT_M });
}
export function readElevation(raw: unknown): Measure {
  const n = toNumber(raw);
  if (n === null || n === 0) return UNKNOWN;
  if (Math.abs(n) > ELEV_SUSPECT_ABS_M) return { state: "suspect", value: n };
  return { state: "ok", value: n };
}
export interface SectionEnd {
  readonly index: 0 | 1;
  readonly pointId: string | null;
  readonly cover: Measure;
  readonly centerCover: number | null;
  readonly elevation: Measure;
  readonly center: number | null;
  readonly crown: number | null;
  readonly invert: number | null;
  readonly ground: number | null;
}
export interface LongitudinalSection {
  readonly drawable: boolean;
  readonly lengthM: number | null;
  readonly material: string | null;
  readonly diameterMm: number | null;
  readonly ends: readonly [SectionEnd, SectionEnd];
  readonly elevationRange: readonly [number, number] | null;
  readonly warnings: readonly string[];
}
export interface SectionInput {
  readonly MATERIAL?: unknown;
  readonly D_S?: unknown;
  readonly LLENGTH?: unknown;
  readonly S_POINT?: unknown;
  readonly E_POINT?: unknown;
  readonly S_DEEP?: unknown;
  readonly E_DEEP?: unknown;
  readonly S_H?: unknown;
  readonly E_H?: unknown;
}
function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
function end(
  index: 0 | 1,
  props: SectionInput,
  radiusM: number | null
): SectionEnd {
  const cover = readCover(index === 0 ? props.S_DEEP : props.E_DEEP);
  const elevation = readElevation(index === 0 ? props.S_H : props.E_H);
  const center = elevation.state === "unknown" ? null : elevation.value;
  const crown = center === null || radiusM === null ? null : center + radiusM;
  const invert = center === null || radiusM === null ? null : center - radiusM;
  const ground =
    crown === null || cover.state === "unknown" ? null : crown + cover.value;
  return {
    index,
    pointId: text(index === 0 ? props.S_POINT : props.E_POINT),
    cover,
    centerCover:
      cover.state === "unknown" || radiusM === null
        ? null
        : cover.value + radiusM,
    elevation,
    center,
    crown,
    invert,
    ground
  };
}
export function buildLongitudinalSection(
  props: SectionInput
): LongitudinalSection {
  const diameterMm = toNumber(props.D_S);
  const radiusM =
    diameterMm === null || diameterMm <= 0 ? null : diameterMm / 2000;
  const lengthM = toNumber(props.LLENGTH);
  const positiveLength = lengthM !== null && lengthM > 0 ? lengthM : null;
  const ends = [end(0, props, radiusM), end(1, props, radiusM)] as const;
  const drawable = ends.some(item => item.center !== null);
  const okElevations = ends
    .map(item => item.elevation)
    .filter(
      (
        item
      ): item is Measure & {
        value: number;
      } => item.state === "ok"
    )
    .map(item => item.value);
  const grounds = ends
    .filter(item => item.elevation.state === "ok" && item.cover.state === "ok")
    .map(item => item.ground)
    .filter((value): value is number => value !== null);
  const axisValues = [...okElevations, ...grounds];
  const elevationRange: readonly [number, number] | null = axisValues.length
    ? [Math.min(...axisValues), Math.max(...axisValues)]
    : null;
  const warnings: string[] = [];
  const label = (index: 0 | 1) => (index === 0 ? "起点" : "终点");
  for (const item of ends) {
    if (item.elevation.state === "unknown") {
      warnings.push(`${label(item.index)}高程缺采（库里存 0），该端不画`);
    } else if (item.elevation.state === "suspect") {
      warnings.push(
        `${label(item.index)}高程 ${item.elevation.value} m 疑似单位录入错误（÷100 才落回正常区间），不参与坐标量程`
      );
    }
    if (item.cover.state === "unknown") {
      warnings.push(
        `${label(item.index)}埋深缺采（约 37% 为 0），地面线在该端断开`
      );
    } else if (item.cover.state === "suspect") {
      warnings.push(
        `${label(item.index)}埋深 ${item.cover.value} m 超过 ${COVER_SUSPECT_M} m 阈值，照原值显示但不参与坐标量程`
      );
    }
  }
  if (radiusM === null) {
    warnings.push("管径缺失或非法，只能画中心高程线，管顶/管底/地面推不出来");
  }
  if (positiveLength === null) {
    warnings.push("管长（LLENGTH）缺采，横轴按等距示意，不是实测里程");
  }
  return {
    drawable,
    lengthM: positiveLength,
    material: text(props.MATERIAL),
    diameterMm,
    ends,
    elevationRange,
    warnings
  };
}
export function stationOf(section: LongitudinalSection, index: 0 | 1): number {
  if (section.lengthM === null) return index;
  return index === 0 ? 0 : section.lengthM;
}
export type SectionSeries = "center" | "crown" | "invert" | "ground";
export function seriesOf(
  section: LongitudinalSection,
  key: SectionSeries
): ReadonlyArray<readonly [number, number | null]> {
  return section.ends.map(item => [
    stationOf(section, item.index),
    item[key]
  ]) as ReadonlyArray<readonly [number, number | null]>;
}
