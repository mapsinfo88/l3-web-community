import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";
import wireShapes from "./wire-shapes.json";
import type { WireResponse, WireShape } from "../envelope";
export const repoRoot = path.resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../../../.."
);
export interface FixtureCase {
  id: string;
  title: string;
  origin: "source-verified" | "source-inferred" | "proposed";
  evidence: string;
  opId?: string;
  response: WireResponse;
  expect: {
    shape: WireShape;
    outcome: string;
    message?: string;
    noData?: boolean;
  };
  note?: string;
}
export const fixtureCases = (wireShapes.cases as FixtureCase[]).map(item => ({
  ...item,
  response: item.response
}));
const contractsDir = path.join(repoRoot, "contracts");
function loadContractDocs(): any[] {
  return readdirSync(contractsDir)
    .filter(name => name.endsWith(".openapi.yaml"))
    .sort()
    .map(
      name =>
        yaml.load(readFileSync(path.join(contractsDir, name), "utf8"), {
          json: true
        }) as any
    );
}
export const contractDocs = loadContractDocs();
export function contractOperations(): any[] {
  const list: any[] = [];
  for (const doc of contractDocs) {
    for (const item of Object.values<any>(doc?.paths ?? {})) {
      for (const [method, op] of Object.entries<any>(item)) {
        if (method !== "parameters") list.push(op);
      }
    }
  }
  return list;
}
export const contractOperationIds = new Set(
  contractOperations().map(op => op.operationId as string)
);
