import type { AnalysisReadout } from "./analysisSession";
import type { AnalysisKind } from "./modes";
export interface AnalysisSteps {
  readonly labels: readonly string[];
  readonly index: number;
}
const LABELS: Record<AnalysisKind, readonly string[]> = {
  connectivity: ["选起点", "连通结果"],
  burst: ["选爆管管段", "选水源侧", "影响结果"],
  valve: ["选爆管管段", "选水源侧", "关阀清单"],
  cover: ["画范围", "覆土结果"],
  buffer: ["选缓冲对象", "缓冲结果"],
  verticalBatch: ["选基准管段", "垂距批量结果"],
  clearanceBatch: ["选基准管段", "净距批量结果"],
  region: ["画范围", "区域综合结果"],
  fire: ["选火灾点", "火灾结果"],
  demolition: ["画范围", "拆迁分析结果"]
};
export function analysisSteps(
  kind: AnalysisKind,
  step: AnalysisReadout["step"] | null
): AnalysisSteps {
  const labels = LABELS[kind];
  const last = labels.length - 1;
  if (step === "done") return { labels, index: last };
  if (kind === "connectivity") return { labels, index: 0 };
  return { labels, index: step === "pick-source" ? 1 : 0 };
}
