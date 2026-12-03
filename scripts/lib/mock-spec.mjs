import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import yaml from "js-yaml";
const SHADOWED_BY = "x-l3-shadowed-by";
export function listSpecFiles(contractsDir) {
  return readdirSync(contractsDir)
    .filter(name => name.endsWith(".openapi.yaml"))
    .sort()
    .map(name => path.join(contractsDir, name));
}
function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (key !== "description") out[key] = canonicalValue(value[key]);
    }
    return out;
  }
  return value;
}
function structuralKey(value) {
  return JSON.stringify(canonicalValue(value));
}
function shadowTarget(item) {
  const targets = Object.values(item ?? {})
    .filter(op => op && typeof op === "object" && op[SHADOWED_BY] !== undefined)
    .map(op => String(op[SHADOWED_BY]).trim());
  if (targets.length === 0) return null;
  const unique = new Set(targets);
  return unique.size === 1 ? targets[0] : null;
}
function targetsLabel(target, label) {
  return path.basename(target) === path.basename(label);
}
export function writeMergedSpec(specPaths) {
  if (specPaths.length === 0)
    throw new Error("没有可合并的契约文件（*.openapi.yaml）。");
  const merged = {
    openapi: "3.0.3",
    info: { title: "l3 mock", version: "0" },
    paths: {},
    components: { schemas: {} }
  };
  const ownerOf = new Map();
  let shadowedCount = 0;
  for (const specPath of specPaths) {
    const label = path.basename(specPath);
    const doc = yaml.load(readFileSync(specPath, "utf8"), { json: true });
    for (const [route, item] of Object.entries(doc.paths ?? {})) {
      const existing = merged.paths[route];
      if (!existing) {
        merged.paths[route] = item;
        ownerOf.set(route, label);
        continue;
      }
      if (structuralKey(existing) === structuralKey(item)) continue;
      const target = shadowTarget(item);
      const existingTarget = shadowTarget(existing);
      if (target && targetsLabel(target, ownerOf.get(route))) {
        shadowedCount += 1;
        continue;
      }
      if (existingTarget && targetsLabel(existingTarget, label)) {
        merged.paths[route] = item;
        ownerOf.set(route, label);
        shadowedCount += 1;
        continue;
      }
      throw new Error(
        `路径定义冲突：${route}（${ownerOf.get(route)} 与 ${label} 声明不等价，` +
          `也没有一份写明 ${SHADOWED_BY} 指向对方）`
      );
    }
    for (const [kind, value] of Object.entries(doc.components ?? {})) {
      merged.components[kind] ??= {};
      for (const [name, schema] of Object.entries(value ?? {})) {
        const existing = merged.components[kind][name];
        if (existing) {
          if (structuralKey(existing) !== structuralKey(schema))
            throw new Error(`components.${kind} 定义冲突：${name}`);
          continue;
        }
        merged.components[kind][name] = schema;
      }
    }
  }
  const target = path.join(tmpdir(), "l3-prism-merged.openapi.yaml");
  writeFileSync(target, yaml.dump(merged, { lineWidth: -1 }));
  console.log(
    `Mock 契约合并：${Object.keys(merged.paths).length} 条路径进 Prism` +
      (shadowedCount
        ? `，另有 ${shadowedCount} 条按 x-l3-shadowed-by 让位（待 #51 对接）`
        : "")
  );
  return target;
}
