#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";
import Ajv from "ajv";
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const contractsDir = path.join(root, "contracts");
const genDir = path.join(root, "src", "contracts-gen");
const ORIGIN_VALUES = ["verified", "proposed", "corrected", "new"];
const READ_WRITE_VALUES = ["read", "write", "navigation"];
const IDENTITY_VALUES = ["anonymous", "session", "unknown"];
const REQUIRED_OP_KEYS = [
  "x-l3-origin",
  "x-l3-read-write",
  "x-l3-identity",
  "x-l3-evidence",
  "x-l3-legacy-call-site"
];
const CONSUMPTION_KINDS = ["data", "navigation"];
const CONSUMPTION_STATUS = [
  "contract-ready",
  "pending-survey",
  "do-not-consume-as-data"
];
const HTTP_METHODS = ["get", "post", "put", "delete", "patch"];
const COMPONENT_KINDS = [
  "schemas",
  "responses",
  "parameters",
  "examples",
  "requestBodies",
  "headers",
  "securitySchemes",
  "links",
  "callbacks"
];
const SHADOWED_BY = "x-l3-shadowed-by";
const LOGIN_MARKER = "go2Login.do";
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
const errors = [];
const warnings = [];
const stats = {
  contracts: 0,
  operations: 0,
  verified: 0,
  corrected: 0,
  proposed: 0,
  created: 0,
  examples: 0,
  consumed: 0,
  pending: 0,
  shadowed: 0
};
function fail(where, message) {
  errors.push(`${where}: ${message}`);
}
function soft(where, message) {
  warnings.push(`${where}: ${message}`);
}
function rel(file) {
  return path.relative(root, file).replace(/\\/g, "/");
}
function contractFiles() {
  return readdirSync(contractsDir)
    .filter(name => name.endsWith(".openapi.yaml"))
    .sort()
    .map(name => path.join(contractsDir, name));
}
function loadYaml(file) {
  return yaml.load(readFileSync(file, "utf8"), { filename: file, json: true });
}
function resolveRef(doc, ref) {
  const segments = ref.replace(/^#\/?/, "").split("/");
  let cursor = doc;
  for (const segment of segments) {
    cursor = cursor?.[segment];
    if (cursor === undefined) throw new Error(`无法解析 $ref：${ref}`);
  }
  return cursor;
}
function collectLocalRefs(node, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectLocalRefs(item, out);
    return out;
  }
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" && typeof value === "string" && value.startsWith("#"))
        out.push(value);
      else collectLocalRefs(value, out);
    }
  }
  return out;
}
const DRAFT7_FORMATS = new Set([
  "date-time",
  "date",
  "time",
  "duration",
  "email",
  "hostname",
  "idn-email",
  "idn-hostname",
  "ipv4",
  "ipv6",
  "regex",
  "uri",
  "uri-reference",
  "uuid"
]);
function toJsonSchema(node, doc, seen = new Set()) {
  if (Array.isArray(node))
    return node.map(item => toJsonSchema(item, doc, seen));
  if (!node || typeof node !== "object") return node;
  if (typeof node.$ref === "string") {
    if (seen.has(node.$ref)) return {};
    return toJsonSchema(
      resolveRef(doc, node.$ref),
      doc,
      new Set([...seen, node.$ref])
    );
  }
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (
      [
        "example",
        "examples",
        "discriminator",
        "externalDocs",
        "xml",
        "nullable",
        "format"
      ].includes(key)
    ) {
      if (key === "format" && DRAFT7_FORMATS.has(String(value)))
        out.format = value;
      continue;
    }
    if (key.startsWith("x-l3-")) continue;
    if (key === "type" && node.nullable === true) {
      out.type = Array.isArray(value)
        ? [...new Set([...value, "null"])]
        : [value, "null"];
      continue;
    }
    if (key === "properties") {
      out.properties = Object.fromEntries(
        Object.entries(value).map(([k, v]) => [k, toJsonSchema(v, doc, seen)])
      );
      continue;
    }
    if (key === "items" || key === "additionalProperties") {
      out[key] = toJsonSchema(value, doc, seen);
      continue;
    }
    if (["allOf", "oneOf", "anyOf"].includes(key)) {
      const branches = value.map(item => toJsonSchema(item, doc, seen));
      out[key] = branches;
      if (node.nullable === true && key === "allOf") {
        out.anyOf = [...branches, { type: "null" }];
        delete out.allOf;
      }
      continue;
    }
    out[key] = value;
  }
  return out;
}
function buildAjv() {
  const ajv = new Ajv({ strict: false, allErrors: true });
  const cache = new Map();
  return {
    compile(schema) {
      const key = JSON.stringify(schema);
      if (!cache.has(key)) cache.set(key, ajv.compile(schema));
      return cache.get(key);
    },
    errorsText: list => ajv.errorsText(list, { separator: "；" })
  };
}
function eachOperation(doc, run) {
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    for (const [method, op] of Object.entries(item)) {
      if (!op || typeof op !== "object" || method === "parameters") continue;
      run(route, method, op);
    }
  }
}
function validateExamples(doc, label, ajv) {
  eachOperation(doc, (route, method, op) => {
    const opLabel = `${label} ${method.toUpperCase()} ${route} (${op.operationId})`;
    for (const [status, response] of Object.entries(op.responses ?? {})) {
      for (const [mediaType, media] of Object.entries(
        response?.content ?? {}
      )) {
        if (!media?.examples) continue;
        const validator = media.schema
          ? ajv.compile(toJsonSchema(media.schema, doc))
          : null;
        for (const [name, example] of Object.entries(media.examples)) {
          stats.examples += 1;
          if (!validator) continue;
          const value = example?.value;
          if (!validator(value)) {
            fail(
              `${opLabel} 响应 ${status}/${mediaType} 样例 "${name}"`,
              `不符合自身 schema：${ajv.errorsText(validator.errors)}`
            );
          }
        }
      }
    }
  });
}
function lintContract(file, loaded) {
  const doc = loaded ?? loadYaml(file);
  const label = rel(file);
  stats.contracts += 1;
  const operationIds = new Set();
  if (doc.openapi !== "3.0.3") {
    fail(
      label,
      `openapi 必须是 3.0.3（Prism 5.12 对 3.1 支持不稳），实际是 ${doc.openapi}`
    );
  }
  if (!doc.info?.title || !doc.info?.version) {
    fail(label, "info.title / info.version 缺失");
  }
  if (!doc.servers?.length) {
    fail(label, "servers 缺失：契约要写明同源部署 + /vdms 前缀这个挂载方式");
  }
  for (const kind of Object.keys(doc.components ?? {})) {
    if (COMPONENT_KINDS.includes(kind)) continue;
    fail(
      label,
      kind.startsWith("/")
        ? `components 下出现路由键 ${kind}：这段路由错嵌在 components 里，paths 没收到它`
        : `components 下出现非法分组 ${kind}（只认 ${COMPONENT_KINDS.join(" / ")}）`
    );
  }
  for (const ref of new Set(collectLocalRefs(doc))) {
    try {
      resolveRef(doc, ref);
    } catch {
      fail(label, `悬空 $ref：${ref}`);
    }
  }
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    if (!route.startsWith("/vdms/")) {
      fail(
        label,
        `路径 ${route} 没有 /vdms 前缀：老系统挂在 /vdms 上下文，前端代理也按此前缀`
      );
    }
    for (const [method, op] of Object.entries(item)) {
      if (!op || typeof op !== "object" || method === "parameters") continue;
      if (!HTTP_METHODS.includes(method)) {
        fail(label, `${route} 出现不支持的方法 ${method}`);
        continue;
      }
      stats.operations += 1;
      const opLabel = `${label} ${method.toUpperCase()} ${route}`;
      if (!op.operationId) {
        fail(opLabel, "缺 operationId：请求策略、类型生成、消费清单都按它索引");
      } else if (operationIds.has(op.operationId)) {
        fail(opLabel, `operationId ${op.operationId} 重复`);
      } else {
        operationIds.add(op.operationId);
      }
      if (!op.summary) fail(opLabel, "缺 summary");
      for (const key of REQUIRED_OP_KEYS) {
        if (op[key] === undefined || op[key] === null || op[key] === "") {
          fail(
            opLabel,
            `缺 ${key}：每个接口都要写明来源、读写性、身份要求、证据与老调用点`
          );
        }
      }
      if (op["x-l3-origin"] && !ORIGIN_VALUES.includes(op["x-l3-origin"])) {
        fail(opLabel, `x-l3-origin 只能是 ${ORIGIN_VALUES.join("/")}`);
      }
      if (
        op["x-l3-read-write"] &&
        !READ_WRITE_VALUES.includes(op["x-l3-read-write"])
      ) {
        fail(opLabel, `x-l3-read-write 只能是 ${READ_WRITE_VALUES.join("/")}`);
      }
      if (
        op["x-l3-identity"] &&
        !IDENTITY_VALUES.includes(op["x-l3-identity"])
      ) {
        fail(opLabel, `x-l3-identity 只能是 ${IDENTITY_VALUES.join("/")}`);
      }
      const origin = op["x-l3-origin"];
      if (origin === "verified" || origin === "corrected") {
        stats[origin] += 1;
        if (!/^src\/.+:\d+(-\d+)?$/.test(String(op["x-l3-evidence"]))) {
          fail(
            opLabel,
            `${origin} 必须给出 src/...:行号 形式的证据，实际 "${op["x-l3-evidence"]}"`
          );
        }
        if (origin === "corrected" && !String(op["x-l3-note"] ?? "").trim()) {
          fail(
            opLabel,
            "corrected 必须用 x-l3-note 写明改了老系统哪一处语义：它与老系统不等价，业务要过这一条"
          );
        }
      } else if (origin === "proposed") {
        stats.proposed += 1;
        soft(opLabel, "x-l3-origin: proposed —— 后端确认前不得当成既有能力");
      } else if (origin === "new") {
        stats.created += 1;
        if (!String(op["x-l3-note"] ?? "").trim()) {
          fail(
            opLabel,
            "x-l3-origin: new 必须用 x-l3-note 写明补的是哪个缺口：新增能力业务要过这一条"
          );
        }
      }
      if (op["x-l3-read-write"] === "write" && method === "get") {
        fail(opLabel, "写操作不能挂在 GET 上");
      }
      if (op.requestBody && method === "get") {
        fail(opLabel, "GET 不应带 requestBody：老接口只有 POST 用 form 提交");
      }
      const statuses = Object.keys(op.responses ?? {});
      if (!statuses.includes("200")) {
        fail(
          opLabel,
          "缺 200 响应：老系统成功与失败都是 200，契约必须照此登记"
        );
      }
      for (const [status, response] of Object.entries(op.responses ?? {})) {
        if (response?.["x-l3-origin"] === "proposed") stats.proposed += 1;
        const content = response?.content ?? {};
        const mediaTypes = Object.keys(content);
        if (!mediaTypes.length) fail(opLabel, `响应 ${status} 没有 content`);
        if (content["application/json"] && content["text/html"]) {
          soft(
            opLabel,
            `响应 ${status} 同时声明 JSON 与 text/html：这是会话失效的真实形态，adapter 按 content-type 分支`
          );
        }
        for (const [mediaType, media] of Object.entries(content)) {
          if (!media.examples) {
            fail(
              opLabel,
              `响应 ${status}/${mediaType} 没有具名样例：Prism 靠样例选场景`
            );
            continue;
          }
          if (mediaType !== "text/html") continue;
          for (const [name, example] of Object.entries(media.examples)) {
            const body = String(example?.value ?? "");
            if (body.includes("<script>") && !body.includes(LOGIN_MARKER)) {
              fail(
                `${opLabel} 响应 ${status}/text/html 样例 "${name}"`,
                `跳转脚本样例必须复现 LoginFilter.java:49 的真实串（含 ${LOGIN_MARKER}）`
              );
            }
          }
        }
      }
    }
  }
  validateExamples(doc, label, buildAjv());
  return operationIds;
}
function lintCrossContract(docs) {
  const routes = new Map();
  const opIds = new Map();
  for (const [label, doc] of docs) {
    for (const [route, item] of Object.entries(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries(item ?? {})) {
        if (!op || typeof op !== "object" || !HTTP_METHODS.includes(method))
          continue;
        const row = { label, route, method, op };
        const key = `${route} ${method}`;
        if (!routes.has(key)) routes.set(key, []);
        routes.get(key).push(row);
        if (op.operationId) {
          if (!opIds.has(op.operationId)) opIds.set(op.operationId, []);
          opIds.get(op.operationId).push(row);
        }
      }
    }
  }
  let redundant = 0;
  const redundantDocs = new Set();
  for (const [key, rows] of routes) {
    if (rows.length < 2) continue;
    const serving = rows.filter(row => !row.op[SHADOWED_BY]);
    const shadowed = rows.filter(row => row.op[SHADOWED_BY]);
    if (new Set(rows.map(row => structuralKey(row.op))).size === 1) {
      redundant += 1;
      rows.forEach(row => redundantDocs.add(row.label));
      if (shadowed.length) {
        fail(
          `${key}（跨文档）`,
          `${SHADOWED_BY} 多余：${rows.length} 份声明结构一致，没有哪一份被覆盖`
        );
      }
      continue;
    }
    const where = `${key}（跨文档 ${rows.length} 份声明）`;
    if (serving.length !== 1) {
      fail(
        where,
        `同一路径声明不等价，必须恰好一份伺服 mock：实得 ${serving.length} 份未标 ${SHADOWED_BY}`
      );
      continue;
    }
    if (shadowed.length !== rows.length - 1) {
      fail(
        where,
        `声明不等价却漏标 ${SHADOWED_BY}：除 ${serving[0].label} 之外每一份都要写明归属`
      );
      continue;
    }
    for (const row of shadowed) {
      if (row.op[SHADOWED_BY] !== serving[0].label) {
        fail(
          `${row.label} ${row.op.operationId}`,
          `${SHADOWED_BY} 应指向伺服方 ${serving[0].label}，实际是 "${row.op[SHADOWED_BY]}"`
        );
      } else {
        stats.shadowed += 1;
      }
    }
  }
  for (const [id, rows] of opIds) {
    if (new Set(rows.map(row => row.label)).size < 2) continue;
    const key = `${rows[0].route} ${rows[0].method}`;
    const sameRoute = rows.every(row => `${row.route} ${row.method}` === key);
    const declared =
      new Set(rows.map(row => structuralKey(row.op))).size === 1 ||
      rows.some(row => row.op[SHADOWED_BY]);
    if (!sameRoute || !declared) {
      fail(
        `operationId ${id}`,
        `跨文档重复（${rows.map(row => row.label).join(" / ")}）：请求策略、类型生成和消费清单都按它索引，两份真相必须合并成一份`
      );
    }
  }
  if (redundant) {
    soft(
      "跨文档重复声明",
      `${redundant} 条路径在 ${[...redundantDocs].join(" / ")} 里结构一致——同一个 URL 两份真相，切割收敛前要定一份归属`
    );
  }
}
function lintConsumption(contractOperationIds) {
  const label = rel(path.join(contractsDir, "consumption.yaml"));
  const doc = loadYaml(path.join(contractsDir, "consumption.yaml"));
  if (!Array.isArray(doc.entries) || doc.entries.length === 0) {
    fail(label, "entries 为空：消费清单必须逐页面动作列出");
    return;
  }
  doc.entries.forEach((entry, index) => {
    const where = `${label} 第 ${index + 1} 条（${entry?.page ?? "?"} / ${entry?.action ?? "?"}）`;
    for (const key of ["page", "action", "kind", "status"]) {
      if (!entry?.[key]) fail(where, `缺字段 ${key}`);
    }
    if (!CONSUMPTION_KINDS.includes(entry?.kind)) {
      fail(where, `kind 只能是 ${CONSUMPTION_KINDS.join("/")}`);
    }
    if (!CONSUMPTION_STATUS.includes(entry?.status)) {
      fail(where, `status 只能是 ${CONSUMPTION_STATUS.join("/")}`);
    }
    if (entry?.kind === "data") {
      if (entry.status === "pending-survey") {
        stats.pending += 1;
        if (entry.operationId) {
          fail(where, "pending-survey 不该带 operationId：没证据就别预填字段");
        }
      } else {
        stats.consumed += 1;
        if (!entry.operationId)
          fail(where, "就绪的数据消费项必须有 operationId");
        if (!entry.path) fail(where, "就绪的数据消费项必须有 path");
        if (!contractOperationIds.has(entry.operationId)) {
          fail(where, `operationId ${entry.operationId} 在契约里不存在`);
        }
        if (entry.legacyCallSite === undefined) {
          fail(where, "必须写 legacyCallSite：定位不到就填 needs-evidence");
        }
      }
    } else if (entry?.kind === "navigation") {
      if (entry.operationId) {
        fail(
          where,
          "navigation 条目不得登记 operationId，否则会被当成可调用数据接口"
        );
      }
      if (
        !/^(src\/|needs-evidence$)/.test(String(entry.legacyCallSite ?? ""))
      ) {
        fail(where, "navigation 条目要给老代码证据路径，或明确 needs-evidence");
      }
    }
    if (entry?.blockedBy && !/(INT|BE)-/.test(String(entry.blockedBy))) {
      soft(where, "blockedBy 建议引用方案里的编号（INT-xx / BE-xx）");
    }
  });
}
function lintAll() {
  const operationIds = new Set();
  const docs = [];
  for (const file of contractFiles()) {
    try {
      const doc = loadYaml(file);
      docs.push([rel(file), doc]);
      for (const id of lintContract(file, doc)) operationIds.add(id);
    } catch (error) {
      fail(rel(file), `解析失败：${error.message}`);
    }
  }
  lintCrossContract(docs);
  lintConsumption(operationIds);
  return operationIds;
}
function outFileFor(contractFile, dir) {
  return path.join(
    dir,
    path.basename(contractFile).replace(/\.openapi\.yaml$/, ".d.ts")
  );
}
function generate(contractFile, dir) {
  mkdirSync(dir, { recursive: true });
  const outFile = outFileFor(contractFile, dir);
  const cli = require.resolve("openapi-typescript/bin/cli.js");
  const result = spawnSync(
    process.execPath,
    [cli, contractFile, "-o", outFile],
    {
      encoding: "utf8",
      cwd: root
    }
  );
  if (result.status !== 0) {
    throw new Error(
      `openapi-typescript 生成失败：\n${result.stderr || result.stdout || ""}`
    );
  }
  return outFile;
}
const BANNER_FIRST = "/* 由 scripts/contract.mjs gen 生成，请勿手改。";
const BANNER = [
  BANNER_FIRST,
  " * 这里是【原始 wire 形状】：老系统字段名、毫秒时间戳、可空数值。",
  " * UI 需要的 normalized 类型写在 src/modules 各模块的 types.ts，两套类型分开（FE-API-02）。",
  " */"
].join("\n");
if (BANNER.slice(0, -2).includes("*/")) {
  throw new Error("BANNER 正文里有会提前闭合注释的 */");
}
function normalizeGenerated(text) {
  return text
    .replace(/^\/\* 由 scripts\/contract\.mjs gen[\s\S]*?\*\//, "")
    .trim();
}
function genCommand() {
  for (const file of contractFiles()) {
    const outFile = generate(file, genDir);
    const body = readFileSync(outFile, "utf8");
    if (!body.startsWith(BANNER_FIRST)) {
      writeFileSync(outFile, `${BANNER}\n${body}`);
    }
    console.log(`已生成 ${rel(outFile)}`);
  }
}
function checkCommand() {
  const tmpDir = path.join(root, "node_modules", ".tmp-contract-gen");
  for (const file of contractFiles()) {
    const expected = outFileFor(file, genDir);
    const produced = generate(file, tmpDir);
    const current = existsSync(expected)
      ? normalizeGenerated(readFileSync(expected, "utf8"))
      : "";
    const fresh = normalizeGenerated(readFileSync(produced, "utf8"));
    if (!current) {
      fail(rel(expected), "类型文件缺失，请运行 pnpm contract:gen");
    } else if (current !== fresh) {
      fail(rel(expected), "与契约不同步，请运行 pnpm contract:gen");
    }
  }
}
function report(command) {
  console.log(
    [
      `契约检查（${command}）`,
      `  契约文件 ${stats.contracts} 份，接口 ${stats.operations} 个（源码核实 ${stats.verified}，语义已修正 ${stats.corrected}，新增 ${stats.created}，约定待确认 ${stats.proposed}）`,
      `  具名样例 ${stats.examples} 个`,
      `  消费项：数据接口 ${stats.consumed} 条，待逐页补齐 ${stats.pending} 条`,
      `  跨文档归属：老镜像伺服、新契约待对接 ${stats.shadowed} 条`
    ].join("\n")
  );
  for (const line of warnings) console.log(`  [注意] ${line}`);
  for (const line of errors) console.error(`  [错误] ${line}`);
  if (errors.length) {
    console.error(`\n契约检查未通过：${errors.length} 个错误。`);
    return false;
  }
  console.log("\n契约检查通过。");
  return true;
}
const command = process.argv[2] ?? "lint";
let ok = false;
try {
  if (command === "lint") {
    lintAll();
    ok = report("lint");
  } else if (command === "gen") {
    lintAll();
    if (!report("gen")) process.exit(1);
    genCommand();
    ok = true;
  } else if (command === "check") {
    lintAll();
    checkCommand();
    ok = report("check");
  } else {
    console.error(`未知命令 "${command}"，可用：lint | gen | check`);
    process.exit(2);
  }
} catch (error) {
  console.error(`契约脚本异常退出：${error?.stack ?? error}`);
  process.exit(1);
}
process.exit(ok ? 0 : 1);
