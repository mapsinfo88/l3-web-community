import type { AnalysisEngine, EngineMode } from "./spi";
import { demoAnalysisEngine } from "./demoEngine";

/**
 * 引擎注入点。
 *
 * 社区版：默认注入 {@link DemoAnalysisEngine}——固定样例回放，不做任何分析计算
 * （六个算法在私有服务 `l3-gis-analysis`）。
 * 商业版：构建期用 `L3_GIS_ENGINE_PROVIDER=<私有实现路径>` 让 vite 把本模块
 * 整体 alias 到私有 provider（导出同样的符号）。这样社区源码/产物里不出现
 * 任何 HTTP 实现，最终产物里也只有一份引擎。
 *
 * 运行期 `registerAnalysisEngine()` 只给测试和宿主接管用，不作为商业注入手段
 * ——能运行期换引擎，等于把"绕过授权"的开关交出去。
 *
 * `ENGINE_MODE` 必须和引擎实现放在同一个模块里：本模块在商业构建会被整体
 * alias 掉，若留在 `spi.ts`，商业包就只能读到 `"demo"`，读数口径会错。
 */
export const ENGINE_MODE: EngineMode = "demo";

let currentEngine: AnalysisEngine = demoAnalysisEngine;

export function getAnalysisEngine(): AnalysisEngine {
  return currentEngine;
}

export function registerAnalysisEngine(engine: AnalysisEngine): void {
  currentEngine = engine;
}

export function resetAnalysisEngine(): void {
  currentEngine = demoAnalysisEngine;
}
