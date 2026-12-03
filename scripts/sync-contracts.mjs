import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const wsRoot = path.resolve(import.meta.dirname, "..", "..");
const TRUTH = path.join(wsRoot, "l3-web", "contracts");
const MIRROR = path.join(wsRoot, "l3water", "contracts");
const FE_ONLY = [
  "bpm-design.openapi.yaml",
  "l3-legacy.openapi.yaml",
  "legacy-inventory.yaml",
  "consumption.yaml"
];
const MIRROR_ONLY = ["bpm-adapter.openapi.yaml"];
const sha = p =>
  crypto
    .createHash("sha256")
    .update(fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n"))
    .digest("hex");
function mirroredFiles() {
  const yaml = fs
    .readdirSync(TRUTH)
    .filter(f => f.endsWith(".yaml") && !FE_ONLY.includes(f))
    .sort();
  const notesDir = path.join(TRUTH, "notes");
  const notes = fs.existsSync(notesDir)
    ? fs
        .readdirSync(notesDir)
        .filter(f => f.endsWith(".md"))
        .sort()
        .map(f => `notes/${f}`)
    : [];
  return [...yaml, ...notes, "VERSION"];
}
const command = process.argv[2] ?? "check";
if (!["check", "write"].includes(command)) {
  console.error(`未知命令 "${command}"，可用：check | write`);
  process.exit(2);
}
let drift = 0;
const rows = [];
for (const f of mirroredFiles()) {
  const src = path.join(TRUTH, f);
  const dst = path.join(MIRROR, f);
  const exists = fs.existsSync(dst);
  const same = exists && sha(src) === sha(dst);
  rows.push({ f, state: !exists ? "缺失" : same ? "一致" : "漂移" });
  if (!exists || !same) drift++;
  if (command === "write" && (!exists || !same)) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}
const width = Math.max(...rows.map(r => r.f.length));
for (const r of rows) console.log(`  ${r.f.padEnd(width)}  ${r.state}`);
for (const f of MIRROR_ONLY) {
  if (fs.existsSync(path.join(MIRROR, f))) {
    console.log(`  ${f.padEnd(width)}  镜像独占（未迁真源，保留不动）`);
  }
}
console.log(
  command === "write"
    ? `\n已按真源覆盖 ${drift} 个文件；镜像目录不要手工编辑，改契约请改 l3-web/contracts。`
    : drift === 0
      ? "\n镜像与真源一致。"
      : `\n镜像漂移 ${drift} 个文件，执行：node scripts/sync-contracts.mjs write`
);
process.exit(command === "check" && drift > 0 ? 1 : 0);
