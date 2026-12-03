import Axios, { type AxiosInstance } from "axios";
import { stringify } from "qs";
import type { WireResponse } from "@/api/adapters/envelope";
import { policyFor, retryDelayFor } from "@/api/adapters/policy";
import { getToken } from "@/utils/token";
export interface MockHint {
  example?: string;
  status?: number;
  accept?: string;
}
export interface WireRequest {
  opId: string;
  method: "get" | "post" | "patch" | "delete";
  path: string;
  query?: Record<string, unknown>;
  form?: Record<string, string>;
  json?: Record<string, unknown>;
  signal?: AbortSignal;
  mock?: MockHint;
  timeoutMs?: number;
}
export class TransportError extends Error {
  constructor(
    readonly kind: "network" | "canceled",
    message: string,
    readonly status = 0
  ) {
    super(message);
    this.name = "TransportError";
  }
}
const { VITE_API_PREFIX } = import.meta.env;
const apiPrefix = VITE_API_PREFIX || "/vdms";
export function isMockMode(): boolean {
  return import.meta.env.VITE_API_MODE === "mock";
}
const instance: AxiosInstance = Axios.create({
  baseURL: apiPrefix,
  timeout: 10000,
  responseType: "text",
  transformResponse: [d => d],
  validateStatus: () => true,
  headers: {
    Accept: "application/json, text/plain, */*",
    "X-Requested-With": "XMLHttpRequest"
  },
  paramsSerializer: {
    serialize: params => stringify(params, { arrayFormat: "indices" })
  }
});
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
function buildConfig(req: WireRequest, timeoutMs: number) {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (req.form) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (req.json !== undefined) headers["Content-Type"] = "application/json";
  if (isMockMode() && req.mock) {
    const prefer: string[] = [];
    if (req.mock.example) prefer.push(`example=${req.mock.example}`);
    if (req.mock.status) prefer.push(`code=${req.mock.status}`);
    if (prefer.length) headers.Prefer = prefer.join(", ");
    if (req.mock.accept) headers.Accept = req.mock.accept;
  }
  return {
    method: req.method,
    url: req.path,
    params: req.query,
    data:
      req.json !== undefined
        ? JSON.stringify(req.json)
        : req.form
          ? stringify(req.form, { arrayFormat: "indices" })
          : undefined,
    headers: Object.keys(headers).length ? headers : undefined,
    timeout: timeoutMs,
    signal: req.signal
  };
}
const inFlight = new Map<string, Promise<WireResponse>>();
function dedupeKey(req: WireRequest): string {
  const query = req.query ? JSON.stringify(req.query) : "";
  const form = req.form ? JSON.stringify(req.form) : "";
  const json = req.json !== undefined ? JSON.stringify(req.json) : "";
  return `${req.opId}|${req.method}|${req.path}|${query}|${form}|${json}`;
}
function isAborted(signal?: AbortSignal) {
  return signal?.aborted === true;
}
async function sendOnce(
  req: WireRequest,
  timeoutMs: number
): Promise<WireResponse> {
  try {
    const res = await instance.request<string>(buildConfig(req, timeoutMs));
    return {
      url: `${apiPrefix}${req.path}`,
      status: res.status,
      contentType: String(res.headers?.["content-type"] ?? ""),
      body: typeof res.data === "string" ? res.data : ""
    };
  } catch (error: any) {
    if (isAborted(req.signal) || Axios.isCancel(error)) {
      throw new TransportError("canceled", "请求已取消");
    }
    if (
      error?.code === "ECONNABORTED" ||
      /timeout/i.test(error?.message ?? "")
    ) {
      throw new TransportError("network", `请求超时（${timeoutMs}ms）`);
    }
    throw new TransportError("network", error?.message ?? "网络不可达");
  }
}
export async function sendWire(req: WireRequest): Promise<WireResponse> {
  const policy = policyFor(req.opId);
  const timeoutMs = req.timeoutMs ?? policy.timeoutMs;
  const run = async (): Promise<WireResponse> => {
    let lastError: TransportError | undefined;
    for (let attempt = 0; attempt <= policy.retries; attempt++) {
      if (isAborted(req.signal)) {
        throw new TransportError("canceled", "请求已取消");
      }
      try {
        return await sendOnce(req, timeoutMs);
      } catch (error) {
        lastError =
          error instanceof TransportError
            ? error
            : new TransportError("network", String(error));
        if (lastError.kind === "canceled" || attempt === policy.retries) break;
        await sleep(retryDelayFor(policy, attempt));
      }
    }
    throw lastError ?? new TransportError("network", "网络不可达");
  };
  if (!policy.dedupe) return run();
  const key = dedupeKey(req);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = run().finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}
export { instance as sessionAxios, apiPrefix };
