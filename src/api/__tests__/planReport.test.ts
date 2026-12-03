import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  callApi: vi.fn(),
  deptTree: vi.fn(),
  groupList: vi.fn(),
  groupMembers: vi.fn()
}));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
vi.mock("@/api/system", () => ({
  systemDeptTree: mocks.deptTree,
  systemGroupList: mocks.groupList,
  systemGroupMembers: mocks.groupMembers
}));
import {
  lineDetailText,
  lineStats,
  monthLabel,
  planReport,
  planReportMeta,
  type PlanReportRow
} from "../planReport";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
import {
  loadDeptOptions,
  loadReportUsers,
  monthOptions,
  planReportColumns,
  rateText
} from "@/modules/report/config";
const LEAK_OP = "leak.report";
const EQUIP_OP = "equip.report";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      const op = item?.get;
      if (op?.operationId === opId) return op;
    }
  }
  return undefined;
}
function contractColumns(opId: string): string[] {
  const op = operation(opId);
  const schema =
    op?.responses?.["200"]?.content?.["application/json"]?.schema ?? {};
  return Object.keys(
    schema?.properties?.data?.properties?.dataList?.items?.properties ?? {}
  );
}
function contractSampleRow(opId: string): Record<string, unknown> | undefined {
  const examples = operation(opId)?.responses?.["200"]?.content?.[
    "application/json"
  ]?.examples as Record<string, any>;
  for (const sample of Object.values(examples ?? {})) {
    const first = sample?.value?.data?.dataList?.[0];
    if (first) return first;
  }
  return undefined;
}
const emptyPage = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  data: {
    dataList: [],
    pageNo: 1,
    pageSize: 20,
    total: 0,
    pages: 0,
    ...overrides
  },
  noData: false
});
beforeEach(() => {
  mocks.callApi.mockReset();
  mocks.deptTree.mockReset();
  mocks.groupList.mockReset();
  mocks.groupMembers.mockReset();
});
describe("两条端点钉回契约", () => {
  it("operationId / 路径 / 服务名都是契约里的那两条 GET", () => {
    const paths: Record<string, string> = {};
    for (const doc of contractDocs) {
      for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
        const id = item?.get?.operationId;
        if (id === LEAK_OP || id === EQUIP_OP) paths[id] = path;
      }
    }
    expect(paths).toEqual({
      [LEAK_OP]: "/vdms/leak/report.mvc",
      [EQUIP_OP]: "/vdms/equip/report.mvc"
    });
    expect(planReportMeta.leak).toMatchObject({
      opId: LEAK_OP,
      path: "/leak/report.mvc"
    });
    expect(planReportMeta.equip).toMatchObject({
      opId: EQUIP_OP,
      path: "/equip/report.mvc"
    });
  });
  it("两条都登记了只读策略且能受控重试/并发合并", () => {
    for (const opId of [LEAK_OP, EQUIP_OP]) {
      expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
      const policy = policyFor(opId);
      expect(policy.readonlyOp).toBe(true);
      expect(policy.retries).toBeGreaterThan(0);
      expect(policy.dedupe).toBe(true);
    }
  });
  it("筛选项是 deptId/userId/planMonth + 分页，全部非必填", () => {
    for (const opId of [LEAK_OP, EQUIP_OP]) {
      const names = (operation(opId).parameters ?? [])
        .map((p: any) => p.name)
        .sort();
      expect(names).toEqual([
        "deptId",
        "pageNo",
        "pageSize",
        "planMonth",
        "userId"
      ]);
      expect(
        (operation(opId).parameters ?? []).filter(
          (p: any) => p.name === "userId"
        )[0].description
      ).toContain("不是姓名");
    }
  });
});
describe("页面列集必须来自契约", () => {
  it("主表六列都是 dataList 里的字段（线路列由 lines[]/lineSummary 渲染）", () => {
    for (const opId of [LEAK_OP, EQUIP_OP]) {
      const columns = contractColumns(opId);
      expect(columns, `${opId} schema 没有字段`).not.toEqual([]);
      const invented = planReportColumns
        .map(col => col.key)
        .filter(key => !columns.includes(key));
      expect(invented, `${opId} 页面列不在契约里：${invented}`).toEqual([]);
      expect(columns).toContain("lines");
      expect(columns).toContain("lineSummary");
      expect(columns).not.toContain("employeeNo");
      expect(columns).not.toContain("employeeCode");
    }
  });
  it("成功样例给的行字段都能在 schema 里找到（样例与 schema 不脱节）", () => {
    for (const opId of [LEAK_OP, EQUIP_OP]) {
      const sample = contractSampleRow(opId);
      expect(sample, `${opId} 样例没有行`).toBeTruthy();
      const unknown = Object.keys(sample as object).filter(
        key => !contractColumns(opId).includes(key)
      );
      expect(unknown, `${opId} 样例有 schema 之外的字段`).toEqual([]);
    }
  });
});
describe("请求的构建与结果归一", () => {
  it("空筛选项不下发，分页默认 1/20，走 object 信封判定", async () => {
    mocks.callApi.mockResolvedValue(emptyPage());
    await planReport({ domain: "leak", deptId: "", userId: "" });
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: LEAK_OP,
        method: "get",
        path: "/leak/report.mvc",
        query: { pageNo: 1, pageSize: 20 },
        signal: undefined
      },
      "object"
    );
  });
  it("planMonth 按 1..12 的整数下发（不是 yyyyMM），equip 走自己的路径", async () => {
    mocks.callApi.mockResolvedValue(emptyPage());
    const controller = new AbortController();
    await planReport(
      {
        domain: "equip",
        deptId: "g-1",
        userId: "u-1",
        planMonth: 10,
        pageNo: 2,
        pageSize: 50
      },
      controller.signal
    );
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: EQUIP_OP,
        method: "get",
        path: "/equip/report.mvc",
        query: {
          pageNo: 2,
          pageSize: 50,
          deptId: "g-1",
          userId: "u-1",
          planMonth: 10
        },
        signal: controller.signal
      },
      "object"
    );
  });
  it("data 缺字段时归一成空列表/0，页面不用防 undefined", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: {}, noData: false });
    const outcome = await planReport({ domain: "leak" });
    expect(outcome).toMatchObject({
      ok: true,
      data: { dataList: [], pageNo: 1, pageSize: 20, total: 0, pages: 0 }
    });
  });
  it("code!=0 的业务失败原样透传，不吞成空态", async () => {
    mocks.callApi.mockResolvedValue({
      ok: false,
      kind: "business",
      message: "planMonth 只接受 1..12",
      shape: "code_envelope",
      status: 200
    });
    const outcome = await planReport({ domain: "equip", planMonth: 13 });
    expect(outcome).toMatchObject({ ok: false, kind: "business" });
  });
});
describe("线路列：任务数与线路/点数分开算", () => {
  const row = (overrides: Partial<PlanReportRow>): PlanReportRow => ({
    planMonth: 10,
    totalTasks: 5,
    finishedTasks: 3,
    unfinishedTasks: 2,
    planFinishRate: 60,
    lineSummary: { total: 40, finished: 12, unfinished: 28 },
    lines: [
      { lineName: "1号线", donePoints: 8, undonePoints: 12 },
      { lineName: "2号线", donePoints: 4, undonePoints: 16 }
    ],
    ...overrides
  });
  it("线路条数取 lines.length，点数优先用 lineSummary", () => {
    expect(lineStats(row({}))).toEqual({
      lines: 2,
      startedLines: 2,
      donePoints: 12,
      totalPoints: 40
    });
  });
  it("lineSummary 缺失时按 lines[] 求和兜底", () => {
    expect(lineStats(row({ lineSummary: null }))).toMatchObject({
      donePoints: 12,
      totalPoints: 40
    });
  });
  it("没有线路的行不报错，全 0", () => {
    expect(lineStats(row({ lines: null, lineSummary: null }))).toMatchObject({
      lines: 0,
      startedLines: 0,
      donePoints: 0,
      totalPoints: 0
    });
  });
  it("单线文案按域给「已测漏点 / 已设施维护点」（equipReport.jsp:132 原话）", () => {
    const line = { lineName: "1号线", donePoints: 3, undonePoints: 7 };
    expect(lineDetailText(line, "leak")).toBe("1号线 已测漏点 3 / 共 10 点");
    expect(lineDetailText(line, "equip")).toBe(
      "1号线 已设施维护点 3 / 共 10 点"
    );
    expect(lineDetailText({ undonePoints: 2 }, "leak")).toBe(
      "未命名线路 已测漏点 0 / 共 2 点"
    );
  });
  it("月份 1..12 显「N 月」，越界显破折号；完成率同理", () => {
    expect(monthLabel(1)).toBe("1 月");
    expect(monthLabel(12)).toBe("12 月");
    expect(monthLabel(0)).toBe("—");
    expect(monthLabel(null)).toBe("—");
    expect(rateText(60)).toBe("60%");
    expect(rateText(0)).toBe("0%");
    expect(rateText(null)).toBe("—");
    expect(monthOptions.map(item => item.value)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
    ]);
  });
});
describe("下拉数据源", () => {
  it("部门下拉来自组织树，缺 id 的节点丢掉", async () => {
    mocks.deptTree.mockResolvedValue({
      ok: true,
      data: [
        { id: "d-1", name: "供水一所" },
        { id: "", name: "坏节点" },
        { id: "d-2", name: "供水二所" }
      ],
      noData: false
    });
    const loaded = await loadDeptOptions();
    expect(loaded.error).toBeUndefined();
    expect(loaded.options).toEqual([
      { value: "d-1", label: "供水一所" },
      { value: "d-2", label: "供水二所" }
    ]);
  });
  it("人员下拉＝技术班（jishuban）全部组员，只留 U、按 ID 去重", async () => {
    mocks.groupList.mockResolvedValue({
      ok: true,
      data: [
        { groupId: "g-1", groupName: "技术班", groupType: "jishuban" },
        { groupId: "g-2", groupName: "技术班-二组", groupType: "jishuban" },
        { groupId: "g-9", groupName: "抢修1班", groupType: "qiangxiuban" }
      ],
      noData: false
    });
    mocks.groupMembers.mockImplementation(async (groupId: string) =>
      groupId === "g-1"
        ? {
            ok: true,
            data: [
              { memberId: "u-1", memberName: "张三", memberType: "U" },
              { memberId: "u-2", memberName: "李四", memberType: "U" },
              { memberId: "r-1", memberName: "角色甲", memberType: "R" }
            ],
            noData: false
          }
        : {
            ok: true,
            data: [
              { memberId: "u-2", memberName: "李四", memberType: "U" },
              { memberId: "u-3", memberName: "王五", memberType: "U" }
            ],
            noData: false
          }
    );
    const loaded = await loadReportUsers("leak");
    expect(loaded.options).toEqual([
      { value: "u-1", label: "张三" },
      { value: "u-2", label: "李四" },
      { value: "u-3", label: "王五" }
    ]);
    expect(mocks.groupMembers).toHaveBeenCalledTimes(2);
    expect(mocks.groupMembers).toHaveBeenCalledWith("g-1");
  });
  it("组类型没回填时按组名含「技术班」兜底；某组失败不影响其他组", async () => {
    mocks.groupList.mockResolvedValue({
      ok: true,
      data: [
        { groupId: "g-1", groupName: "技术班", groupType: null },
        { groupId: "g-2", groupName: "技术班-二组", groupType: "jishuban" }
      ],
      noData: false
    });
    mocks.groupMembers.mockImplementation(async (groupId: string) =>
      groupId === "g-1"
        ? { ok: false, kind: "business", message: "组不存在" }
        : {
            ok: true,
            data: [{ memberId: "u-3", memberName: "王五", memberType: "U" }],
            noData: false
          }
    );
    const loaded = await loadReportUsers("leak");
    expect(loaded.options).toEqual([{ value: "u-3", label: "王五" }]);
    expect(loaded.error).toBeUndefined();
  });
  it("组列表取不到时给错误文案，页面还能按「全部人员」查", async () => {
    mocks.groupList.mockResolvedValue({
      ok: false,
      kind: "business",
      message: "系统服务不可用"
    });
    expect(await loadReportUsers("leak")).toEqual({
      options: [],
      error: "系统服务不可用"
    });
  });
  it("技术班为空时不编造人员，只回空列表", async () => {
    mocks.groupList.mockResolvedValue({
      ok: true,
      data: [
        { groupId: "g-9", groupName: "抢修1班", groupType: "qiangxiuban" }
      ],
      noData: false
    });
    expect(await loadReportUsers("leak")).toEqual({ options: [] });
    expect(mocks.groupMembers).not.toHaveBeenCalled();
  });
  it("equip 域取闸门班（zhamenban），组名含「闸门」也能兜底；技术班组不误收", async () => {
    mocks.groupList.mockResolvedValue({
      ok: true,
      data: [
        { groupId: "g-1", groupName: "闸门班", groupType: "zhamenban" },
        { groupId: "g-2", groupName: "闸门二班", groupType: null },
        { groupId: "g-3", groupName: "技术班", groupType: "jishuban" }
      ],
      noData: false
    });
    mocks.groupMembers.mockImplementation(async (_groupId: string) => ({
      ok: true,
      data: [{ memberId: "u-9", memberName: "赵六", memberType: "U" }],
      noData: false
    }));
    const loaded = await loadReportUsers("equip");
    expect(loaded.options).toEqual([{ value: "u-9", label: "赵六" }]);
    expect(mocks.groupMembers.mock.calls.flat()).toEqual(["g-1", "g-2"]);
  });
});
