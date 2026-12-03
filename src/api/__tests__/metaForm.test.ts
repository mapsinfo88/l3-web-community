import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ callApi: vi.fn() }));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
import { metaFormIds, metaFormSchema } from "../metaForm";
import { contractDocs } from "@/api/adapters/__tests__/fixtures";
function operation(opId: string): any {
  for (const doc of contractDocs) {
    for (const [path, item] of Object.entries<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item ?? {})) {
        if (method !== "parameters" && op?.operationId === opId)
          return { ...op, __method: method, __path: path };
      }
    }
  }
  return undefined;
}
beforeEach(() => {
  mocks.callApi.mockReset();
});
describe("metaForm api", () => {
  it("两条 opId 都在契约里，且都是只读 GET", () => {
    for (const [opId, path] of [
      ["system.meta.forms", "/vdms/meta/forms"],
      ["system.meta.form.get", "/vdms/meta/forms/{formId}"]
    ] as const) {
      const op = operation(opId);
      expect(op, `契约缺少 ${opId}`).toBeTruthy();
      expect(op.__method).toBe("get");
      expect(op.__path).toBe(path);
      expect(op["x-l3-read-write"]).toBe("read");
    }
  });
  it("formIds 走裸数组，不套包络", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, value: ["work_repair"] });
    await metaFormIds();
    expect(mocks.callApi).toHaveBeenCalledTimes(1);
    const [req, shape] = mocks.callApi.mock.calls[0];
    expect(req.opId).toBe("system.meta.forms");
    expect(req.method).toBe("get");
    expect(req.path).toBe("/meta/forms");
    expect(shape).toBe("array");
  });
  it("schema 按 formId 取，路径参数要编码", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, value: { formId: "x" } });
    await metaFormSchema("work_leak_fill");
    const [req, shape] = mocks.callApi.mock.calls[0];
    expect(req.opId).toBe("system.meta.form.get");
    expect(req.path).toBe("/meta/forms/work_leak_fill");
    expect(shape).toBe("object");
  });
  it("formId 含特殊字符时被编码（不拼出非法路径）", async () => {
    mocks.callApi.mockResolvedValue({ ok: true, value: {} });
    await metaFormSchema("a b/c");
    expect(mocks.callApi.mock.calls[0][0].path).toBe("/meta/forms/a%20b%2Fc");
  });
});
