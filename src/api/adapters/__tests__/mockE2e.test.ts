import { describe, expect, it } from "vitest";
import { classify, interpret, isFailure, isSuccess } from "../envelope";
import { contractOperationIds, fixtureCases, repoRoot } from "./fixtures";
import { readFileSync } from "node:fs";
import path from "node:path";
import { stringify } from "qs";
import yaml from "js-yaml";
const mockUrl = process.env.L3_MOCK_URL;
interface Sample {
  opId: string;
  method: string;
  route: string;
  status: string;
  mediaType: string;
  example: string;
  parameters: any[];
  formSchema: any | undefined;
  jsonBody: unknown | undefined;
}
const CONTRACT_DOCS = ["portal.openapi.yaml", "gis.openapi.yaml"].map(
  name =>
    yaml.load(readFileSync(path.join(repoRoot, "contracts", name), "utf8"), {
      json: true
    }) as any
);
function resolveRef(node: any, doc: any): any {
  if (node?.$ref) {
    const target = node.$ref
      .replace(/^#\//, "")
      .split("/")
      .reduce((acc: any, key: string) => acc?.[key], doc);
    return target ?? {};
  }
  return node ?? {};
}
function placeholder(
  name: string,
  schema: any,
  paramExample?: unknown
): string {
  if (paramExample !== undefined) return String(paramExample);
  if (schema?.example !== undefined) return String(schema.example);
  if (Array.isArray(schema?.enum)) return String(schema.enum[0]);
  if (schema?.default !== undefined) return String(schema.default);
  if (schema?.format === "password") return "not-a-real-password";
  if (schema?.type === "integer" || schema?.type === "number") return "0";
  if (schema?.type === "boolean") return "true";
  return `mock-${name}`;
}
function jsonBodyFor(op: any, doc: any): unknown | undefined {
  const media = op.requestBody?.content?.["application/json"];
  if (!media || op.requestBody?.required !== true) return undefined;
  for (const example of Object.values<any>(media.examples ?? {})) {
    if (example && example.value !== undefined) return example.value;
  }
  const schema = resolveRef(media.schema, doc);
  const out: Record<string, unknown> = {};
  for (const name of schema.required ?? []) {
    out[name] = jsonPlaceholder(schema.properties?.[name]);
  }
  return out;
}
function jsonPlaceholder(schema: any): unknown {
  if (schema?.example !== undefined) return schema.example;
  if (Array.isArray(schema?.enum)) return schema.enum[0];
  if (schema?.default !== undefined) return schema.default;
  if (schema?.type === "boolean") return true;
  if (schema?.type === "integer" || schema?.type === "number") return 0;
  if (schema?.type === "object") return {};
  return "mock";
}
function samples(): Sample[] {
  const rows: Sample[] = [];
  for (const doc of CONTRACT_DOCS) {
    for (const [route, item] of Object.entries<any>(doc.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item)) {
        if (!op || typeof op !== "object" || method === "parameters") continue;
        if (op["x-l3-shadowed-by"]) continue;
        const parameters = (op.parameters ?? []).map(p => resolveRef(p, doc));
        const body =
          op.requestBody?.content?.["application/x-www-form-urlencoded"];
        const formSchema = body ? resolveRef(body.schema, doc) : undefined;
        const jsonBody = jsonBodyFor(op, doc);
        for (const [status, response] of Object.entries<any>(
          op.responses ?? {}
        )) {
          for (const [mediaType, media] of Object.entries<any>(
            response?.content ?? {}
          )) {
            for (const example of Object.keys(media?.examples ?? {})) {
              rows.push({
                opId: op.operationId,
                method: method.toUpperCase(),
                route,
                status,
                mediaType,
                example,
                parameters,
                formSchema,
                jsonBody
              });
            }
          }
        }
      }
    }
  }
  return rows;
}
function buildRequest(sample: Sample) {
  let route = sample.route;
  const query: Record<string, string> = {};
  for (const p of sample.parameters) {
    if (p.in === "path") {
      route = route.replace(
        `{${p.name}}`,
        encodeURIComponent(placeholder(p.name, p.schema, p.example))
      );
    } else if (p.in === "query" && p.required) {
      query[p.name] = placeholder(p.name, p.schema, p.example);
    }
  }
  const search = Object.keys(query).length
    ? `?${stringify(query, { encode: true })}`
    : "";
  const headers: Record<string, string> = {
    Accept: sample.mediaType
  };
  if (/^[\x20-\x7e]*$/.test(sample.example)) {
    headers.Prefer =
      sample.status === "200"
        ? `example=${sample.example}`
        : `code=${sample.status}, example=${sample.example}`;
  } else if (sample.status !== "200") {
    headers.Prefer = `code=${sample.status}`;
  }
  let body: string | undefined;
  if (sample.formSchema) {
    const form: Record<string, string> = {};
    for (const name of sample.formSchema.required ?? []) {
      form[name] = placeholder(name, sample.formSchema.properties?.[name]);
    }
    body = stringify(form, { encode: true });
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  } else if (sample.jsonBody !== undefined) {
    body = JSON.stringify(sample.jsonBody);
    headers["Content-Type"] = "application/json";
  }
  return { url: `${mockUrl}${route}${search}`, headers, body };
}
async function fetchSample(sample: Sample) {
  const init = buildRequest(sample);
  const res = await fetch(init.url, {
    method: sample.method,
    headers: init.headers,
    body: init.body
  });
  return {
    status: res.status,
    contentType: res.headers.get("content-type") ?? "",
    body: await res.text()
  };
}
function wireOf(sample: Sample, res: Awaited<ReturnType<typeof fetchSample>>) {
  return {
    url: buildRequest(sample).url,
    status: res.status,
    contentType: res.contentType,
    body: res.body
  };
}
type Expected =
  | {
      outcome: "ok";
      noData: boolean;
      shape: string;
    }
  | {
      outcome: "fail";
      kind: string;
      shape: string;
    };
const EXPECT: Record<string, Expected> = {
  "authBridge.doLogin:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "authBridge.doLogin:password-wrong": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "authBridge.doLogOut:success": {
    outcome: "ok",
    noData: true,
    shape: "code_envelope"
  },
  "authBridge.doLogOut:未登录": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "authBridge.sessionInfo:valid": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "authBridge.sessionInfo:expired": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "authBridge.menuList:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "authBridge.menuList:expired": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "authBridge.todoList:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "authBridge.todoList:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "authBridge.todoList:expired": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "device.selectDevicesByLevel:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "device.selectDevicesByLevel:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWaterCellByCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWaterCellByCode:not-found": {
    outcome: "ok",
    noData: true,
    shape: "code_envelope"
  },
  "monnitor.selectWaterCellByCode:session-expired": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "monnitor.selectMonitorAll:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectAll:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectYunYing:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectYunYing:datasource-missing": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "device.selectSubDevidesByIds:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "device.selectDevideByParentIdAndDeviceType:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "area.selectAreas:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "area.selectAreaByParentCodes:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "areaRelate.selectAreaDeviceRelateByAreaId:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectByDeviceTypeAndPrentCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWorksByCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressPointByDeviceTypeAndPrentCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressPointByCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPupmByDeviceTypeAndPrentCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectAddChlorineByDeviceTypeAndPrentCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressureStationByDeviceTypeAndPrentCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectCompStationMonitorByCode:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "bigUser.selectBigUserMonitorByAreaID:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "bigUser.selectBigUserMonitorByBigUserID:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectMonitorAll:business-failed": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectMonitorAll:denied": {
    outcome: "fail",
    kind: "permission",
    shape: "code_envelope"
  },
  "monnitor.selectWellSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWellSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectWorkSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWorkSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectPumpSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPumpSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectAddChlorineSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectAddChlorineSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectPressureStationSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressureStationSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectCompStationSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectCompStationSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "bigUser.selectBigUserMonitorSinglByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "bigUser.selectBigUserMonitorSinglByCodeAndTime:no-data": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "monnitor.selectWellTwoByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWellTwoByCodeAndTime:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWorksByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWorksByCodeAndTime:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressPointByCodeAndTime:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressPointByCodeAndTime:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWellByCodeAndTimePage:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWellByCodeAndTimePage:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWorksByCodeAndTimePage:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectWorksByCodeAndTimePage:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressPointByCodeAndTimePage:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "monnitor.selectPressPointByCodeAndTimePage:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "bigUser.selectBigUserMonitorByCodeAndTimePage:success": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "bigUser.selectBigUserMonitorByCodeAndTimePage:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.pipeLines:sample": {
    outcome: "ok",
    noData: false,
    shape: "bare_json"
  },
  "gis.pipeLines:断面列未采集": {
    outcome: "ok",
    noData: false,
    shape: "bare_json"
  },
  "gis.pipeLines:断面列疑似脏值": {
    outcome: "ok",
    noData: false,
    shape: "bare_json"
  },
  "gis.pipeLines:未登录": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.pipePoints:sample": {
    outcome: "ok",
    noData: false,
    shape: "bare_json"
  },
  "gis.pipePoints:未登录": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.valves:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.valves:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.updateValveState:ok": {
    outcome: "ok",
    noData: true,
    shape: "code_envelope"
  },
  "gis.updateValveState:notFound": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.updateValveState:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.queryByRoad:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.queryByRoad:noMatch": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.queryByRoad:blankKeyword": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.queryByRoad:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.queryByAttribute:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.statsPipes:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.statsFacets:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.listValvePlans:sample": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.listValvePlans:empty": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.listValvePlans:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:ok": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.saveValvePlan:duplicate": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:blankName": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:tooLong": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:slashName": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:badKind": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:tooBig": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.saveValvePlan:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.readValvePlan:ok": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.readValvePlan:notFound": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.readValvePlan:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  },
  "gis.deleteValvePlan:ok": {
    outcome: "ok",
    noData: false,
    shape: "code_envelope"
  },
  "gis.deleteValvePlan:notFound": {
    outcome: "fail",
    kind: "business",
    shape: "code_envelope"
  },
  "gis.deleteValvePlan:unauthorized": {
    outcome: "fail",
    kind: "auth",
    shape: "code_envelope"
  }
};
const skipped = !mockUrl;
describe.skipIf(skipped)("mock E2E：契约样例 → Prism → adapter", () => {
  const rows = skipped ? [] : samples();
  it("契约里的每个样例都能被 Prism 按声明的状态码发出", async () => {
    const bad: string[] = [];
    for (const sample of rows) {
      const res = await fetchSample(sample);
      if (res.status !== Number(sample.status)) {
        bad.push(
          `${sample.opId}:${sample.example} 声明 ${sample.status}，实得 ${res.status}`
        );
      }
    }
    expect(bad).toEqual([]);
  });
  it("adapter 对每个样例的解释与契约语义一致", async () => {
    const wrong: string[] = [];
    for (const sample of rows) {
      const label = `${sample.opId}:${sample.example}`;
      const expected = EXPECT[label];
      if (!expected) {
        wrong.push(`${label} 缺期望声明`);
        continue;
      }
      const res = await fetchSample(sample);
      const wire = wireOf(sample, res);
      const outcome = interpret(wire, "any");
      const shape = classify(wire).shape;
      if (shape !== expected.shape) {
        wrong.push(
          `${label} 形态应为 ${expected.shape}，实得 ${shape}：${res.body.slice(0, 120)}`
        );
        continue;
      }
      if (expected.outcome === "ok") {
        if (!isSuccess(outcome)) {
          wrong.push(`${label} 应成功，实得失败 ${(outcome as any).message}`);
        } else if (outcome.noData !== expected.noData) {
          wrong.push(`${label} noData 应为 ${expected.noData}`);
        }
      } else if (!isFailure(outcome)) {
        wrong.push(`${label} 应失败，实得成功`);
      } else if (outcome.kind !== expected.kind) {
        wrong.push(
          `${label} 失败类别应为 ${expected.kind}，实得 ${outcome.kind}`
        );
      }
    }
    expect(wrong).toEqual([]);
  });
  it("失效样例统一是 401 + JSON，前端不再认 200 跳转脚本", async () => {
    const expired = rows.filter(r => r.status === "401");
    expect(expired.length).toBeGreaterThan(0);
    const wrong: string[] = [];
    for (const sample of expired) {
      const res = await fetchSample(sample);
      const wire = wireOf(sample, res);
      if (res.status !== 401) {
        wrong.push(
          `${sample.opId}:${sample.example} 应为 401，实得 ${res.status}`
        );
      }
      if (res.body.includes("<script>") || res.contentType.includes("html")) {
        wrong.push(`${sample.opId}:${sample.example} 仍是跳转脚本形态`);
      }
      const outcome = interpret(wire, "any");
      if (!isFailure(outcome) || outcome.kind !== "auth") {
        wrong.push(`${sample.opId}:${sample.example} 应判成凭证失效`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
describe("契约样例与 golden fixture 对齐", () => {
  it("fixture 引用的 opId 都在契约里登记", () => {
    const orphan = fixtureCases
      .filter(c => c.opId && !contractOperationIds.has(c.opId))
      .map(c => `${c.id} → ${c.opId}`);
    expect(orphan).toEqual([]);
  });
});
