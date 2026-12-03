#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import yaml from "js-yaml";
import { listSpecFiles, writeMergedSpec } from "./lib/mock-spec.mjs";
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  const value = index !== -1 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}
const host = arg("host", "127.0.0.1");
const port = Number(arg("port", process.env.L3_MOCK_PORT ?? 4010));
const baseUrl = `http://${host}:${port}`;
const specs = listSpecFiles(path.join(root, "contracts"));
if (!specs.length) {
  console.error("contracts/ 下没有 *.openapi.yaml，跑不了 mock E2E。");
  process.exit(1);
}
function firstGetRoute(specPath) {
  const doc = yaml.load(readFileSync(specPath, "utf8"), { json: true });
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const [method, op] of Object.entries(item)) {
      if (method === "get" && op && typeof op === "object") return route;
    }
  }
  return "/";
}
const probePath = firstGetRoute(specs[0]);
function probe() {
  return new Promise(resolve => {
    const req = http.get(
      { host, port, path: probePath, timeout: 1500 },
      res => {
        res.resume();
        resolve(true);
      }
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}
async function waitForReady(timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await probe()) return true;
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  return false;
}
const prism = spawn(
  process.execPath,
  [
    require.resolve("@stoplight/prism-cli/dist/index.js"),
    "mock",
    writeMergedSpec(specs),
    "--host",
    host,
    "--port",
    String(port)
  ],
  { stdio: ["ignore", "ignore", "inherit"] }
);
let prismExitCode = null;
prism.on("exit", code => {
  prismExitCode = code;
});
function cleanup(code) {
  if (prismExitCode === null) prism.kill("SIGTERM");
  process.exit(code);
}
const readyTimeoutMs = Number(
  arg("ready-timeout", process.env.L3_MOCK_READY_TIMEOUT ?? 300000)
);
if (!(await waitForReady(readyTimeoutMs))) {
  console.error(
    `\nPrism 在 ${readyTimeoutMs / 1000}s 内没起来（${baseUrl}，探针 ${probePath}）。` +
      (prismExitCode === null ? "" : ` 进程已退出，退出码 ${prismExitCode}。`) +
      " 端口被占就换一个：pnpm test:mock-e2e -- --port 4100"
  );
  cleanup(1);
}
const vitestEntry = path.join(root, "node_modules", "vitest", "vitest.mjs");
const target = path.join(
  "src",
  "api",
  "adapters",
  "__tests__",
  "mockE2e.test.ts"
);
console.log(`\nmock 就绪：${baseUrl} —— 开始跑 ${target}\n`);
const child = spawn(
  process.execPath,
  [vitestEntry, "run", target, "--reporter=default"],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, L3_MOCK_URL: baseUrl, VITE_API_MODE: "mock" }
  }
);
child.on("exit", code => {
  console.log(`\nmock E2E 结束，退出码 ${code}；正在收掉 Prism。`);
  cleanup(code ?? 1);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
    cleanup(130);
  });
}
