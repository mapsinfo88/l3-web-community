export const REFRESH_STEPS = [
  { label: "30 秒", ms: 30000 },
  { label: "1 分钟", ms: 60000 },
  { label: "2 分钟", ms: 120000 },
  { label: "5 分钟", ms: 300000 }
] as const;
export const DEFAULT_REFRESH_MS = REFRESH_STEPS[2].ms;
export function toRefreshMs(stored: unknown): number {
  const ms = Number(stored);
  return REFRESH_STEPS.some(step => step.ms === ms) ? ms : DEFAULT_REFRESH_MS;
}
export function shouldAutoRefresh(state: {
  enabled: boolean;
  tab: "live" | "history";
  pageActive: boolean;
  documentVisible: boolean;
}): boolean {
  return (
    state.enabled &&
    state.tab === "live" &&
    state.pageActive &&
    state.documentVisible
  );
}
