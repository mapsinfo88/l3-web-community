import { describe, expect, it, vi } from "vitest";
import { useWorkbenchList } from "@/composables/useWorkbenchList";
describe("useWorkbenchList", () => {
  it("慢响应回来时丢弃旧结果，不覆盖新页", async () => {
    let resolveFirst: ((v: unknown) => void) | null = null;
    let call = 0;
    const hook = useWorkbenchList<{
      id: string;
    }>({
      fetch: () => {
        call++;
        if (call === 1) {
          return new Promise(resolve => {
            resolveFirst = resolve;
          }) as never;
        }
        return Promise.resolve({
          ok: true,
          data: { dataList: [{ id: "new" }], total: 1, pages: 1 }
        }) as never;
      }
    });
    const first = hook.loadList();
    const second = hook.loadList();
    resolveFirst?.({
      ok: true,
      data: { dataList: [{ id: "old" }], total: 99, pages: 99 }
    });
    await Promise.all([first, second]);
    expect(hook.rows.value).toEqual([{ id: "new" }]);
    expect(hook.total.value).toBe(1);
  });
  it("请求失败时清空旧数据并把错误写进 listView", async () => {
    const hook = useWorkbenchList<{
      id: string;
    }>({
      fetch: () => Promise.resolve({ ok: false, message: "网络失败" }) as never
    });
    hook.rows.value = [{ id: "stale" }];
    await hook.loadList();
    expect(hook.rows.value).toEqual([]);
    expect(hook.loading.value).toBe(false);
    expect(hook.listView.value.state).toBe("error");
    expect(hook.listView.value.message).toContain("网络失败");
  });
  it("search 回到第一页，onSizeChange 同时重置页码", async () => {
    const fetch = vi.fn(
      () =>
        Promise.resolve({
          ok: true,
          data: { dataList: [], total: 0, pages: 0 }
        }) as never
    );
    const hook = useWorkbenchList<{
      id: string;
    }>({ fetch });
    hook.pageNo.value = 5;
    hook.onPageChange(7);
    hook.search();
    expect(hook.pageNo.value).toBe(1);
    hook.onSizeChange(50);
    expect(hook.pageSize.value).toBe(50);
    expect(hook.pageNo.value).toBe(1);
  });
});
