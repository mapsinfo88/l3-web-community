import { describe, expect, it } from "vitest";
import {
  ASSIGN_META,
  SUMMARY_META,
  SUMMARY_TO_CODE,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
  canAssign,
  isAssigned,
  routingManText,
  shortId,
  statusMeta,
  statusTagType,
  statusText,
  taskCodeText,
  taskProgress
} from "../status";
import {
  ROUTING_TASK_FILTER_CODES,
  ROUTING_TASK_SUMMARY_KEYS,
  emptyTaskSummary,
  normalizePage,
  normalizePlanTasks,
  normalizeTaskRow,
  normalizeTaskSummary,
  routingTypeLabel,
  summaryChips,
  toAssignPayload
} from "../types";
describe("routing task status machine", () => {
  it("字典 8 个码齐全，顺序为正常流在前、异常流在后", () => {
    expect(TASK_STATUS_ORDER).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "-1",
      "-4"
    ]);
    for (const code of TASK_STATUS_ORDER) {
      expect(TASK_STATUS_META[code].code).toBe(code);
    }
  });
  it("未分配/未执行/已接单/已拒单/未完成 可派工；已执行及之后只读", () => {
    for (const code of ["0", "1", "2", "-1", "-4"]) {
      expect(canAssign(code)).toBe(true);
    }
    for (const code of ["3", "4", "5"]) {
      expect(canAssign(code)).toBe(false);
    }
  });
  it("未知码不可派工（宁可点不动，也不要对着脏数据派工）", () => {
    expect(canAssign("99")).toBe(false);
    expect(canAssign(null)).toBe(false);
    expect(canAssign(undefined)).toBe(false);
  });
  it("已分配的任务单不允许二次分配（Is_Send=1 或已有巡检人）", () => {
    expect(isAssigned({ isSend: 1 })).toBe(true);
    expect(isAssigned({ isSend: "1" })).toBe(true);
    expect(isAssigned({ routingMan: "u-1" })).toBe(true);
    expect(isAssigned({ isSend: 0, routingMan: "" })).toBe(false);
    expect(isAssigned({})).toBe(false);
    expect(canAssign("1", true)).toBe(false);
    expect(canAssign("1", false)).toBe(true);
  });
  it("状态文案优先用后端字典值，后端没给才用前端 meta", () => {
    expect(statusText("0", "未分配")).toBe("未分配");
    expect(statusText("0", "字典改过的文案")).toBe("字典改过的文案");
    expect(statusText("0", null)).toBe("未分配");
    expect(statusText("0", "   ")).toBe("未分配");
  });
  it("码不在字典内时显示「未知(<码>)」而不是空白", () => {
    expect(statusMeta("99").label).toBe("状态未知");
    expect(statusText("99", "未知(99)")).toBe("未知(99)");
  });
  it("负数码按 string 处理，不会被转成数字丢掉负号", () => {
    expect(statusMeta("-4").label).toBe("未完成");
    expect(statusTagType("-4")).toBe("danger");
    expect(canAssign("-4")).toBe(true);
  });
  it("el-tag 颜色只由码决定，与后端中文无关", () => {
    expect(statusTagType("0")).toBe("info");
    expect(statusTagType("1")).toBe("warning");
    expect(statusTagType("3")).toBe("primary");
    expect(statusTagType("4")).toBe("success");
    expect(statusTagType("-1")).toBe("danger");
  });
});
describe("routing task 行装饰", () => {
  it("完成率原样返回库里的百分号串", () => {
    expect(taskProgress({ finishRatie: "100%" })).toBe("100%");
    expect(taskProgress({ finishRatie: "76.14%" })).toBe("76.14%");
  });
  it("没有完成率显示「—」而不是 0%（未派工 ≠ 完成 0%）", () => {
    expect(taskProgress({ finishRatie: null })).toBe("—");
    expect(taskProgress({})).toBe("—");
    expect(taskProgress({ finishRatie: "   " })).toBe("—");
  });
  it("任务编号未派工时显示「未派工」占位", () => {
    expect(taskCodeText({ code: "XJ20261105140012345" })).toBe(
      "XJ20261105140012345"
    );
    expect(taskCodeText({ code: null })).toBe("未派工");
    expect(taskCodeText({})).toBe("未派工");
  });
  it("巡检人优先显示姓名；只有 ID 时显示短 ID；都没有显示未分配", () => {
    expect(
      routingManText({ routingManName: "高嵩", routingMan: "bde208d4-xx" })
    ).toBe("高嵩");
    expect(
      routingManText({ routingManName: null, routingMan: "bde208d4-xxxx" })
    ).toBe("bde208d4");
    expect(routingManText({ routingManName: null, routingMan: null })).toBe(
      "未分配"
    );
  });
  it("主键短显示：UUID 全串在表格里没法看", () => {
    expect(shortId("00dbd980-0169-4b9a-88b2-9db82c365efa")).toBe("00dbd980");
    expect(shortId("abc", 8)).toBe("abc");
    expect(shortId(null)).toBe("—");
  });
  it("巡检类型复用计划侧的口径（R_3 = 3 天巡检）", () => {
    expect(routingTypeLabel("R_3")).toBe("3 天巡检");
    expect(routingTypeLabel("R_9")).toBe("R_9");
    expect(routingTypeLabel(null)).toBe("—");
  });
});
describe("routing task 归一化", () => {
  it("行里的 taskEndTime 必须保留 null（未结单的判据）", () => {
    const row = normalizeTaskRow({
      routingTaskId: "t1",
      taskEndTime: null,
      taskStartTime: null
    });
    expect(row.taskEndTime).toBeNull();
    expect(row.taskStartTime).toBeNull();
  });
  it("空串时间归一成 null，不留空字符串", () => {
    const row = normalizeTaskRow({ routingTaskId: "t1", taskEndTime: "" });
    expect(row.taskEndTime).toBeNull();
  });
  it("状态码保持字符串形态（含负数）", () => {
    expect(normalizeTaskRow({ taskStatus: "-4" }).taskStatus).toBe("-4");
    expect(normalizeTaskRow({ taskStatus: "0" }).taskStatus).toBe("0");
    expect(normalizeTaskRow({ taskStatus: null }).taskStatus).toBeNull();
  });
  it("isSend / planIsSubmit 是数字，缺失落 null 而不是 0", () => {
    expect(normalizeTaskRow({}).isSend).toBeNull();
    expect(normalizeTaskRow({ isSend: 0 }).isSend).toBe(0);
    expect(normalizeTaskRow({ isSend: 1 }).isSend).toBe(1);
  });
  it("summary 缺字段一律落 0，键是语义名", () => {
    const s = normalizeTaskSummary({ total: 102, unassigned: 54 });
    expect(s.total).toBe(102);
    expect(s.unassigned).toBe(54);
    expect(s.notStarted).toBe(0);
    expect(s.unfinished).toBe(0);
    expect(Object.keys(emptyTaskSummary())).toEqual([
      "total",
      "unassigned",
      "notStarted",
      "accepted",
      "executing",
      "done",
      "confirmed",
      "rejected",
      "unfinished"
    ]);
  });
  it("分页信封缺 summary 时给全 0 而不是 undefined", () => {
    const p = normalizePage({ dataList: [] }, { pageNo: 2, pageSize: 50 });
    expect(p.pageNo).toBe(2);
    expect(p.pageSize).toBe(50);
    expect(p.summary.total).toBe(0);
    expect(p.dataList).toEqual([]);
  });
  it("计划下任务单不分页：只归一 planId + 行数组", () => {
    const out = normalizePlanTasks(
      { routingPlanId: "rp1", dataList: [{ routingTaskId: "t1" }] },
      "rp-fallback"
    );
    expect(out.routingPlanId).toBe("rp1");
    expect(out.dataList).toHaveLength(1);
    expect(
      normalizePlanTasks({ dataList: [] }, "rp-fallback").routingPlanId
    ).toBe("rp-fallback");
  });
});
describe("routing task 派工入参", () => {
  it("条目键是 routingPlanId / routingTaskId / taskId（老 JS 的拼法）", () => {
    const json = toAssignPayload([
      { routingTaskId: "t1", routingPlanId: "p1", flowTaskId: "flow-1" },
      { routingTaskId: "t2", routingPlanId: "p1", flowTaskId: null }
    ]);
    expect(JSON.parse(json)).toEqual([
      { routingTaskId: "t1", routingPlanId: "p1", taskId: "flow-1" },
      { routingTaskId: "t2", routingPlanId: "p1", taskId: null }
    ]);
  });
  it("flowTaskId 为 null 时照样能拼（部分派工不读 taskId）", () => {
    const json = toAssignPayload([
      { routingTaskId: "t1", routingPlanId: "p1", flowTaskId: null }
    ]);
    expect(JSON.parse(json)[0].taskId).toBeNull();
  });
  it("派工提示必须说清「全派完才推流程」这条业务约束", () => {
    expect(ASSIGN_META.batchHint).toContain("全部任务单都派完");
    expect(ASSIGN_META.assignedHint).toContain("不可再次分配");
    expect(ASSIGN_META.hint).toContain("派工");
    expect(ASSIGN_META.hint).not.toMatch(/go2|routingMan|sys_user/);
  });
});
describe("routing task 页头胶囊", () => {
  it("只展示 5 个主要状态，顺序固定", () => {
    expect(ROUTING_TASK_SUMMARY_KEYS).toEqual([
      "unassigned",
      "notStarted",
      "executing",
      "done",
      "unfinished"
    ]);
  });
  it("语义键到字典码的映射与字典一致", () => {
    expect(SUMMARY_TO_CODE.unassigned).toBe("0");
    expect(SUMMARY_TO_CODE.notStarted).toBe("1");
    expect(SUMMARY_TO_CODE.executing).toBe("3");
    expect(SUMMARY_TO_CODE.done).toBe("4");
    expect(SUMMARY_TO_CODE.unfinished).toBe("-4");
    for (const code of Object.values(SUMMARY_TO_CODE)) {
      expect(TASK_STATUS_ORDER).toContain(code);
    }
  });
  it("胶囊计数取自 summary，缺字段落 0", () => {
    const chips = summaryChips({ ...emptyTaskSummary(), unassigned: 54 });
    expect(chips).toHaveLength(5);
    expect(chips[0]).toEqual({ key: "unassigned", value: 54 });
    for (const c of chips.slice(1)) expect(c.value).toBe(0);
    expect(SUMMARY_META.done.label).toBe("已完成");
  });
  it("筛选下拉只列库里真实出现过的 5 个码", () => {
    expect(ROUTING_TASK_FILTER_CODES).toEqual(["0", "1", "3", "4", "-4"]);
    for (const code of ["2", "5", "-1"]) {
      expect(ROUTING_TASK_FILTER_CODES).not.toContain(code);
    }
  });
});
