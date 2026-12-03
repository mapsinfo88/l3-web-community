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
const contractsDir = path.join(root, "contracts");
function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  const value = index !== -1 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}
const port = Number(arg("port", process.env.L3_MOCK_PORT ?? 4010));
const host = arg("host", "127.0.0.1");
const readyTimeout = Number(
  arg("ready-timeout", process.env.L3_MOCK_READY_TIMEOUT ?? 120000)
);
const specs = listSpecFiles(contractsDir);
if (!specs.length) {
  console.error("contracts/ 下没有 *.openapi.yaml，起不了 mock。");
  process.exit(1);
}
function scenariosOf(specPath) {
  const doc = yaml.load(readFileSync(specPath, "utf8"), { json: true });
  const rows = [];
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const [method, op] of Object.entries(item)) {
      if (!op || typeof op !== "object" || method === "parameters") continue;
      for (const [status, response] of Object.entries(op.responses ?? {})) {
        for (const [mediaType, media] of Object.entries(
          response?.content ?? {}
        )) {
          for (const [name, example] of Object.entries(media?.examples ?? {})) {
            rows.push({
              call: `${method.toUpperCase()} ${route}`,
              status,
              mediaType,
              example: name,
              summary: example?.summary ?? ""
            });
          }
        }
      }
    }
  }
  return rows;
}
function probe() {
  return new Promise(resolve => {
    const req = http.get(
      { host, port, path: "/vdms/monnitor/selectMonitorAll.do", timeout: 1500 },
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
async function waitForReady(timeoutMs = 120000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await probe()) return true;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}
const prismEntry = require.resolve("@stoplight/prism-cli/dist/index.js");
const child = spawn(
  process.execPath,
  [
    prismEntry,
    "mock",
    writeMergedSpec(specs),
    "--host",
    host,
    "--port",
    String(port)
  ],
  { stdio: "inherit" }
);
child.on("exit", code => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
console.log("\n可用样例（Prefer 头）：");
for (const row of specs.flatMap(scenariosOf)) {
  const prefer =
    row.status === "200"
      ? `example=${row.example}`
      : `code=${row.status}, example=${row.example}`;
  const accept =
    row.mediaType === "text/html" ? "  [需 Accept: text/html]" : "";
  console.log(
    `  ${row.call.padEnd(46)} ${row.status} ${row.mediaType.padEnd(15)} Prefer: ${prefer.padEnd(30)}${accept}${row.summary ? `\n${" ".repeat(4)}—— ${row.summary}` : ""}`
  );
}
if (await waitForReady(readyTimeout)) {
  console.log(
    [
      "",
      `mock 已就绪：http://${host}:${port}`,
      `Vite 侧：.env.development 设 VITE_API_MODE=mock、VITE_MOCK_TARGET=http://${host}:${port}`,
      "注意：Prism 不复现老系统的 Cookie 会话，",
      "会话失效要手工触发：Accept: text/html + Prefer: example=session-expired"
    ].join("\n")
  );
} else {
  console.error(
    `\nmock 在 ${Math.round(readyTimeout / 1000)}s 内没有响应，检查端口 ${port} 是否被占用，或用 --ready-timeout 放宽等待。`
  );
  child.kill();
  process.exit(1);
}
