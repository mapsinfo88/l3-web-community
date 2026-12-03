import { describe, expect, it } from "vitest";
import {
  planEditBlockReason,
  planEditDiff,
  planTimeRangeError,
  PLAN_EDIT_FIELDS
} from "../config";
import { normalizeDetail, type RoutingPlanDetail } from "../types";
const detail = (patch: Partial<RoutingPlanDetail> = {}): RoutingPlanDetail => ({
  ...normalizeDetail(
    {
      routingPlanId: "p-1",
      routingMan: "李明",
      routingType: "R_3",
      planBeginTimeString: "2026-11-06 08:00:00",
      planEndTimeString: "2026-11-08 18:00:00",
      routingArea: "东片区",
      routingLine: "一号线",
      dealCondition: "",
      approveReason: "",
      mapScope: ""
    },
    "p-1"
  ),
  ...patch
});
describe("行内编辑：可编辑状态闸", () => {
  it("只有草稿 / 已驳回可改（与 ACTION_META.save.statuses 同源）", () => {
    expect(planEditBlockReason("draft")).toBe("");
    expect(planEditBlockReason("rejected")).toBe("");
  });
  it("审批中 / 已通过 / 已生成任务 都给出可读原因，而不是静默置灰", () => {
    for (const status of ["pending", "approved", "generated", "unknown"]) {
      const reason = planEditBlockReason(status);
      expect(reason.length).toBeGreaterThan(0);
    }
    expect(planEditBlockReason("pending")).toContain("驳回");
    expect(planEditBlockReason("generated")).toContain("只读");
  });
});
describe("行内编辑：时间区间校验", () => {
  it("结束早于开始要拦住", () => {
    expect(
      planTimeRangeError("2026-11-08 08:00:00", "2026-11-06 08:00:00")
    ).toBe("计划结束时间不能早于开始时间");
  });
  it("同一天、任一为空都放行（老库存在只有开始时间的计划）", () => {
    expect(
      planTimeRangeError("2026-11-06 08:00:00", "2026-11-06 18:00:00")
    ).toBe("");
    expect(planTimeRangeError("", "2026-11-06 18:00:00")).toBe("");
    expect(planTimeRangeError("2026-11-06 08:00:00", "")).toBe("");
  });
});
describe("行内编辑：改了什么就只报什么", () => {
  it("没有改动时返回空数组（调用方据此不发请求）", () => {
    expect(planEditDiff(detail(), detail())).toEqual([]);
  });
  it("只改时间就只报时间，不带出没动过的字段", () => {
    const after = detail({ planBeginTimeString: "2026-11-07 08:00:00" });
    expect(planEditDiff(detail(), after)).toEqual([
      "计划开始时间：2026-11-06 08:00:00 → 2026-11-07 08:00:00"
    ]);
  });
  it("清空字段写成「（空）」而不是一个空箭头", () => {
    const after = detail({ routingArea: "" });
    expect(planEditDiff(detail(), after)).toEqual([
      "巡检区域：东片区 → （空）"
    ]);
  });
  it("只读字段（安排时间 / 审批意见）不参与 diff", () => {
    const keys = PLAN_EDIT_FIELDS.map(f => f.key);
    expect(keys).not.toContain("approveReason");
    expect(keys).not.toContain("mapScope");
    expect(keys).not.toContain("dealCondition");
  });
});
