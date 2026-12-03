import { describe, expect, it } from "vitest";
import {
  DEFAULT_REFRESH_MS,
  REFRESH_STEPS,
  shouldAutoRefresh,
  toRefreshMs
} from "../config/refresh";
const watching = {
  enabled: true,
  tab: "live" as const,
  pageActive: true,
  documentVisible: true
};
describe("在线监测自动刷新", () => {
  it("默认档位是老配置里那个从未生效的 120 秒", () => {
    expect(DEFAULT_REFRESH_MS).toBe(120000);
    expect(REFRESH_STEPS.map(s => s.ms)).toContain(DEFAULT_REFRESH_MS);
  });
  it("档位外的存储值一律回默认，不给 useIntervalFn 塞怪值", () => {
    expect(toRefreshMs(60000)).toBe(60000);
    expect(toRefreshMs(125000)).toBe(DEFAULT_REFRESH_MS);
    expect(toRefreshMs("300000")).toBe(300000);
    expect(toRefreshMs(null)).toBe(DEFAULT_REFRESH_MS);
    expect(toRefreshMs("abc")).toBe(DEFAULT_REFRESH_MS);
  });
  it("四种「不在看」各自都能停住定时器", () => {
    expect(shouldAutoRefresh(watching)).toBe(true);
    expect(shouldAutoRefresh({ ...watching, enabled: false })).toBe(false);
    expect(shouldAutoRefresh({ ...watching, tab: "history" })).toBe(false);
    expect(shouldAutoRefresh({ ...watching, pageActive: false })).toBe(false);
    expect(shouldAutoRefresh({ ...watching, documentVisible: false })).toBe(
      false
    );
  });
});
