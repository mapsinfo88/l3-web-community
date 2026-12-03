import { describe, expect, it } from "vitest";
import {
  isDomainRegistered,
  registerStatusDomain,
  statusCode,
  statusMetaOf
} from "../status-registry";
import { showValue } from "../display";
describe("状态词表注册表（只共享映射机制，不改各域码值）", () => {
  it("未注册域与未知码走兜底口径：显示原值、色调 info，不猜", () => {
    expect(statusMetaOf("no-such-domain", "7")).toEqual({
      label: "状态 7",
      tone: "info"
    });
    expect(statusMetaOf("no-such-domain", "")).toEqual({
      label: "状态未知",
      tone: "info"
    });
    expect(statusMetaOf("no-such-domain", null)).toEqual({
      label: "状态未知",
      tone: "info"
    });
  });
  it("注册后按码取标签，数字与字符串码等价（wire 上码值类型不统一）", () => {
    registerStatusDomain("unit-test", {
      "1": { label: "一档", tone: "warning" },
      "2": { label: "二档", tone: "success" }
    });
    expect(isDomainRegistered("unit-test")).toBe(true);
    expect(statusMetaOf("unit-test", "1")).toEqual({
      label: "一档",
      tone: "warning"
    });
    expect(statusMetaOf("unit-test", 2)).toEqual({
      label: "二档",
      tone: "success"
    });
    expect(statusMetaOf("unit-test", " 2 ")).toEqual({
      label: "二档",
      tone: "success"
    });
    expect(statusMetaOf("unit-test", "9")).toEqual({
      label: "状态 9",
      tone: "info"
    });
  });
  it("码值归一口径：空白转空串，其余 trim 后原样", () => {
    expect(statusCode(null)).toBe("");
    expect(statusCode(undefined)).toBe("");
    expect(statusCode("   ")).toBe("");
    expect(statusCode(" -4 ")).toBe("-4");
    expect(statusCode(0)).toBe("0");
  });
  it("各域码表互不串味：同码在不同域各自解释", () => {
    registerStatusDomain("unit-test-a", { "1": { label: "甲", tone: "info" } });
    registerStatusDomain("unit-test-b", {
      "1": { label: "乙", tone: "danger" }
    });
    expect(statusMetaOf("unit-test-a", "1").label).toBe("甲");
    expect(statusMetaOf("unit-test-b", "1").label).toBe("乙");
  });
  it("dispatch 三页切换后词表仍由域侧注册（真源不搬进基座）", async () => {
    const workflow = await import("@/modules/dispatch/workflow");
    const config = await import("@/modules/dispatch/config");
    expect(isDomainRegistered(workflow.DISPATCH_TASK_DOMAIN)).toBe(true);
    expect(isDomainRegistered(config.DISPATCH_ISREG_DOMAIN)).toBe(true);
    expect(statusMetaOf(workflow.DISPATCH_TASK_DOMAIN, "4")).toEqual({
      label: "已完成",
      tone: "success"
    });
    expect(statusMetaOf(config.DISPATCH_ISREG_DOMAIN, 1)).toEqual({
      label: "可派工",
      tone: "warning"
    });
    expect(statusMetaOf(config.DISPATCH_ISREG_DOMAIN, 2)).toEqual({
      label: "已派单",
      tone: "success"
    });
  });
});
describe("单元格显示口径", () => {
  it("空值统一「—」，其余原样转字符串（不加工、不前端拼造）", () => {
    expect(showValue(null)).toBe("—");
    expect(showValue(undefined)).toBe("—");
    expect(showValue("")).toBe("—");
    expect(showValue(0)).toBe("0");
    expect(showValue(false)).toBe("false");
    expect(showValue("2026-11-06 10:00:00")).toBe("2026-11-06 10:00:00");
  });
});
