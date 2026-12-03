import { describe, expect, it } from "vitest";
import type { AuthTodoRow } from "@/api/portal";
import {
  assigneeText,
  summarizeTodos,
  TODO_LIMIT,
  todoTimeText
} from "../todoMetrics";
const REAL_ROWS: AuthTodoRow[] = [
  {
    taskId: "e18488f5-aabc-4fc5-9d7f-e1629f4798c4",
    taskName: "测漏",
    taskDefKey: "UserTask29",
    assignee: null,
    procInstId: "88fb2162-ea24-4e26-9cf7-3b50b3693716",
    procDefId: "2fea0365-42c3-11e6-a416-68f7283e3e8b",
    createTime: "2026-11-03T12:22:14.960+00:00",
    businessKey: "e3f730ae53904771"
  },
  {
    taskId: "861c4e14-f94f-47d1-8962-a2e93289e106",
    taskName: "接单",
    taskDefKey: "UserTask27",
    assignee: "1001",
    procInstId: "2d704d99-7ec5-458a-9a45-a889f53e3bcf",
    procDefId: "2fea0365-42c3-11e6-a416-68f7283e3e8b",
    createTime: "2026-11-02T07:40:17.113+00:00",
    businessKey: "0cf7b0c200ea43ea"
  }
];
describe("待办行的键集（契约改正后不许前端拼造）", () => {
  it("只有实测的 8 个键，旧样例的 processId/processVersion 不在其中", () => {
    expect(Object.keys(REAL_ROWS[0]).sort()).toEqual(
      [
        "assignee",
        "businessKey",
        "createTime",
        "procDefId",
        "procInstId",
        "taskId",
        "taskDefKey",
        "taskName"
      ].sort()
    );
  });
});
describe("assigneeText", () => {
  it("null / undefined / 空串都是未指派", () => {
    expect(assigneeText({ assignee: null })).toBe("未指派");
    expect(assigneeText({})).toBe("未指派");
    expect(assigneeText({ assignee: "" })).toBe("未指派");
  });
  it("有办理人时原样给出主键，不冒充姓名", () => {
    expect(assigneeText(REAL_ROWS[1])).toBe("1001");
  });
});
describe("todoTimeText", () => {
  it("ISO-8601 带 +00:00 要按时间解析，不许截字符串", () => {
    expect(todoTimeText(REAL_ROWS[0])).not.toBe("—");
    expect(todoTimeText(REAL_ROWS[0])).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}$/);
  });
  it("缺失时间渲染成 —，不补 0 点整", () => {
    expect(todoTimeText({})).toBe("—");
    expect(todoTimeText({ createTime: null as unknown as string })).toBe("—");
    expect(todoTimeText({ createTime: "不是时间" })).toBe("—");
  });
});
describe("summarizeTodos", () => {
  it("未指派 + 有指派 = 总数", () => {
    const summary = summarizeTodos(REAL_ROWS);
    expect(summary).toEqual({ total: 2, unassigned: 1, assigned: 1 });
  });
  it("空数组是 0 而不是 undefined，页面直接可用", () => {
    expect(summarizeTodos([])).toEqual({
      total: 0,
      unassigned: 0,
      assigned: 0
    });
  });
  it("实测口径：29 行里 25 行未指派（无主任务对所有人可见）", () => {
    const rows: AuthTodoRow[] = Array.from({ length: 29 }, (_, index) =>
      index < 25
        ? ({ assignee: null } as AuthTodoRow)
        : ({ assignee: String(1000 + index) } as AuthTodoRow)
    );
    expect(summarizeTodos(rows)).toEqual({
      total: 29,
      unassigned: 25,
      assigned: 4
    });
  });
});
describe("TODO_LIMIT", () => {
  it("门户只列前若干条，多了就成了第二个工单列表", () => {
    expect(TODO_LIMIT).toBeLessThanOrEqual(10);
    expect(TODO_LIMIT).toBeGreaterThan(0);
  });
});
