import Axios from "axios";
import { apiPrefix, sessionAxios } from "@/utils/http";
import { getToken } from "@/utils/token";
import {
  interpret,
  isFailure,
  type FailureKind,
  type FailureOutcome,
  type Outcome,
  type WireResponse
} from "./envelope";
import { notifyAuthExpired } from "./authEvents";
import { policyFor } from "./policy";
export interface TransferProgress {
  loaded: number;
  total: number | null;
  percent: number | null;
}
export interface DownloadRequest {
  opId: string;
  path: string;
  query?: Record<string, unknown>;
  signal?: AbortSignal;
  timeoutMs?: number;
  fallbackFilename?: string;
  onProgress?: (progress: TransferProgress) => void;
}
export interface DownloadedFile {
  blob: Blob;
  filename: string;
  contentType: string;
  size: number;
}
export interface UploadRequest {
  opId: string;
  path: string;
  file: Blob;
  fieldName?: string;
  filename?: string;
  form?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress?: (progress: TransferProgress) => void;
}
function headerValue(headers: unknown, name: string): string | undefined {
  if (!headers) return undefined;
  const bag = headers as {
    get?: (key: string) => unknown;
    [key: string]: unknown;
  };
  const viaGet = typeof bag.get === "function" ? bag.get(name) : undefined;
  const value = viaGet ?? bag[name] ?? bag[name.toLowerCase()];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
export function sanitizeFilename(
  name: string,
  fallback = "download.bin"
): string {
  const base = String(name ?? "")
    .split(/[\\/]/)
    .pop();
  const cleaned = String(base ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .replace(/[. ]+$/, "");
  return cleaned || fallback;
}
export function filenameFromDisposition(
  header: string | undefined,
  fallback = "download.bin"
): string {
  if (!header) return sanitizeFilename(fallback, "download.bin");
  const star = /filename\*\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  if (star) {
    const raw = (star[2] ?? star[1]).trim().replace(/^["']|["']$/g, "");
    const parts = /^[\w-]+'[^']*'(.*)$/.exec(raw);
    const encoded = parts ? parts[1] : raw;
    try {
      const decoded = decodeURIComponent(encoded);
      if (decoded.trim()) return sanitizeFilename(decoded, fallback);
    } catch {}
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  if (plain) {
    const raw = (plain[2] ?? plain[1]).trim().replace(/^["']|["']$/g, "");
    if (raw) {
      try {
        return sanitizeFilename(decodeURIComponent(raw), fallback);
      } catch {
        return sanitizeFilename(raw, fallback);
      }
    }
  }
  return sanitizeFilename(fallback, "download.bin");
}
function filenameFromPath(path: string): string {
  const last = path.split("?")[0].split("/").filter(Boolean).pop();
  return last || "download.bin";
}
async function readBlobText(blob: Blob | string | undefined): Promise<string> {
  if (!blob) return "";
  if (typeof blob === "string") return blob;
  if (typeof blob.text === "function") return blob.text();
  return "";
}
function progressFrom(event: {
  loaded?: number;
  total?: number;
  progress?: number;
}): TransferProgress {
  const loaded = Number(event?.loaded ?? 0);
  const total =
    typeof event?.total === "number" && event.total > 0 ? event.total : null;
  const percent =
    total !== null
      ? Math.min(100, Math.round((loaded / total) * 100))
      : typeof event?.progress === "number"
        ? Math.round(event.progress * 100)
        : null;
  return { loaded, total, percent };
}
function failure(
  kind: FailureKind,
  message: string,
  status: number,
  shape: FailureOutcome["shape"] = "binary",
  raw?: string
): FailureOutcome {
  return { ok: false, kind, message, shape, status, raw };
}
function transportFailure(
  error: unknown,
  signal: AbortSignal | undefined,
  timeoutMs: number,
  action: string
): FailureOutcome {
  const e = error as {
    name?: string;
    code?: string;
    message?: string;
  };
  if (
    signal?.aborted ||
    Axios.isCancel(error) ||
    e?.name === "CanceledError" ||
    e?.code === "ERR_CANCELED"
  ) {
    return failure("canceled", `${action}已取消`, 0, "transport");
  }
  if (e?.code === "ECONNABORTED" || /timeout/i.test(e?.message ?? "")) {
    return failure(
      "network",
      `${action}超时（${timeoutMs}ms）`,
      0,
      "transport"
    );
  }
  return failure(
    "network",
    e?.message ?? `${action}失败，网络不可达`,
    0,
    "transport"
  );
}
function authHeaders(accept: string): Record<string, string> {
  const headers: Record<string, string> = { Accept: accept };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
export async function downloadFile(
  req: DownloadRequest
): Promise<Outcome<DownloadedFile>> {
  const policy = policyFor(req.opId);
  const timeoutMs = req.timeoutMs ?? policy.timeoutMs;
  const url = `${apiPrefix}${req.path}`;
  let res;
  try {
    res = await sessionAxios.request<Blob>({
      method: "get",
      url: req.path,
      params: req.query,
      responseType: "blob",
      transformResponse: [data => data],
      validateStatus: () => true,
      headers: authHeaders(
        "application/octet-stream, application/vnd.ms-excel, application/pdf, */*"
      ),
      timeout: timeoutMs,
      signal: req.signal,
      onDownloadProgress: event => req.onProgress?.(progressFrom(event))
    });
  } catch (error) {
    return transportFailure(error, req.signal, timeoutMs, "下载");
  }
  const status = res.status ?? 0;
  const contentType = headerValue(res.headers, "content-type") ?? "";
  const lowerType = contentType.toLowerCase();
  const blob = res.data as Blob;
  const size = typeof blob?.size === "number" ? blob.size : 0;
  const asWire = (body: string): WireResponse => ({
    url,
    status,
    contentType,
    body
  });
  if (status === 401) {
    notifyAuthExpired({ reason: "http_401", url });
    return failure("auth", "登录状态已失效", status);
  }
  if (status === 403) {
    return failure("permission", "当前账号无权下载该文件", status);
  }
  if (status >= 400) {
    return interpret<DownloadedFile>(asWire(await readBlobText(blob)));
  }
  if (size === 0) {
    return failure(
      "empty",
      "服务返回空文件（HTTP 200 空体，通常是本期无数据）",
      status
    );
  }
  const BINARY_MIME =
    /^application\/(vnd\.|octet-stream|pdf|zip|x-zip|x-7z-compressed|x-rar|x-tar|x-gzip|gzip|msword|vnd\.ms-excel)/i;
  const TEXT_MIME =
    /^(text\/|application\/(json|xml|x-www-form-urlencoded|javascript|xhtml\+xml|x-ndjson)|image\/svg\+xml)/i;
  const head64 = await readBlobText(blob.slice(0, 64));
  const head = head64.trimStart();
  const magicBinary =
    head64.startsWith("PK") ||
    head64.startsWith("%PDF") ||
    head64.startsWith("\u0000") ||
    head64.charCodeAt(0) === 0xd0;
  const textLike =
    !magicBinary && !BINARY_MIME.test(lowerType) && TEXT_MIME.test(lowerType);
  if (textLike || head.startsWith("<") || head.startsWith("{")) {
    const text = await readBlobText(blob);
    const trimmed = text.trim();
    if (lowerType.includes("html") || trimmed.startsWith("<")) {
      return failure(
        "parse",
        "返回的是 HTML 页面（可能是登录页），未保存为文件",
        status,
        "html",
        trimmed.slice(0, 200)
      );
    }
    const outcome = interpret<DownloadedFile>(asWire(text));
    if (isFailure(outcome)) return outcome;
    return failure(
      "parse",
      "期望文件流，服务返回的是文本",
      status,
      "text",
      trimmed.slice(0, 200)
    );
  }
  const filename = filenameFromDisposition(
    headerValue(res.headers, "content-disposition"),
    req.fallbackFilename ?? filenameFromPath(req.path)
  );
  return {
    ok: true,
    data: { blob, filename, contentType, size },
    shape: "binary",
    noData: false
  };
}
export async function uploadFile(
  req: UploadRequest
): Promise<Outcome<unknown>> {
  const policy = policyFor(req.opId);
  const timeoutMs = req.timeoutMs ?? policy.timeoutMs;
  const url = `${apiPrefix}${req.path}`;
  const formData = new FormData();
  for (const [key, value] of Object.entries(req.form ?? {})) {
    formData.append(key, value);
  }
  const name =
    req.filename ??
    (typeof File !== "undefined" && req.file instanceof File
      ? req.file.name
      : "upload.bin");
  formData.append(req.fieldName ?? "file", req.file, name);
  let res;
  try {
    res = await sessionAxios.post(req.path, formData, {
      headers: authHeaders("application/json, text/plain, */*"),
      timeout: timeoutMs,
      signal: req.signal,
      validateStatus: () => true,
      onUploadProgress: event => req.onProgress?.(progressFrom(event))
    });
  } catch (error) {
    return transportFailure(error, req.signal, timeoutMs, "上传");
  }
  const status = res.status ?? 0;
  const contentType = headerValue(res.headers, "content-type") ?? "";
  const body = typeof res.data === "string" ? res.data : "";
  const wire: WireResponse = { url, status, contentType, body };
  const trimmed = body.trim();
  if (status === 401) {
    notifyAuthExpired({ reason: "http_401", url });
    return failure("auth", "登录状态已失效", status);
  }
  if (contentType.toLowerCase().includes("html") || trimmed.startsWith("<")) {
    return failure(
      "parse",
      "返回的是 HTML 页面（可能是登录页），上传未生效",
      status,
      "html",
      trimmed.slice(0, 200)
    );
  }
  return interpret<unknown>(wire, "any");
}
export function saveBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = sanitizeFilename(filename);
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
