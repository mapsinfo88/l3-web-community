import dayjs from "dayjs";
import type { HeroView } from "./types";
export const HISTORY_COLORS = ["#39d7ff", "#f2a33c", "#2fbf8f"] as const;
export interface HistoryWindow {
  startTime: string;
  endTime: string;
  start: number;
  end: number;
}
const DAY_MS = 86400000;
export function formatHistoryTime(millis: number): string {
  return dayjs(millis).format("YYYY-MM-DD HH:mm:ss");
}
export function historyWindow(anchor: number | null): HistoryWindow | null {
  if (anchor === null || !Number.isFinite(anchor)) return null;
  const start = anchor - DAY_MS;
  return {
    start,
    end: anchor,
    startTime: formatHistoryTime(start),
    endTime: formatHistoryTime(anchor)
  };
}
export type TrendCall =
  | {
      kind: "works";
      label: string;
    }
  | {
      kind: "comp";
      label: string;
      fieldName: "outWaterPress" | "outInstantFlow";
      paraIndex: 1 | 2;
    }
  | {
      kind: "press";
      label: string;
    };
export function planTrendCalls(hero: HeroView): TrendCall[] {
  switch (hero.type) {
    case "水厂":
      return [{ kind: "works", label: "出水压力,瞬时流量" }];
    case "加压站":
      return [
        {
          kind: "comp",
          label: "出水压力",
          fieldName: "outWaterPress",
          paraIndex: 1
        },
        {
          kind: "comp",
          label: "瞬时流量",
          fieldName: "outInstantFlow",
          paraIndex: 2
        }
      ];
    case "监测点":
      return [{ kind: "press", label: "压力" }];
    default:
      return [];
  }
}
export type TrendPoint = [number, number];
export interface TrendSeries {
  label: string;
  points: TrendPoint[];
}
export function parseSeries(raw: unknown): TrendPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: TrendPoint[] = [];
  for (const item of raw) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const rawTime = item[0];
    const rawValue = item[1];
    if (
      rawTime === null ||
      rawTime === undefined ||
      rawTime === "" ||
      rawValue === null ||
      rawValue === undefined ||
      rawValue === ""
    )
      continue;
    const time = Number(rawTime);
    const value = Number(rawValue);
    if (!Number.isFinite(time) || !Number.isFinite(value)) continue;
    points.push([time, value]);
  }
  return points.sort((a, b) => a[0] - b[0]);
}
export function downsample(
  points: readonly TrendPoint[],
  max = 322
): TrendPoint[] {
  if (points.length <= max || max < 2) return [...points];
  const out: TrendPoint[] = [];
  const last = points.length - 1;
  const step = last / (max - 1);
  for (let i = 0; i < max - 1; i += 1) out.push(points[Math.round(i * step)]);
  out.push(points[last]);
  return out;
}
export interface TrendLine {
  label: string;
  color: string;
  points: TrendPoint[];
  count: number;
  first: number | null;
  last: number | null;
}
export function toTrendLines(
  series: readonly TrendSeries[],
  window: HistoryWindow | null,
  width = 322,
  height = 92
): TrendLine[] {
  const globalStart =
    window?.start ??
    Math.min(...series.flatMap(item => item.points.map(point => point[0])));
  const globalEnd =
    window?.end ??
    Math.max(...series.flatMap(item => item.points.map(point => point[0])));
  const span = globalEnd - globalStart || 1;
  return series.map((item, index) => {
    const source = item.points;
    const lo = source.length ? Math.min(...source.map(point => point[1])) : 0;
    const hi = source.length ? Math.max(...source.map(point => point[1])) : 1;
    const range = hi - lo || 1;
    const drawn = downsample(source).map(
      point =>
        [
          2 + (width - 4) * ((point[0] - globalStart) / span),
          4 + (height - 14) * (1 - (point[1] - lo) / range)
        ] as TrendPoint
    );
    return {
      label: item.label,
      color: HISTORY_COLORS[index % HISTORY_COLORS.length],
      points: drawn,
      count: source.length,
      first: source.length ? source[0][0] : null,
      last: source.length ? source[source.length - 1][0] : null
    };
  });
}
export type TrendEmptyReason =
  | "guide"
  | "no-selection"
  | "no-anchor"
  | "no-history"
  | "request-failed"
  | "no-readings";
export function emptyText(reason: TrendEmptyReason, deviceName = ""): string {
  switch (reason) {
    case "no-anchor":
      return "接口返回行里没有可用的读数时刻，无法确定 24 h 窗口锚点 → 不画曲线（不编造）。窗口必须以数据时刻为准，不能用浏览器当前时间。";
    case "no-history":
      return `${deviceName ? `${deviceName} ` : "这台设备"}在现有历史端点里查不到 24 h 记录 → 不画曲线（不编造）；完整历史曲线请走页头左上「总览」菜单进「在线监测」。`;
    case "request-failed":
      return "历史端点本次请求失败，曲线不画；可重新点标签重试。其余设备与读数不受影响。";
    case "no-readings":
      return "这台设备在台账里有位置，但实时表里没有测点 → 值显「—」不显 0，历史曲线同样不画。";
    case "no-selection":
      return "点图上的常显标签切换设备；标题条可再次拉开并保留上一台。";
    default:
      return "点图上的常显标签（水厂 / 加压站 / 监测点），这里按该台设备切换 24 h 曲线；对不上历史端点就不画（不编造）。";
  }
}
export function trendSummary(
  hero: HeroView | null,
  series: readonly TrendSeries[],
  window: HistoryWindow | null
): string {
  if (!hero) return "24 小时过程曲线，尚未选择设备。";
  if (!window)
    return `${hero.type} ${hero.name}，${hero.code}，没有可用的窗口锚点，不画曲线。`;
  if (!series.length)
    return `${hero.type} ${hero.name}，${hero.code}，24 小时无匹配历史序列，不画曲线。`;
  const counts = series.map(item => `${item.points.length} 点`).join(" + ");
  return `${hero.type} ${hero.name}，${hero.code}，24 小时 ${series.length} 条序列，${counts}，${dayjs(window.start).format("MM-DD HH:mm")} 至 ${dayjs(window.end).format("MM-DD HH:mm")}；每条按自身极差归一，无单位、无阈值色。`;
}
