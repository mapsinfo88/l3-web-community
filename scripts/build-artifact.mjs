#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  rmdirSync,
  mkdirSync,
  copyFileSync,
  statSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
function flag(name) {
  return process.argv.includes(`--${name}`);
}
function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  const value = index !== -1 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}
const distDir = path.join(root, "dist");
const outDir = path.join(root, "artifact", `l3-web-${pkg.version}`);
function cleanDirBottomUp(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      cleanDirBottomUp(full);
      rmdirSync(full);
    } else {
      unlinkSync(full);
    }
  }
}
const maxChunkKb = Number(arg("max-chunk-kb", 1500));
function git(args) {
  const res = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return res.status === 0 ? res.stdout.trim() : "";
}
if (!flag("skip-build")) {
  console.log("构建 dist …");
  const res = spawnSync(
    process.execPath,
    [path.join(root, "node_modules", "vite", "bin", "vite.js"), "build"],
    { cwd: root, stdio: "inherit" }
  );
  if (res.status !== 0) {
    console.error("构建失败，未生成制品。");
    process.exit(res.status ?? 1);
  }
}
if (!existsSync(distDir)) {
  console.error(
    `没有 ${path.relative(root, distDir)}，先跑 pnpm artifact:build（不带 --skip-build）。`
  );
  process.exit(1);
}
const prodEnv = readFileSync(path.join(root, ".env.production"), "utf8");
const base = /^VITE_PUBLIC_PATH\s*=\s*(\S+)/m.exec(prodEnv)?.[1] ?? "/";
const routerMode =
  /^VITE_ROUTER_HISTORY\s*=\s*"?(\w+)"?/m.exec(prodEnv)?.[1] ?? "?";
function walk(dir, prefix = "") {
  const rows = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const rel = `${prefix}${name}`;
    if (statSync(full).isDirectory()) rows.push(...walk(full, `${rel}/`));
    else rows.push({ rel, full, bytes: statSync(full).size });
  }
  return rows;
}
const files = walk(distDir);
const sha256 = file =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
const entries = files.map(f => ({
  path: f.rel,
  bytes: f.bytes,
  sha256: sha256(f.full),
  immutable: /-[A-Za-z0-9_]{8,}\.(js|css|svg|png|jpg|woff2?)$/.test(f.rel)
}));
const indexHtml = readFileSync(path.join(distDir, "index.html"), "utf8");
const referenced = [...indexHtml.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map(m => m[1])
  .filter(href => href.startsWith(base));
const escaping = [...indexHtml.matchAll(/(?:src|href)="(\/[^"]+)"/g)]
  .map(m => m[1])
  .filter(ref => !ref.startsWith(base));
const jsAssets = entries.filter(e => e.path.endsWith(".js"));
const lazyChunks = jsAssets.filter(e => !e.path.startsWith("static/js/index-"));
const total = entries.reduce((sum, e) => sum + e.bytes, 0);
const oversize = entries.filter(e => e.bytes > maxChunkKb * 1024);
cleanDirBottomUp(outDir);
mkdirSync(path.join(outDir, "dist"), { recursive: true });
for (const f of files) {
  const target = path.join(outDir, "dist", f.rel);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(f.full, target);
}
writeFileSync(
  path.join(outDir, "MANIFEST.sha256"),
  entries.map(e => `${e.sha256}  dist/${e.path}`).join("\n") + "\n",
  "utf8"
);
const artifact = {
  name: pkg.name,
  version: pkg.version,
  builtAt: new Date().toISOString(),
  node: process.version,
  commit: git(["rev-parse", "--short", "HEAD"]) || "no-git",
  dirty: git(["status", "--porcelain"]) !== "",
  base,
  routerHistory: routerMode,
  fileCount: entries.length,
  totalBytes: total,
  entryAssets: referenced.map(href => href.slice(base.length)),
  lazyChunkCount: lazyChunks.length,
  lazyChunks: lazyChunks.map(e => ({ path: e.path, bytes: e.bytes })),
  immutableCount: entries.filter(e => e.immutable).length,
  overMaxChunk: oversize.map(e => ({ path: e.path, bytes: e.bytes })),
  assets: entries.map(({ path: p, bytes, sha256: h, immutable }) => ({
    path: p,
    bytes,
    sha256: h,
    immutable
  }))
};
writeFileSync(
  path.join(outDir, "artifact.json"),
  JSON.stringify(artifact, null, 2) + "\n",
  "utf8"
);
console.log(`\n制品：${path.relative(root, outDir)}`);
console.log(
  `  版本 ${pkg.version}  提交 ${artifact.commit}${artifact.dirty ? "（工作区有未提交改动）" : ""}`
);
console.log(
  `  base ${base}  路由 ${routerMode}  文件 ${entries.length} 个  合计 ${(total / 1024 / 1024).toFixed(2)} MB`
);
console.log(
  `  入口引用 ${artifact.entryAssets.length} 个资源，懒加载 chunk ${lazyChunks.length} 个`
);
if (escaping.length) {
  console.error(
    `  [错误] index.html 里有不落在 base 下的绝对路径，拷到子目录会 404：\n    ${escaping.join("\n    ")}`
  );
}
if (!lazyChunks.length) {
  console.error("  [错误] 没有任何懒加载 chunk，路由是打进单个 bundle 的。");
}
for (const e of oversize) {
  console.log(
    `  [注意] ${e.path} 有 ${(e.bytes / 1024).toFixed(0)} KB，超过 --max-chunk-kb=${maxChunkKb}`
  );
}
if (escaping.length || !lazyChunks.length) process.exit(1);
console.log(
  `\n校验值：${path.relative(root, path.join(outDir, "MANIFEST.sha256"))}`
);
console.log("下一步：pnpm artifact:serve -- --once 在隔离宿主里验路径与缓存。");
