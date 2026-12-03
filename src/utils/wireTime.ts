import dayjs from "dayjs";
export function wireTimeToMillis(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.trunc(value) : null;
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text);
  const parsed = dayjs(text).valueOf();
  return Number.isFinite(parsed) ? parsed : null;
}
export function wireTimeToText(
  value: unknown,
  format = "YYYY-MM-DD HH:mm:ss"
): string {
  const millis = wireTimeToMillis(value);
  return millis === null ? "" : dayjs(millis).format(format);
}
