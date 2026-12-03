export type TagTone = "success" | "info" | "warning" | "danger" | "primary";
export interface StatusMetaEntry {
  label: string;
  tone: TagTone;
}
export interface StatusFallback {
  emptyLabel?: string;
  unknownLabel?: "wrapped" | "unknown" | "raw";
}
const registry = new Map<string, Record<string, StatusMetaEntry>>();
const fallbacks = new Map<string, StatusFallback>();
export function registerStatusDomain(
  domain: string,
  map: Record<string, StatusMetaEntry>,
  fallback: StatusFallback = {}
): void {
  registry.set(domain, map);
  fallbacks.set(domain, fallback);
}
export function statusCode(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}
export function statusMetaOf(domain: string, value: unknown): StatusMetaEntry {
  const code = statusCode(value);
  const hit = registry.get(domain)?.[code];
  if (hit) return hit;
  const fallback = fallbacks.get(domain) ?? {};
  if (!code) {
    return { label: fallback.emptyLabel ?? "状态未知", tone: "info" };
  }
  switch (fallback.unknownLabel) {
    case "unknown":
      return { label: "状态未知", tone: "info" };
    case "raw":
      return { label: code, tone: "info" };
    default:
      return { label: `状态 ${code}`, tone: "info" };
  }
}
export function isDomainRegistered(domain: string): boolean {
  return registry.has(domain);
}
