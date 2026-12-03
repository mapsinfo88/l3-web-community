#!/usr/bin/env node
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const nm = path.join(root, "node_modules");
const SRC_GLOBS = [
  "src/**/*.{vue,ts,tsx,js}",
  "build/**/*.ts",
  "scripts/**/*.mjs",
  "vitest.config.ts",
  "vite.config.ts"
];
const PRETTIER_GLOBS = [
  "src/**/*.{vue,ts,tsx,js,json,css,scss,html}",
  "contracts/**/*.yaml",
  "scripts/**/*.mjs",
  "build/**/*.ts",
  "types/*.d.ts",
  "index.html",
  "vite.config.ts",
  "vitest.config.ts"
];
const steps = [
  {
    name: "node_modules 链接完整性",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "repair-node-modules.mjs"), "check"]
  },
  {
    name: "架构红线（前端 legacy 列名）",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "check-arch-rules.mjs")]
  },
  {
    name: "契约 lint + 类型同步",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "contract.mjs"), "check"]
  },
  {
    name: "后端契约镜像一致性",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "sync-contracts.mjs"), "check"]
  },
  {
    name: "ESLint",
    cmd: process.execPath,
    args: [
      path.join(nm, "eslint", "bin", "eslint.js"),
      "--max-warnings",
      "0",
      ...SRC_GLOBS
    ]
  },
  {
    name: "Prettier 格式",
    cmd: process.execPath,
    args: [
      path.join(nm, "prettier", "bin", "prettier.cjs"),
      "--check",
      ...PRETTIER_GLOBS
    ]
  },
  {
    name: "类型检查（vue-tsc）",
    cmd: process.execPath,
    args: [
      path.join(nm, "vue-tsc", "bin", "vue-tsc.js"),
      "--noEmit",
      "--skipLibCheck"
    ]
  },
  {
    name: "adapter 单测（vitest）",
    cmd: process.execPath,
    args: [path.join(nm, "vitest", "vitest.mjs"), "run"]
  },
  {
    name: "工艺图逐字段对照（老 monitorConfig.xml，缺老仓则 SKIP）",
    cmd: process.execPath,
    args: [
      path.join(root, "scripts", "process-fidelity-scan.mjs"),
      "--md",
      path.join(root, ".verify", "out", "process-fidelity.md")
    ]
  },
  {
    name: "Mock E2E（本机 Prism）",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "mock-e2e.mjs")]
  },
  {
    name: "生产构建（vite build）",
    cmd: process.execPath,
    args: [path.join(nm, "vite", "bin", "vite.js"), "build"]
  },
  {
    name: "制品清单与校验值",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "build-artifact.mjs"), "--skip-build"]
  },
  {
    name: "隔离宿主路径/缓存自检",
    cmd: process.execPath,
    args: [path.join(root, "scripts", "serve-artifact.mjs"), "--once"]
  }
];
function run(step) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(step.cmd, step.args, { cwd: root, stdio: "inherit" });
    child.on("exit", code =>
      resolve({
        name: step.name,
        code: code ?? 1,
        ms: Date.now() - started
      })
    );
    child.on("error", error =>
      resolve({
        name: step.name,
        code: -1,
        ms: Date.now() - started,
        error: String(error)
      })
    );
  });
}
const results = [];
for (const step of steps) {
  console.log(`\n═══ ${step.name} ═══`);
  results.push(await run(step));
}
console.log("\n═══ 离线 CI 汇总 ═══");
for (const r of results) {
  const mark =
    r.code === 0
      ? "通过"
      : r.code === 3
        ? "跳过（缺前置素材）"
        : `失败（退出码 ${r.code}）`;
  console.log(
    `  ${(r.name + " ").padEnd(34, ".")} ${mark}  ${(r.ms / 1000).toFixed(1)}s`
  );
}
const failed = results.filter(r => r.code !== 0 && r.code !== 3);
const skipped = results.filter(r => r.code === 3);
if (failed.length) {
  console.error(
    `\n离线 CI 未通过：${failed.map(f => f.name).join("、")}。` +
      " 这里只跑离线环节，真实环境请另用 pnpm live:check。"
  );
  process.exit(1);
}
if (skipped.length) {
  console.log(
    `\n离线 CI 通过（${skipped.length} 步跳过：${skipped.map(s => s.name).join("、")}）。` +
      " 跳过项不计入「通过」，请勿据其判定已验收。"
  );
} else {
  console.log("\n离线 CI 全绿。");
}
