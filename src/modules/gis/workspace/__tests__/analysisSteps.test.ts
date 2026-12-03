import { describe, expect, it } from "vitest";
import { analysisSteps } from "../analysisSteps";
import { ANALYSIS_ITEMS, type AnalysisKind } from "../modes";
const KINDS: readonly AnalysisKind[] = ANALYSIS_ITEMS.map(item => item.kind);
describe("步骤定义", () => {
  it("每一项分析都有步骤，且至少两步（先选点、后结果）", () => {
    for (const kind of KINDS) {
      const { labels } = analysisSteps(kind, null);
      expect(labels.length).toBeGreaterThanOrEqual(2);
      expect(labels.every(label => label.length > 0)).toBe(true);
    }
  });
  it("爆管与关阀前两步一致（都是两步选点），末步按各自产出命名", () => {
    const burst = analysisSteps("burst", null).labels;
    const valve = analysisSteps("valve", null).labels;
    expect(burst.length).toBe(3);
    expect(valve.length).toBe(3);
    expect(burst.slice(0, 2)).toEqual(valve.slice(0, 2));
    expect(burst[2]).not.toBe(valve[2]);
  });
  it("连通只有一步选点", () => {
    expect(analysisSteps("connectivity", null).labels.length).toBe(2);
  });
});
describe("当前步下标", () => {
  it("连通未出结果时停在第一步，不被 pick-burst 带偏", () => {
    expect(analysisSteps("connectivity", "pick-burst").index).toBe(0);
    expect(analysisSteps("connectivity", null).index).toBe(0);
  });
  it("连通出结果即到最后一步", () => {
    const steps = analysisSteps("connectivity", "done");
    expect(steps.index).toBe(steps.labels.length - 1);
  });
  it("爆管/关阀按 pick-burst → pick-source → done 递进", () => {
    for (const kind of ["burst", "valve"] as const) {
      expect(analysisSteps(kind, "pick-burst").index).toBe(0);
      expect(analysisSteps(kind, "pick-source").index).toBe(1);
      expect(analysisSteps(kind, "done").index).toBe(2);
    }
  });
  it("任何情况下下标都落在 labels 范围内（组件 v-for 不会越界）", () => {
    const steps = [null, "pick-burst", "pick-source", "done"] as const;
    for (const kind of KINDS) {
      for (const step of steps) {
        const { labels, index } = analysisSteps(kind, step);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(labels.length);
      }
    }
  });
});
describe("覆土 / 缓冲（B1）", () => {
  it("都是两步：先画范围/选对象，后出结果", () => {
    expect(analysisSteps("cover", null).labels).toEqual(["画范围", "覆土结果"]);
    expect(analysisSteps("buffer", null).labels).toEqual([
      "选缓冲对象",
      "缓冲结果"
    ]);
  });
  it("未出结果停在第一步，出结果到最后一步（不经过 pick-source）", () => {
    for (const kind of ["cover", "buffer"] as const) {
      expect(analysisSteps(kind, "pick-burst").index).toBe(0);
      expect(analysisSteps(kind, null).index).toBe(0);
      expect(analysisSteps(kind, "done").index).toBe(1);
    }
  });
});
describe("垂距 / 净距批量（B3）", () => {
  it("都是两步：先点基准管段，后出普查结果", () => {
    expect(analysisSteps("verticalBatch", null).labels).toEqual([
      "选基准管段",
      "垂距批量结果"
    ]);
    expect(analysisSteps("clearanceBatch", null).labels).toEqual([
      "选基准管段",
      "净距批量结果"
    ]);
  });
  it("第一步同名（点的动作一样），末步按各自的净距列命名", () => {
    expect(analysisSteps("verticalBatch", null).labels[0]).toBe(
      analysisSteps("clearanceBatch", null).labels[0]
    );
    expect(analysisSteps("verticalBatch", "done").index).toBe(1);
    expect(analysisSteps("clearanceBatch", "done").index).toBe(1);
  });
});
describe("区域综合（B7）", () => {
  it("两步：先画范围（与覆土同一个动作），后出普查结果", () => {
    expect(analysisSteps("region", null).labels).toEqual([
      "画范围",
      "区域综合结果"
    ]);
    expect(analysisSteps("region", null).labels[0]).toBe(
      analysisSteps("cover", null).labels[0]
    );
  });
  it("未出结果停在第一步，出结果到最后一步（不经过 pick-source）", () => {
    expect(analysisSteps("region", "pick-burst").index).toBe(0);
    expect(analysisSteps("region", null).index).toBe(0);
    expect(analysisSteps("region", "done").index).toBe(1);
  });
});
describe("范围拆迁（B9）", () => {
  it("两步：先画范围（与覆土/区域综合同一个动作），后出清点结果", () => {
    expect(analysisSteps("demolition", null).labels).toEqual([
      "画范围",
      "拆迁分析结果"
    ]);
    expect(analysisSteps("demolition", null).labels[0]).toBe(
      analysisSteps("cover", null).labels[0]
    );
  });
  it("未出结果停在第一步，出结果到最后一步（输入是范围，没有第二次选点）", () => {
    expect(analysisSteps("demolition", "pick-burst").index).toBe(0);
    expect(analysisSteps("demolition", null).index).toBe(0);
    expect(analysisSteps("demolition", "done").index).toBe(1);
  });
});
