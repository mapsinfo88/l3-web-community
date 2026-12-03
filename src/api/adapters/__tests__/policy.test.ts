import { afterEach, describe, expect, it, vi } from "vitest";
import {
  policyFor,
  registeredOperations,
  retryDelayFor,
  unknownOutcomeHint
} from "../policy";
import { contractOperationIds, contractOperations } from "./fixtures";
afterEach(() => vi.restoreAllMocks());
describe("按接口定义的请求策略（FE-API-07）", () => {
  it("策略登记表里的接口都必须在契约里存在", () => {
    for (const opId of registeredOperations()) {
      expect(contractOperationIds.has(opId), `${opId} 有策略但契约里没有`).toBe(
        true
      );
    }
  });
  it("契约里的写接口都已登记策略", () => {
    for (const op of contractOperations()) {
      if (op["x-l3-read-write"] !== "write") continue;
      expect(
        registeredOperations(),
        `写接口 ${op.operationId} 未登记策略`
      ).toContain(op.operationId);
    }
  });
  it("0.6.1-postmerge：M1 补入约的 8 条 system 端点策略齐全", () => {
    const writes = [
      "system.user.enable",
      "system.user.delete",
      "system.dept.delete",
      "system.menu.save",
      "system.menu.delete",
      "system.group.disable",
      "system.group.enable"
    ];
    for (const opId of writes) {
      expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
      expect(policyFor(opId).readonlyOp, opId).toBe(false);
      expect(policyFor(opId).retries, opId).toBe(0);
    }
    expect(policyFor("system.menu.get").readonlyOp).toBe(true);
  });
  it("写接口一次都不自动重试", () => {
    for (const opId of ["authBridge.doLogin", "authBridge.doLogOut"]) {
      const policy = policyFor(opId);
      expect(policy.readonlyOp, `${opId} 不能算只读`).toBe(false);
      expect(policy.retries, `${opId} 不许自动重试`).toBe(0);
    }
  });
  it("只读接口才允许受控重试", () => {
    const policy = policyFor("monnitor.selectMonitorAll");
    expect(policy.readonlyOp).toBe(true);
    expect(policy.retries).toBeGreaterThan(0);
    expect(policy.dedupe).toBe(true);
  });
  it("走引擎的流程接口超时放宽到 30s，且不自动重试", () => {
    const engineOps = [
      "leak.go2AddLeakPlan",
      "leak.go2deleteLeakPlan",
      "leak.go2SubmitLeakPlan",
      "leak.go2ApprovalLeakPlan",
      "leak.go2generateLeakTask",
      "leak.go2LeakTaskAllot",
      "equip.go2AddEquipPlan",
      "equip.go2deleteEquipPlan",
      "equip.go2SubmitEquipPlan",
      "equip.go2ApprovalEquipPlan",
      "equip.go2generateEquipTask",
      "equip.go2EquipTaskAllot",
      "routing.go2AddRoutingPlan",
      "routing.go2deleteRoutingPlan",
      "routing.go2SubmitRoutingPlan",
      "routing.go2ApprovalRoutingPlan",
      "routing.go2generateRoutingTask",
      "routing.go2RoutingTaskAssign",
      "routing.updateAppRoutingTaskById"
    ];
    for (const opId of engineOps) {
      const policy = policyFor(opId);
      expect(
        policy.timeoutMs,
        `${opId} 要给引擎调用留时间`
      ).toBeGreaterThanOrEqual(30000);
      expect(policy.retries, `${opId} 不许自动重试`).toBe(0);
    }
    expect(policyFor("routing.saveRoutingXys").timeoutMs).toBe(20000);
  });
  it("待办列表按只读处理（POST 但幂等），且已登记不留告警", () => {
    const policy = policyFor("routing.getMobileTasks_xj");
    expect(policy.readonlyOp).toBe(true);
    expect(registeredOperations()).toContain("routing.getMobileTasks_xj");
  });
  it("调度受理族写接口全部禁止自动重试", () => {
    const writeOps = contractOperations()
      .filter(
        op =>
          op.operationId.startsWith("dispatch.") &&
          op["x-l3-read-write"] === "write"
      )
      .map(op => op.operationId);
    expect(writeOps.length).toBe(8);
    for (const opId of writeOps) {
      const policy = policyFor(opId);
      expect(policy.readonlyOp, `${opId} 不能算只读`).toBe(false);
      expect(policy.retries, `${opId} 不许自动重试`).toBe(0);
    }
  });
  it("work* 六类任务单策略齐全且不自动重试", () => {
    const workOps = contractOperations().filter(op =>
      /^work(Leak|Equip|Repair|IllRunWater|Location|WaterSupply)\./.test(
        op.operationId
      )
    );
    expect(workOps.length).toBe(36);
    for (const op of workOps) {
      const policy = policyFor(op.operationId);
      const isSubmit = op.operationId.split(".")[1].startsWith("submit");
      expect(policy.readonlyOp, `${op.operationId} 不能算只读`).toBe(false);
      expect(policy.retries, `${op.operationId} 不许自动重试`).toBe(0);
      expect(policy.timeoutMs, `${op.operationId} 超时档`).toBe(
        isSubmit ? 20000 : 30000
      );
    }
  });
  it("月报 xls 导出不重试、不合并，避免两个下载互相吃掉", () => {
    for (const opId of [
      "dispatch.report.repairDownload",
      "dispatch.report.stopWaterDownload"
    ]) {
      const policy = policyFor(opId);
      expect(policy.readonlyOp).toBe(true);
      expect(policy.retries, `${opId} 整份 xls 不重传`).toBe(0);
      expect(policy.dedupe, `${opId} 并发下载各走各的`).toBe(false);
    }
  });
  it("未登记的接口回落到只读默认值并在开发环境告警", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const policy = policyFor("not.registeredYet");
    expect(policy.readonlyOp).toBe(true);
    if (import.meta.env.DEV) expect(warn).toHaveBeenCalledTimes(1);
    else expect(warn).not.toHaveBeenCalled();
  });
  it("结果未知的提示语：写操作禁止直接重复提交", () => {
    expect(unknownOutcomeHint("authBridge.doLogin")).toContain(
      "不要直接重复提交"
    );
    expect(unknownOutcomeHint("authBridge.doLogOut")).toContain(
      "先查询业务状态"
    );
    expect(unknownOutcomeHint("monnitor.selectMonitorAll")).toContain("重试");
  });
  it("退避时间按次数线性放大", () => {
    const policy = policyFor("monnitor.selectWaterCellByCode");
    expect(retryDelayFor(policy, 0)).toBe(policy.retryDelayMs);
    expect(retryDelayFor(policy, 1)).toBe(policy.retryDelayMs * 2);
  });
  it("每条策略的超时都在 1s 到 60s 之间", () => {
    for (const opId of registeredOperations()) {
      const { timeoutMs } = policyFor(opId);
      expect(timeoutMs).toBeGreaterThan(1000);
      expect(timeoutMs).toBeLessThan(60000);
    }
  });
});
