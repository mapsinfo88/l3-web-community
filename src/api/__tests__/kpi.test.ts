import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import {
  KPI_ENDPOINTS,
  formatKpiRate,
  isMonthText,
  kpiReport,
  type KpiReportKey
} from "../kpi";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
import { policyFor, registeredOperations } from "@/api/adapters/policy";
import { menuManifest } from "@/router/menu/manifest";
import {
  currentMonth,
  kpiTabFor,
  kpiTabForPath,
  kpiTabs
} from "@/modules/kpi/config";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item ?? {})) {
        if (method !== "parameters" && op?.operationId === opId) {
          const parameters = (op.parameters ?? []).map((param: any) => {
            const ref = String(param?.$ref ?? "");
            if (!ref) return param;
            const name = ref.split("/").pop() ?? "";
            return doc?.components?.parameters?.[name] ?? param;
          });
          return { ...op, parameters, __method: method };
        }
      }
    }
  }
  return undefined;
}
function kpiSchemaProps(): string[] {
  const doc = contractDocs.find((item: any) =>
    String(item?.info?.title ?? "").includes("Kpi")
  );
  return Object.keys(doc?.components?.schemas?.KpiReportRow?.properties ?? {});
}
const keys = Object.keys(KPI_ENDPOINTS) as KpiReportKey[];
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("七条端点钉回契约", () => {
  it("operationId / 方法 / 路径逐条与契约一致", () => {
    expect(keys).toHaveLength(7);
    for (const key of keys) {
      const endpoint = KPI_ENDPOINTS[key];
      const op = operation(endpoint.opId);
      expect(op, `${endpoint.opId} 不在契约里`).toBeTruthy();
      expect(op.__method).toBe("get");
      const paths = new Set<string>();
      for (const doc of contractDocs) {
        for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
          if (item?.get?.operationId === endpoint.opId) paths.add(path);
        }
      }
      expect([...paths]).toEqual([`/vdms${endpoint.path}`]);
    }
  });
  it("七条都登记为只读策略（可受控重试、并发合并）", () => {
    for (const key of keys) {
      const opId = KPI_ENDPOINTS[key].opId;
      expect(registeredOperations(), `${opId} 未登记`).toContain(opId);
      const policy = policyFor(opId);
      expect(policy.readonlyOp, `${opId} 应是只读`).toBe(true);
      expect(policy.retries, `${opId} 可受控重试`).toBeGreaterThan(0);
      expect(policy.dedupe, `${opId} 并发合并`).toBe(true);
    }
  });
  it("公共参数只有 monthStart/monthEnd/checkType，且只有 monthStart 必填", () => {
    for (const key of keys) {
      const params = operation(KPI_ENDPOINTS[key].opId).parameters ?? [];
      expect(params.map((p: any) => p.name)).toEqual([
        "monthStart",
        "monthEnd",
        "checkType"
      ]);
      expect(params[0].required).toBe(true);
      expect(params[1].required).not.toBe(true);
      expect(params[2].required).not.toBe(true);
      expect(params[0].schema.pattern).toBe("^[0-9]{6}$");
    }
  });
  it("响应是 KpiReportRow 裸数组，样例字段不越出 schema", () => {
    for (const key of keys) {
      const op = operation(KPI_ENDPOINTS[key].opId);
      const schema =
        op.responses?.["200"]?.content?.["application/json"]?.schema;
      expect(schema.type).toBe("array");
      expect(schema.items?.$ref).toBe("#/components/schemas/KpiReportRow");
      const examples =
        op.responses?.["200"]?.content?.["application/json"]?.examples ?? {};
      for (const sample of Object.values<any>(examples)) {
        const row = Array.isArray(sample?.value) ? sample.value[0] : undefined;
        if (!row) continue;
        const invented = Object.keys(row).filter(
          field => !kpiSchemaProps().includes(field)
        );
        expect(invented, `${key} 样例越出 schema：${invented}`).toEqual([]);
      }
    }
  });
});
describe("页面配置", () => {
  it("七个 tab 与 manifest 的 /kpi 菜单、端点表逐项对齐", () => {
    const kpiMenu = menuManifest.find(node => node.path === "/kpi");
    const menuPaths = (kpiMenu?.children ?? []).map(node => node.path);
    expect(kpiTabs.map(tab => tab.path)).toEqual(menuPaths);
    expect(kpiTabs.map(tab => tab.key)).toEqual(keys);
    expect(kpiTabs.map(tab => tab.title)).toEqual(
      (kpiMenu?.children ?? []).map(node => node.meta.title)
    );
  });
  it("页面列（人员列 + 数值列 + 考核类型）逐格钉回老 JSP 表头", () => {
    const expected: Record<string, string[]> = {
      repairTimely: [
        "抢修人员",
        "抢修任务合格任务",
        "抢修总任务",
        "任务完成率",
        "考核类型"
      ],
      leakTimely: [
        "技术人员",
        "任务合格任务",
        "总任务",
        "任务完成率",
        "考核类型"
      ],
      valveTimely: [
        "阀门人员",
        "任务合格任务",
        "总任务",
        "任务完成率",
        "考核类型"
      ],
      inspectionAbnormal: [
        "巡检人员",
        "违章跑水总任务",
        "按时完成任务",
        "任务完成率",
        "考核类型"
      ],
      inspectionFinish: [
        "巡检人员",
        "合格任务",
        "总任务",
        "任务完成率",
        "考核类型"
      ],
      dispatchEvent: [
        "调度人员",
        "合格派单数",
        "派单总数",
        "事件处理效率",
        "考核类型"
      ],
      dispatchReback: ["调度人员", "退单次数", "派单总数", "退单率", "考核类型"]
    };
    for (const tab of kpiTabs) {
      const labels = [
        tab.personLabel,
        ...tab.columns.map(column => column.label),
        "考核类型"
      ];
      expect(labels, tab.key).toEqual(expected[tab.key]);
    }
  });
  it("数值列字段都在契约 schema 里，且每张表恰有一个比率列", () => {
    const props = kpiSchemaProps();
    for (const tab of kpiTabs) {
      for (const column of tab.columns) {
        expect(props, `${tab.key} 的列 ${column.key} 不在契约里`).toContain(
          column.key
        );
      }
      expect(tab.columns.filter(column => column.kind === "rate")).toHaveLength(
        1
      );
    }
    expect(
      kpiTabFor("dispatchReback").columns.some(
        column => column.key === "rebackRate"
      )
    ).toBe(true);
    expect(
      kpiTabFor("dispatchReback").columns.some(column => column.key === "rate")
    ).toBe(false);
  });
  it("路由路径反查 tab；本月按 yyyyMM", () => {
    for (const tab of kpiTabs) {
      expect(kpiTabForPath(tab.path)?.key).toBe(tab.key);
    }
    expect(kpiTabForPath("/kpi/unknown")).toBeUndefined();
    expect(currentMonth(new Date(2026, 0, 5))).toBe("202601");
    expect(currentMonth(new Date(2026, 11, 31))).toBe("202612");
  });
});
describe("请求构建与结果归一", () => {
  it("单月查询不下发 monthEnd，空 checkType 不下发", async () => {
    mocks.callApi.mockResolvedValue({
      ok: true,
      data: [],
      noData: false
    });
    await kpiReport("repairTimely", {
      monthStart: "202611",
      monthEnd: "202611",
      checkType: ""
    });
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: "kpi.report.repairTimely",
        method: "get",
        path: "/kpi/repairTimely",
        query: { monthStart: "202611" },
        signal: undefined
      },
      "array"
    );
  });
  it("区间查询与 checkType 原样下发，signal 透传", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, data: [], noData: false });
    const controller = new AbortController();
    await kpiReport(
      "dispatchEvent",
      { monthStart: "202601", monthEnd: "202603", checkType: "月检" },
      controller.signal
    );
    expect(mocks.callApi.mock.calls[0][0]).toMatchObject({
      opId: "kpi.report.dispatchEvent",
      path: "/kpi/dispatchEvent",
      query: {
        monthStart: "202601",
        monthEnd: "202603",
        checkType: "月检"
      },
      signal: controller.signal
    });
    expect(mocks.callApi.mock.calls[0][1]).toBe("array");
  });
  it("缺字段时归一成空数组；业务失败原样透传", async () => {
    mocks.callApi.mockResolvedValueOnce({
      ok: true,
      data: null,
      noData: true
    });
    const empty = await kpiReport("leakTimely", { monthStart: "202611" });
    expect(empty).toMatchObject({ ok: true, data: [] });
    mocks.callApi.mockResolvedValueOnce({
      ok: false,
      kind: "business",
      message: "起始账期格式不合法",
      shape: "bare_json",
      status: 200
    });
    const failed = await kpiReport("leakTimely", { monthStart: "2026" });
    expect(failed).toMatchObject({ ok: false, kind: "business" });
  });
  it("0-1 比率格式化：null 不当 0%，0 是真 0%", () => {
    expect(formatKpiRate(0.95)).toBe("95.00%");
    expect(formatKpiRate(1)).toBe("100.00%");
    expect(formatKpiRate(0)).toBe("0.00%");
    expect(formatKpiRate(null)).toBe("—");
    expect(formatKpiRate(undefined)).toBe("—");
    expect(formatKpiRate(Number.NaN)).toBe("—");
  });
  it("账期只认契约声明的六位数字", () => {
    expect(isMonthText("202611")).toBe(true);
    expect(isMonthText("2026-11")).toBe(false);
    expect(isMonthText("20261")).toBe(false);
    expect(isMonthText("")).toBe(false);
  });
});
