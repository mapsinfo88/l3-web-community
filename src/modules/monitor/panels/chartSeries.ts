import type { RawSeriesPoint } from "@/api/monitor";
export interface ChartSeries {
  name: string;
  points: [number, number | null][];
}
export function toChartPoints(
  list: RawSeriesPoint[] | undefined
): [number, number | null][] {
  return (list ?? [])
    .map(point => {
      const ts = Number(point?.[0]);
      const value = point?.[1];
      return [
        ts,
        value === null || value === undefined ? null : Number(value)
      ] as [number, number | null];
    })
    .filter(point => Number.isFinite(point[0]));
}
