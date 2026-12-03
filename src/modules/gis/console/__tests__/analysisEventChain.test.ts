import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (relative: string): string =>
  readFileSync(new URL(relative, import.meta.url), "utf8");
const workbench = read("../../workspace/AnalysisWorkbench.vue");
const dock = read("../RightDock.vue");
const page = read("../../index.vue");
function tagBlock(source: string, tag: string): string {
  const start = source.indexOf(`<${tag}`);
  expect(start, `没找到 <${tag}>`).toBeGreaterThan(-1);
  const end = source.indexOf("/>", start);
  expect(end, `<${tag}> 不是自闭合，扫描口径要改`).toBeGreaterThan(start);
  return source.slice(start, end);
}
function declaredEmits(source: string): string[] {
  const start = source.indexOf("defineEmits<{");
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf("}>();", start);
  expect(end).toBeGreaterThan(start);
  return [...source.slice(start, end).matchAll(/\(e:\s*"([^"]+)"/g)].map(
    match => match[1]
  );
}
function listened(source: string): Set<string> {
  const names = new Set<string>();
  for (const match of source.matchAll(/@([\w:.-]+)=/g)) names.add(match[1]);
  for (const match of source.matchAll(/v-model:([\w-]+)=/g))
    names.add(`update:${match[1]}`);
  return names;
}
const camel = (name: string): string =>
  name.replace(/[-:](\w)/g, (_, char: string) => char.toUpperCase());
const LOCAL_ONLY = new Set(["close"]);
const forwarded = declaredEmits(workbench).filter(
  name => !LOCAL_ONLY.has(name)
);
describe("分析事件转发链（B7 死按钮的回归钉）", () => {
  it("扫描口径自证：工作台事件非空，且 region-draw 在其中", () => {
    expect(forwarded.length).toBeGreaterThan(10);
    expect(forwarded).toContain("region-draw");
  });
  it("工作台声明的每个事件，RightDock 都声明了", () => {
    const dockEmits = new Set(declaredEmits(dock).map(camel));
    expect(forwarded.filter(name => !dockEmits.has(camel(name)))).toEqual([]);
  });
  it("RightDock 在 <AnalysisWorkbench> 上绑了每个事件，并原样 emit 上去", () => {
    const block = tagBlock(dock, "AnalysisWorkbench");
    const bound = new Set([...listened(block)].map(camel));
    const missing = forwarded.filter(
      name =>
        !bound.has(camel(name)) ||
        (!block.includes(`emit('${name}'`) && !block.includes(`emit("${name}"`))
    );
    expect(missing).toEqual([]);
  });
  it("RightDock 声明的每个事件，主图页面都绑了", () => {
    const bound = new Set(
      [...listened(tagBlock(page, "RightDock"))].map(camel)
    );
    expect(declaredEmits(dock).filter(name => !bound.has(camel(name)))).toEqual(
      []
    );
  });
  it.each(["AnalysisPanel", "RegionPanel", "FirePanel", "DemolitionPanel"])(
    "%s 声明的每个事件，工作台都绑了并原样 emit 上去",
    panel => {
      const block = tagBlock(workbench, panel);
      const bound = new Set([...listened(block)].map(camel));
      const missing = declaredEmits(
        read(`../../workspace/${panel}.vue`)
      ).filter(
        name =>
          !bound.has(camel(name)) ||
          (!block.includes(`emit('${name}'`) &&
            !block.includes(`emit("${name}"`))
      );
      expect(missing).toEqual([]);
    }
  );
});
