#!/usr/bin/env node
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SRC = join(root, "src");
const BASELINE_FILE = join(here, "arch-rules-baseline.json");
const EXTS = [".ts", ".tsx", ".vue"];
const SKIP_DIRS = new Set(["contracts-gen", "__tests__", "node_modules"]);
const SKIP_FILES = new Set(["fixtures.ts"]);
const LEGACY_TOKENS = [
  "Event_ID",
  "Is_Reg",
  "Is_Submit",
  "Task_Status",
  "Leak_Plan_ID",
  "Create_Time",
  "Event_Des",
  "User_Telphone",
  "LeakTime",
  "Generate_Task_Status"
];
function stripComments(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let mode = "code";
  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];
    if (mode === "code") {
      if (c === "/" && c2 === "/") {
        mode = "line";
        i += 2;
        continue;
      }
      if (c === "/" && c2 === "*") {
        mode = "block";
        i += 2;
        continue;
      }
      if (c === '"') {
        mode = "str";
        out += c;
        i++;
        continue;
      }
      if (c === "'") {
        mode = "char";
        out += c;
        i++;
        continue;
      }
      if (c === "`") {
        mode = "tmpl";
        out += c;
        i++;
        continue;
      }
      out += c;
      i++;
      continue;
    }
    if (mode === "line") {
      if (c === "\n") {
        mode = "code";
        out += c;
      }
      i++;
      continue;
    }
    if (mode === "block") {
      if (c === "*" && c2 === "/") {
        mode = "code";
        i += 2;
        continue;
      }
      if (c === "\n") out += c;
      i++;
      continue;
    }
    if (c === "\\") {
      out += c + (c2 === undefined ? "" : c2);
      i += 2;
      continue;
    }
    if (
      (mode === "str" && c === '"') ||
      (mode === "char" && c === "'") ||
      (mode === "tmpl" && c === "`")
    ) {
      out += c;
      mode = "code";
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}
function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      walk(join(dir, e.name), out);
    } else if (e.isFile() && EXTS.some(x => e.name.endsWith(x))) {
      if (SKIP_FILES.has(e.name)) continue;
      out.push(join(dir, e.name));
    }
  }
  return out;
}
function measure() {
  const files = walk(SRC);
  const byScope = {};
  const byToken = {};
  const byFile = {};
  let total = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const rel = relative(SRC, file).split(path.sep).join("/");
    const scope = rel.split("/")[0];
    const code = stripComments(text);
    for (const token of LEGACY_TOKENS) {
      const n = (code.match(new RegExp(token, "g")) || []).length;
      if (!n) continue;
      total += n;
      byScope[scope] = (byScope[scope] || 0) + n;
      byToken[token] = (byToken[token] || 0) + n;
      byFile[rel] = (byFile[rel] || 0) + n;
    }
  }
  return {
    measuredAt: new Date().toISOString().slice(0, 10),
    scannedFiles: files.length,
    legacyColumnRefs: total,
    byScope,
    byToken,
    byFile
  };
}
const args = process.argv.slice(2);
const now = measure();
if (args.includes("--update-baseline")) {
  if (existsSync(BASELINE_FILE)) {
    const old = JSON.parse(readFileSync(BASELINE_FILE, "utf8"));
    if (now.legacyColumnRefs > old.legacyColumnRefs) {
      console.error(
        `拒绝更新基线：当前 ${now.legacyColumnRefs} 高于旧基线 ${old.legacyColumnRefs}，红线不允许放宽。`
      );
      console.error("请先收敛新增的 legacy 列名引用，再更新基线。");
      process.exit(1);
    }
  }
  writeFileSync(BASELINE_FILE, JSON.stringify(now, null, 2) + "\n", "utf8");
  console.log(`红线基线已更新（只降不升）：${relative(root, BASELINE_FILE)}`);
  process.exit(0);
}
if (!existsSync(BASELINE_FILE)) {
  writeFileSync(BASELINE_FILE, JSON.stringify(now, null, 2) + "\n", "utf8");
  console.log(`未找到基线，已用当前值生成：${relative(root, BASELINE_FILE)}`);
  console.log("本次按「跳过」处理（退出码 3），请确认数值后重新提交。");
  process.exit(3);
}
const base = JSON.parse(readFileSync(BASELINE_FILE, "utf8"));
const delta = now.legacyColumnRefs - base.legacyColumnRefs;
const pass = delta <= 0;
if (args.includes("--json")) {
  console.log(
    JSON.stringify(
      {
        baselineDate: base.measuredAt,
        measuredAt: now.measuredAt,
        baseline: base.legacyColumnRefs,
        current: now.legacyColumnRefs,
        delta,
        pass,
        byScope: now.byScope,
        byToken: now.byToken
      },
      null,
      2
    )
  );
  process.exit(pass ? 0 : 1);
}
const pad = (s, n) => String(s).padEnd(n, " ");
console.log("");
console.log(`FE 架构红线 R4   ${now.measuredAt}   基线 ${base.measuredAt}`);
console.log("─".repeat(70));
console.log(
  "规则" +
    " ".repeat(30) +
    "基线" +
    " ".repeat(6) +
    "当前" +
    " ".repeat(6) +
    "结果"
);
console.log("─".repeat(70));
console.log(
  pad("R4 前端禁止新增 legacy 列名硬编码", 34) +
    pad(base.legacyColumnRefs, 10) +
    pad(`${now.legacyColumnRefs} (${delta >= 0 ? "+" : ""}${delta})`, 10) +
    (pass ? "PASS" : "FAIL")
);
console.log("─".repeat(70));
const scopes = Object.entries(now.byScope).sort((a, b) => b[1] - a[1]);
if (scopes.length) {
  console.log(
    `分布（扫描 ${now.scannedFiles} 个文件）：` +
      scopes.map(([k, v]) => `${k} ${v}`).join("  ")
  );
}
if (!pass) {
  console.log("");
  console.log(`越线 ${delta} 处。新增的 legacy 列名引用：`);
  const baseFiles = base.byFile || {};
  const offenders = Object.entries(now.byFile)
    .map(([f, n]) => ({ f, n, added: n - (baseFiles[f] || 0) }))
    .filter(x => x.added > 0)
    .sort((a, b) => b.added - a.added);
  for (const o of offenders.slice(0, 10)) {
    console.log(`  +${o.added}  src/${o.f}`);
  }
  console.log("");
  console.log(
    "修法：改用 src/contracts-gen 里生成的领域类型，或在本域 api.ts 适配层做一次映射，"
  );
  console.log("      不要把老库列名散到组件/modules 代码里。修完再提交。");
  console.log("");
  process.exit(1);
}
console.log("");
console.log("红线未突破。前端 legacy 列名引用未增长。");
console.log("");
process.exit(0);
