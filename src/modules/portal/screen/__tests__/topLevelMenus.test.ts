import { describe, expect, it } from "vitest";
import type { EntrySourceNode } from "../../overviewMetrics";
import {
  menuSourceIsBackend,
  topLevelEntries,
  topLevelTotals
} from "../topLevelMenus";
function leaf(path: string, showLink = true): EntrySourceNode {
  return {
    path,
    component: "modules/x/index.vue",
    meta: { title: path, showLink }
  };
}
function moduleNode(
  path: string,
  children: EntrySourceNode[],
  redirect?: string
): EntrySourceNode {
  return {
    path,
    meta: { title: `模块${path}` },
    redirect,
    children
  };
}
const TREE: EntrySourceNode[] = [
  {
    path: "/portal",
    component: "modules/portal/index.vue",
    meta: { title: "总览" }
  },
  moduleNode("/gis", [leaf("/gis/index")], "/gis/index"),
  moduleNode(
    "/dispatch",
    [
      leaf("/dispatch/index"),
      leaf("/dispatch/events"),
      leaf("/dispatch/hidden", false)
    ],
    "/dispatch/index"
  ),
  moduleNode("/routing", [leaf("/routing/plan"), leaf("/routing/task")])
];
describe("一级菜单", () => {
  it("只返回顶层模块，不把任何叶子铺进菜单", () => {
    const entries = topLevelEntries(TREE);
    expect(entries.map(item => item.path)).toEqual([
      "/gis",
      "/dispatch",
      "/routing"
    ]);
    expect(entries.map(item => item.target)).not.toContain("/dispatch/events");
  });
  it("排除总览自身与 showLink:false 的顶层", () => {
    const entries = topLevelEntries([
      ...TREE,
      {
        path: "/hidden",
        meta: { title: "隐藏模块", showLink: false },
        redirect: "/hidden/index",
        children: [leaf("/hidden/index")]
      }
    ]);
    expect(entries.map(item => item.path)).not.toContain("/portal");
    expect(entries.map(item => item.path)).not.toContain("/hidden");
  });
  it("落地点优先用 redirect，且 redirect 必须是可见页", () => {
    const entries = topLevelEntries(TREE);
    expect(entries.find(item => item.path === "/gis")?.target).toBe(
      "/gis/index"
    );
    const bad = topLevelEntries([
      moduleNode(
        "/leak",
        [leaf("/leak/plan"), leaf("/leak/hidden", false)],
        "/leak/hidden"
      )
    ]);
    expect(bad[0].target).toBe("/leak/plan");
  });
  it("没有 redirect 时用第一个可见叶子", () => {
    const entries = topLevelEntries(TREE);
    expect(entries.find(item => item.path === "/routing")?.target).toBe(
      "/routing/plan"
    );
  });
  it("顶层自身就是叶子时直接跳自己；没有落地点的模块不显示", () => {
    const entries = topLevelEntries([
      leaf("/standalone"),
      {
        path: "/empty",
        meta: { title: "空模块" },
        children: []
      }
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0].target).toBe("/standalone");
    expect(entries[0].childCount).toBe(1);
  });
  it("子页数按可见叶子算，隐藏详情页不计", () => {
    const totals = topLevelTotals(topLevelEntries(TREE));
    expect(totals).toEqual({ modules: 3, leaves: 5 });
  });
  it("空授权回落时返回空菜单，不伪造全量", () => {
    expect(topLevelEntries([])).toEqual([]);
    expect(topLevelTotals([])).toEqual({ modules: 0, leaves: 0 });
  });
  it("selfPath 传空串时保留总览（GIS 主图的转场清单用它）", () => {
    const entries = topLevelEntries(TREE, "");
    expect(entries.map(item => item.path)).toEqual([
      "/portal",
      "/gis",
      "/dispatch",
      "/routing"
    ]);
    expect(entries[0].target).toBe("/portal");
  });
});
describe("页脚数据源判定（C-1 两账号走查揪出的口径缺陷）", () => {
  it("有树且未按本地清单回落 → 后端授权", () => {
    expect(menuSourceIsBackend(9, false)).toBe(true);
  });
  it("空树/接口失败回落全量时，即使 wholeMenus 非空也不许标后端授权", () => {
    expect(menuSourceIsBackend(9, true)).toBe(false);
    expect(menuSourceIsBackend(0, true)).toBe(false);
  });
  it("没有菜单树时一律不是后端授权", () => {
    expect(menuSourceIsBackend(0, false)).toBe(false);
  });
});
