import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const nm = path.resolve(import.meta.dirname, "..", "node_modules");
const store = path.join(nm, ".pnpm");
const semver = (() => {
  try {
    return createRequire(import.meta.url)("semver");
  } catch {
    return null;
  }
})();
const storeEntries = fs.readdirSync(store);
function pkgVersion(dir) {
  const f = path.join(dir, "package.json");
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(fs.readFileSync(f, "utf8")).version ?? null;
  } catch {
    return null;
  }
}
function pkgDeps(dir) {
  const f = path.join(dir, "package.json");
  if (!fs.existsSync(f)) return null;
  try {
    return JSON.parse(fs.readFileSync(f, "utf8")).dependencies ?? {};
  } catch {
    return null;
  }
}
function storeCandidates(dep) {
  const prefix = dep.replace("/", "+") + "@";
  const hits = [];
  for (const entry of storeEntries) {
    if (!entry.startsWith(prefix)) continue;
    const m = /^(\d+\.\d+\.\d+(?:[-.0-9A-Za-z]*)?)/.exec(
      entry.slice(prefix.length)
    );
    if (!m) continue;
    const real = path.join(store, entry, "node_modules", dep);
    if (pkgVersion(real) === m[1]) hits.push({ version: m[1], dir: real });
  }
  return hits;
}
function satisfies(range, version) {
  if (!version) return null;
  if (semver?.satisfies) {
    try {
      return semver.satisfies(version, range, { includePrerelease: true });
    } catch {}
  }
  const [MA, MI, PA] = version.split("-")[0].split(".").map(Number);
  const bare = range
    .replace(/^[\^~>=<]*/, "")
    .split(".")
    .map(Number);
  if (range.startsWith("^"))
    return bare[0] === 0
      ? MI === (bare[1] ?? 0) && PA >= (bare[2] ?? 0)
      : MA === bare[0];
  if (range.startsWith("~")) return MA === bare[0] && MI === (bare[1] ?? 0);
  if (/^\d+\.\d+\.\d+/.test(range)) return version.startsWith(range);
  return null;
}
function resolveDependency(fromDir, dep) {
  let dir = fs.realpathSync(fromDir);
  while (true) {
    const candidate = path.join(dir, "node_modules", dep);
    if (fs.existsSync(path.join(candidate, "package.json"))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
function topEntries() {
  const out = [];
  for (const d of fs.readdirSync(nm)) {
    if (d.startsWith(".") || d === "node_modules") continue;
    if (d.startsWith("@")) {
      for (const s of fs.readdirSync(path.join(nm, d))) out.push(`${d}/${s}`);
    } else out.push(d);
  }
  return out;
}
function pkgDirsIn(dir) {
  const out = [];
  for (const child of fs.readdirSync(dir)) {
    if (child === "node_modules" || child.startsWith(".")) continue;
    if (child.startsWith("@")) {
      for (const s of fs.readdirSync(path.join(dir, child)))
        out.push(`${child}/${s}`);
    } else out.push(child);
  }
  return out;
}
const command = process.argv[2] ?? "check";
if (!["check", "repair"].includes(command)) {
  console.error(`未知命令 "${command}"，可用：check | repair`);
  process.exit(2);
}
const broken = [];
for (const entry of topEntries()) {
  const entryDir = path.join(nm, entry);
  const deps = pkgDeps(entryDir);
  if (!deps) continue;
  for (const [dep, range] of Object.entries(deps)) {
    if (range.startsWith("npm:")) continue;
    const resolved = resolveDependency(entryDir, dep);
    if (
      satisfies(
        range,
        pkgVersion(resolved ?? path.join(nm, dep)) ?? "0.0.0"
      ) !== false
    )
      continue;
    const override = path.join(nm, entry, "node_modules", dep);
    const best = fs.existsSync(override)
      ? null
      : storeCandidates(dep)
          .filter(c => satisfies(range, c.version) !== false)
          .sort((a, b) => (a.version < b.version ? 1 : -1))[0];
    broken.push({
      entry,
      link: path.join(entry, "node_modules", dep),
      dep,
      range,
      best
    });
  }
}
const deep = [];
for (const entry of storeEntries) {
  const nmDir = path.join(store, entry, "node_modules");
  if (!fs.existsSync(nmDir)) continue;
  const pkgDirs = [];
  for (const child of fs.readdirSync(nmDir)) {
    if (child === "node_modules" || child.startsWith(".")) continue;
    if (child.startsWith("@")) {
      for (const s of fs.readdirSync(path.join(nmDir, child)))
        pkgDirs.push(`${child}/${s}`);
    } else pkgDirs.push(child);
  }
  for (const rel of pkgDirs) {
    const packageDir = path.join(nmDir, rel);
    const deps = pkgDeps(packageDir);
    if (!deps) continue;
    for (const [dep, range] of Object.entries(deps)) {
      if (range.startsWith("npm:")) continue;
      const resolved = resolveDependency(packageDir, dep);
      if (
        satisfies(
          range,
          pkgVersion(resolved ?? path.join(nm, dep)) ?? "0.0.0"
        ) !== false
      )
        continue;
      const best = storeCandidates(dep)
        .filter(c => satisfies(range, c.version) !== false)
        .sort((a, b) => (a.version < b.version ? 1 : -1))[0];
      deep.push({
        link: path.join(
          ".pnpm",
          entry,
          "node_modules",
          rel,
          "node_modules",
          dep
        ),
        dep,
        range,
        best
      });
    }
  }
}
const nested = [];
for (const entry of topEntries()) {
  const overrideDir = path.join(nm, entry, "node_modules");
  if (!fs.existsSync(overrideDir)) continue;
  for (const rel of pkgDirsIn(overrideDir)) {
    const deps = pkgDeps(path.join(overrideDir, rel));
    if (!deps) continue;
    for (const [dep, range] of Object.entries(deps)) {
      if (range.startsWith("npm:")) continue;
      if (fs.existsSync(path.join(overrideDir, rel, "node_modules", dep)))
        continue;
      if (fs.existsSync(path.join(overrideDir, dep))) continue;
      if (satisfies(range, pkgVersion(path.join(nm, dep)) ?? "0.0.0") !== false)
        continue;
      const best = storeCandidates(dep)
        .filter(c => satisfies(range, c.version) !== false)
        .sort((a, b) => (a.version < b.version ? 1 : -1))[0];
      nested.push({
        link: path.join(entry, "node_modules", rel, "node_modules", dep),
        dep,
        range,
        best
      });
    }
  }
}
const all = broken.concat(deep, nested);
for (const b of all) {
  const tag = b.best ? `可补 ${b.best.version}` : "存储里没有满足范围的另一版";
  console.log(`  ${b.link}  ←  ${b.dep}@${b.range}  ${tag}`);
  if (command === "repair" && b.best) {
    const link = path.join(nm, b.link);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    try {
      fs.symlinkSync(b.best.dir, link, "junction");
      console.log(`     + junction ${path.relative(nm, link)}`);
    } catch (error) {
      if (error?.code === "EEXIST")
        console.log(`     = 已存在 ${path.relative(nm, link)}`);
      else throw error;
    }
  }
}
const fixable = all.filter(b => b.best).length;
const hint =
  command === "repair"
    ? `已补 ${fixable} 个。`
    : all.length
      ? "执行：node scripts/repair-node-modules.mjs repair"
      : "";
console.log(
  `\n错位依赖 ${all.length} 个（顶层 ${broken.length} / 存储内缺失 ${deep.length} / 嵌套覆盖 ${nested.length}），其中 ${fixable} 个可由 .pnpm 存储补齐。${hint}`
);
process.exit(command === "check" && all.length > 0 ? 1 : 0);
