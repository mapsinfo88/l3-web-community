import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import {
  buildWorkListQuery,
  rowPrimaryKey,
  workDetail,
  workDomainKeys,
  workEndpoints,
  workListPage
} from "../workQuery";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
import {
  taskStatusLabel,
  taskStatusParam,
  workDomainViews
} from "@/modules/dispatch/config";
function contractPathByOpId(): Map<string, string> {
  const map = new Map<string, string>();
  for (const doc of contractDocs) {
    for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item)) {
        if (method === "parameters" || !op?.operationId) continue;
        map.set(op.operationId as string, `${method.toUpperCase()} ${path}`);
      }
    }
  }
  return map;
}
function contractRowColumns(opId: string): string[] {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      const op = item?.get;
      if (op?.operationId !== opId) continue;
      const examples =
        op.responses["200"].content["application/json"].examples ?? {};
      for (const sample of Object.values<any>(examples)) {
        const first = sample?.value?.data?.dataList?.[0];
        if (first) return Object.keys(first);
      }
    }
  }
  return [];
}
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("workQuery 端点表钉回契约", () => {
  it("六域 12 条 GET 的 operationId 与路径都按契约，不自己拼", () => {
    const paths = contractPathByOpId();
    for (const key of workDomainKeys) {
      const ep = workEndpoints[key];
      expect(paths.get(ep.listOp), `${ep.listOp} 不在契约里`).toBe(
        `GET /vdms${ep.path}/listPage`
      );
      expect(paths.get(ep.detailOp), `${ep.detailOp} 不在契约里`).toBe(
        `GET /vdms${ep.path}/detail`
      );
    }
    expect(workDomainKeys).toHaveLength(6);
  });
  it("页面列定义的列名都取自契约成功样例的行（不自己编列）", () => {
    for (const view of workDomainViews) {
      const columns = contractRowColumns(workEndpoints[view.key].listOp);
      expect(columns, `${view.key} 契约样例没有列`).not.toEqual([]);
      expect(
        view.columns.map(col => col.key).sort(),
        `${view.key} 页面列集与契约样例行不一致`
      ).toEqual([...columns].sort());
      expect(rowPrimaryKey(view.key, { [columns[0]]: "x" })).toBe("x");
      expect(
        view.columns.filter(col => col.kind === "status").map(col => col.key)
      ).toEqual(["Task_State"]);
      expect(view.limitNote, `${view.key} 限时列说明缺失`).not.toBeUndefined();
    }
  });
  it("12 条都登记了策略且按只读（可重试、可合并）", () => {
    for (const key of workDomainKeys) {
      for (const opId of [
        workEndpoints[key].listOp,
        workEndpoints[key].detailOp
      ]) {
        expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
        const policy = policyFor(opId);
        expect(policy.readonlyOp, `${opId} 应是只读`).toBe(true);
        expect(policy.retries, `${opId} 可受控重试`).toBeGreaterThan(0);
        expect(policy.dedupe, `${opId} 并发合并`).toBe(true);
      }
    }
  });
});
describe("列表查询串的构建", () => {
  it("空筛选项不下发（后端把空串当条件就会筛不出东西）", () => {
    expect(
      buildWorkListQuery({
        pageNo: 1,
        pageSize: 20,
        taskStatus: "",
        startTime: "",
        endTime: "",
        keyword: ""
      })
    ).toEqual({ pageNo: 1, pageSize: 20 });
  });
  it("状态多选转逗号串；未勾选＝不过滤", () => {
    expect(taskStatusParam(["1", "4"])).toBe("1,4");
    expect(taskStatusParam([])).toBe("");
  });
  it("请求按 GET 发出并期望对象信封", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { dataList: [], pageNo: 1, pageSize: 20, total: 0, pages: 0 },
      noData: false
    });
    const controller = new AbortController();
    await workListPage(
      "location",
      {
        pageNo: 2,
        pageSize: 50,
        taskStatus: "2,3",
        startTime: "2026-10-01",
        endTime: "2026-10-31",
        keyword: "K3+200"
      },
      controller.signal
    );
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: "workQuery.location.listPage",
        method: "get",
        path: "/workLocation/listPage",
        query: {
          pageNo: 2,
          pageSize: 50,
          taskStatus: "2,3",
          startTime: "2026-10-01",
          endTime: "2026-10-31",
          keyword: "K3+200"
        },
        signal: controller.signal
      },
      "object"
    );
  });
});
describe("详情的主键与空态", () => {
  it("只发 id 一种主键写法（后端三种都收，前端不必三选）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: { Leak_ID: "leak-0001" },
      noData: false
    });
    await workDetail("leak", "leak-0001");
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: "workQuery.leak.detail",
        method: "get",
        path: "/workLeak/detail",
        query: { id: "leak-0001" },
        signal: undefined
      },
      "object"
    );
  });
  it("查无回 data:null 归一成空态而不是失败", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: null,
      noData: true,
      shape: "code_envelope"
    });
    const outcome = await workDetail("repair", "missing-id");
    expect(outcome).toMatchObject({ ok: true, data: null, noData: true });
  });
  it("失败原样透传（时间格式错的 code=1 属业务失败，不能被吞成空态）", async () => {
    mocks.callApi.mockResolvedValue({
      ok: false,
      kind: "business",
      message: "时间格式转换发生异常！",
      shape: "code_envelope",
      status: 200
    });
    const outcome = await workDetail("equip", "bad");
    expect(outcome).toMatchObject({ ok: false, kind: "business" });
  });
  it("行缺主键列时取不到值，页面据此拦一次点击", () => {
    expect(rowPrimaryKey("waterSupply", { Addr: "示例路 1 号" })).toBe("");
  });
});
describe("任务状态词表", () => {
  it("六个域的筛选项逐字核对", () => {
    expect(taskStatusLabel("1")).toBe("未执行");
    expect(taskStatusLabel("-1")).toBe("已拒单");
    expect(taskStatusLabel(4)).toBe("已完成");
  });
  it("认不出来的值原样显示、空值给破折号，不猜语义", () => {
    expect(taskStatusLabel("9")).toBe("9");
    expect(taskStatusLabel(null)).toBe("—");
    expect(taskStatusLabel("")).toBe("—");
  });
});
