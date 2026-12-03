#!/usr/bin/env node
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
function flag(name) {
  return process.argv.includes(`--${name}`);
}
function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  const value = index !== -1 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}
const artifactRoot = path.join(root, "artifact");
if (!existsSync(artifactRoot)) {
  console.error("还没有制品，先跑 pnpm artifact:build。");
  process.exit(1);
}
const dirs = readdirSync(artifactRoot, { withFileTypes: true })
  .filter(d => d.isDirectory() && d.name.startsWith("l3-web-"))
  .map(d => d.name)
  .sort();
if (!dirs.length) {
  console.error(
    `artifact/ 下没有 l3-web-* 制品目录，先跑 pnpm artifact:build。`
  );
  process.exit(1);
}
const chosen = path.join(artifactRoot, dirs[dirs.length - 1]);
const meta = JSON.parse(
  readFileSync(path.join(chosen, "artifact.json"), "utf8")
);
const distDir = path.join(chosen, "dist");
const base = meta.base.endsWith("/") ? meta.base : `${meta.base}/`;
const port = Number(arg("port", process.env.L3_ARTIFACT_PORT ?? 4180));
const host = arg("host", "127.0.0.1");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8"
};
function toFile(urlPath) {
  if (!urlPath.startsWith(base)) return null;
  const rel = decodeURIComponent(urlPath.slice(base.length));
  if (rel === "" || rel === "/") return "index.html";
  const full = path.resolve(distDir, rel);
  if (full !== distDir && !full.startsWith(distDir + path.sep)) return null;
  return path.relative(distDir, full).split(path.sep).join("/");
}
const server = createServer(async (req, res) => {
  const urlPath = new URL(req.url, `http://${host}:${port}`).pathname;
  const rel = toFile(urlPath);
  if (rel === null) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`404  ${urlPath} 不在 base ${base} 下\n`);
    return;
  }
  const full = path.join(distDir, rel);
  try {
    const info = await stat(full);
    if (info.isDirectory())
      throw Object.assign(new Error("dir"), { code: "ENOENT" });
    const body = await readFile(full);
    const ext = path.extname(full);
    const immutable = /-[A-Za-z0-9_]{8,}\.(js|css|svg|png|jpg|woff2?)$/.test(
      rel
    );
    res.writeHead(200, {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Length": body.length,
      "Cache-Control": immutable
        ? "public, max-age=31536000, immutable"
        : "no-cache",
      ETag: `"${info.size}-${info.mtimeMs.toString(36)}"`
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`404  ${urlPath}\n`);
  }
});
function check(urlPath) {
  return fetch(`http://${host}:${port}${urlPath}`).then(async res => {
    const body = res.status === 200 ? await res.text() : "";
    return { urlPath, status: res.status, res, body };
  });
}
async function selfCheck() {
  const problems = [];
  const say = (ok, line) => console.log(`  ${ok ? "✓" : "✗"} ${line}`);
  console.log(`\n隔离宿主自检  http://${host}:${port}${base}`);
  const entry = await check(base);
  say(
    entry.status === 200,
    `base 根路径 → ${entry.status}（应为 200，直出 index.html）`
  );
  if (entry.status !== 200) problems.push(`${base} 取不到入口页`);
  if (
    !entry.body.includes(`<script type="module"`) ||
    !entry.body.includes(`${base}static/`)
  ) {
    problems.push("入口页里的资源引用没带 base 前缀");
  }
  const outside = await check("/");
  say(
    outside.status === 404,
    `base 之外 / → ${outside.status}（应为 404，证明按前缀隔离）`
  );
  if (outside.status !== 404) problems.push("base 之外的路径不该能取到入口页");
  const traversal = await check(`${base}../../package.json`);
  say(
    traversal.status === 404,
    `路径穿越 ${base}../../package.json → ${traversal.status}（应为 404）`
  );
  if (traversal.status !== 404) problems.push("静态宿主能被穿越到 dist 之外");
  let assetOk = 0;
  let cacheOk = 0;
  for (const asset of meta.assets.filter(a =>
    /^(static\/|gis\/|index\.html|platform-config\.json|favicon\.ico|logo\.svg)/.test(
      a.path
    )
  )) {
    const res = await check(
      `${base}${asset.path.split("/").map(encodeURIComponent).join("/")}`
    );
    if (res.status === 200) assetOk += 1;
    else problems.push(`制品文件取不到：${asset.path} → ${res.status}`);
    const cc = res.res.headers.get("cache-control") ?? "";
    const shouldImmutable = asset.immutable === true;
    const isImmutable = cc.includes("immutable");
    if (isImmutable === shouldImmutable) cacheOk += 1;
    else
      problems.push(
        `${asset.path} 缓存头 ${cc || "(无)"}，期望 ${shouldImmutable ? "immutable" : "no-cache"}`
      );
  }
  say(
    assetOk === meta.fileCount,
    `清单里 ${meta.fileCount} 个文件全部可取（实得 ${assetOk}），缓存头正确 ${cacheOk} 个`
  );
  const deep = await check(`${base}static/portal/whatever`);
  say(
    deep.status === 404,
    `hash 路由不需要服务端回落：深链子路径 → ${deep.status}`
  );
  if (problems.length) {
    console.error("\n自检发现的问题：");
    for (const p of problems) console.error(`  - ${p}`);
    return false;
  }
  console.log("\n自检通过：路径、缓存与 base 一致。");
  return true;
}
server.listen(port, host, async () => {
  console.log(
    `服务制品 ${path.relative(root, chosen)}\n挂载前缀 ${base}（版本 ${meta.version}，提交 ${meta.commit}）`
  );
  const ok = await selfCheck();
  if (flag("once")) {
    server.close();
    if (!ok) process.exit(1);
    console.log("（--once：已关闭宿主）");
    return;
  }
  console.log(
    `\n宿主保持运行中。手工核对：\n  http://${host}:${port}${base}\n按 Ctrl-C 退出。`
  );
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
