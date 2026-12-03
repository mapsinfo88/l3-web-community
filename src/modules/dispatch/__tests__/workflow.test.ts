import { describe, expect, it } from "vitest";
import {
  ACTION_META,
  availableActions,
  canClose,
  closeBlockedReason,
  stageOf,
  stageProgress,
  stageState,
  statusLabel,
  statusTagType,
  STAGE_ORDER,
  WORK_ACTION_KEYS,
  type WorkActionKey
} from "../workflow";
describe("调度工单状态标签（与巡检/测漏 el-tag 规范一致）", () => {
  it("八码词表照老 TASKSTATUS 字典", () => {
    expect(statusLabel("-4")).toBe("未完成");
    expect(statusLabel("-1")).toBe("已拒单");
    expect(statusLabel("0")).toBe("未分配");
    expect(statusLabel("1")).toBe("未执行");
    expect(statusLabel("2")).toBe("已接单");
    expect(statusLabel("3")).toBe("已执行");
    expect(statusLabel("4")).toBe("已完成");
    expect(statusLabel("5")).toBe("已确认");
  });
  it("数字与字符串码等价，空值不猜", () => {
    expect(statusLabel(4)).toBe("已完成");
    expect(statusLabel(null)).toBe("状态未知");
    expect(statusLabel("99")).toBe("状态 99");
    expect(statusTagType("99")).toBe("info");
  });
  it("标签色：未完成/拒单 danger，已完成/已确认 success，执行中 primary", () => {
    expect(statusTagType("-4")).toBe("danger");
    expect(statusTagType("-1")).toBe("danger");
    expect(statusTagType("1")).toBe("warning");
    expect(statusTagType("2")).toBe("primary");
    expect(statusTagType("3")).toBe("primary");
    expect(statusTagType("4")).toBe("success");
    expect(statusTagType("5")).toBe("success");
  });
});
describe("只读进度四段：已派单 → 执行中 → 现场完结 → 调度完工", () => {
  it("阶段顺序固定且是四段（不再是三阶段动作模型）", () => {
    expect(STAGE_ORDER).toEqual([
      "assigned",
      "executing",
      "siteDone",
      "closed"
    ]);
  });
  it("已派单：0 未分配 / 1 未执行", () => {
    expect(stageProgress("0")).toBe(0);
    expect(stageProgress("1")).toBe(0);
    expect(stageOf("1")).toBe("assigned");
    expect(stageState("1", "assigned")).toBe("active");
    expect(stageState("1", "executing")).toBe("pending");
    expect(stageState("1", "closed")).toBe("pending");
  });
  it("执行中：2 已接单 / 3 已执行由手机端产生", () => {
    expect(stageProgress("2")).toBe(1);
    expect(stageProgress("3")).toBe(1);
    expect(stageOf("3")).toBe("executing");
    expect(stageState("3", "assigned")).toBe("done");
    expect(stageState("3", "executing")).toBe("active");
    expect(stageState("3", "siteDone")).toBe("pending");
  });
  it("现场完结：4 已完成（决策 26：独立存在）", () => {
    expect(stageProgress("4")).toBe(2);
    expect(stageOf("4")).toBe("siteDone");
    expect(stageState("4", "assigned")).toBe("done");
    expect(stageState("4", "executing")).toBe("done");
    expect(stageState("4", "siteDone")).toBe("active");
    expect(stageState("4", "closed")).toBe("pending");
  });
  it("5 已确认四段全 done；-1 已拒单为终止态", () => {
    expect(stageProgress("5")).toBe(STAGE_ORDER.length);
    expect(stageState("5", "closed")).toBe("done");
    expect(stageProgress("-1")).toBe(-1);
    expect(stageState("-1", "assigned")).toBe("blocked");
  });
  it("-4 未完成任务停在执行中段且该段标 blocked", () => {
    expect(stageProgress("-4")).toBe(1);
    expect(stageState("-4", "executing")).toBe("blocked");
    expect(stageState("-4", "siteDone")).toBe("pending");
  });
});
describe("PC 动作收敛（决策 27/30）与完工守卫", () => {
  it("动作表只剩 make / close / detail，不含 start / complete / refuse", () => {
    expect(WORK_ACTION_KEYS.sort()).toEqual(
      (["make", "close", "detail"] as WorkActionKey[]).sort()
    );
    expect(ACTION_META).not.toHaveProperty("start");
    expect(ACTION_META).not.toHaveProperty("complete");
    expect(ACTION_META).not.toHaveProperty("refuse");
    expect(ACTION_META.close.label).toBe("完工/结单");
  });
  it("1 未执行：PC 只可详情，不得拒单/开工（均为手机端动作）", () => {
    expect(availableActions("1")).toEqual(["detail"]);
    expect(availableActions("1")).not.toContain("start");
    expect(availableActions("1")).not.toContain("refuse");
  });
  it("2/3 执行中：PC 只可详情，不得把手机端提交的状态 3 吞成 4", () => {
    expect(availableActions("2")).toEqual(["detail"]);
    expect(availableActions("3")).toEqual(["detail"]);
    expect(availableActions("3")).not.toContain("complete");
  });
  it("4 已现场完结：唯一可完工/结单的状态", () => {
    expect(availableActions("4").sort()).toEqual(
      (["close", "detail"] as WorkActionKey[]).sort()
    );
  });
  it("5 / -1 / 0 / -4 只可详情", () => {
    for (const code of ["5", "-1", "0", "-4"]) {
      expect(availableActions(code)).toEqual(["detail"]);
    }
  });
  it("未现场完结不得完工：canClose 仅对 4 为真（决策 26 后保留）", () => {
    for (const code of ["-4", "-1", "0", "1", "2", "3", "5", "99", ""]) {
      expect(canClose(code), `code=${code}`).toBe(false);
    }
    expect(canClose("4")).toBe(true);
    expect(canClose(4)).toBe(true);
  });
  it("拒绝文案统一且指向「现场完结」", () => {
    expect(closeBlockedReason("-4")).toContain("任务未完成");
    expect(closeBlockedReason("2")).toContain("尚未现场完结");
    expect(closeBlockedReason("5")).toContain("已完工");
    expect(closeBlockedReason("4")).toContain("不允许");
  });
  it("make 不在状态派生动作里（派工入口属事件工作台）", () => {
    for (const code of ["-4", "0", "1", "2", "3", "4", "5"]) {
      expect(availableActions(code)).not.toContain("make");
    }
    expect(ACTION_META.make.statuses).toEqual([]);
  });
});
