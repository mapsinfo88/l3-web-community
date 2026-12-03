import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export const webRoot = path.resolve(here, "..");
export const workspaceRoot = path.resolve(webRoot, "..");
function firstExisting(candidates) {
  return candidates.filter(Boolean).find(c => fs.existsSync(c)) ?? null;
}
function workspaceFile(envName, rel) {
  return {
    envName,
    candidates: [process.env[envName], path.join(workspaceRoot, rel)]
  };
}
const LOGIN_FILE = workspaceFile(
  "L3_LOGIN_FILE",
  "l3water/.tools/login-ok.txt"
);
const DBPWD_FILE = workspaceFile("L3_DBPWD_FILE", "l3water/.tools/dbpwd.txt");
const MYSQL_EXE = workspaceFile("L3_MYSQL_BIN", "mysql/bin/mysql.exe");
const LEGACY_ROOT = {
  envName: "L3_LEGACY_ROOT",
  candidates: [process.env.L3_LEGACY_ROOT, path.join(workspaceRoot, "l3")]
};
function resolveFile(spec) {
  const found = firstExisting(spec.candidates);
  if (found) return found;
  throw new Error(
    `找不到 ${spec.envName} 指向的位置（找过：${spec.candidates
      .map(c => c ?? "(未设)")
      .join(" | ")}）。` + `设 ${spec.envName} 指到实际位置，或把它放回工作区。`
  );
}
export function loginFile() {
  return resolveFile(LOGIN_FILE);
}
export function readLogin() {
  const user = process.env.L3_LIVE_USER;
  const pass = process.env.L3_LIVE_PASS;
  if (user && pass) return { user, pass, source: "env" };
  const params = new URLSearchParams(
    fs.readFileSync(loginFile(), "utf8").trim()
  );
  return {
    user: user ?? params.get("username") ?? "",
    pass: pass ?? params.get("userpwd") ?? "",
    source: "file"
  };
}
export function dbPwdFile() {
  return resolveFile(DBPWD_FILE);
}
export function mysqlBin() {
  return resolveFile(MYSQL_EXE);
}
export function legacyFile(rel) {
  return path.join(resolveFile(LEGACY_ROOT), rel);
}
export function uiBase(extra) {
  return (
    process.env.L3_LIVE_UI_URL ??
    process.env.L3_PROTOTYPE_URL ??
    extra ??
    "http://localhost:5273"
  );
}
export const gatewayUrl = process.env.L3_GATEWAY ?? "http://127.0.0.1:8180";
export async function loginToken(base = gatewayUrl) {
  const { user, pass } = readLogin();
  if (!user || !pass) {
    throw new Error(
      "缺登录凭据（L3_LIVE_USER / L3_LIVE_PASS 或 .tools/login-ok.txt）"
    );
  }
  const body = new URLSearchParams({ username: user, userpwd: pass });
  const res = await fetch(`${base}/vdms/auth/login/doLogin`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`登录返回不是 JSON（网关没起？HTTP ${res.status}）`);
  }
  const token = json?.data?.token;
  if (!token) {
    throw new Error(
      `登录没拿到 token：HTTP ${res.status} code=${json?.code} msg=${json?.msg ?? ""}`
    );
  }
  return token;
}
