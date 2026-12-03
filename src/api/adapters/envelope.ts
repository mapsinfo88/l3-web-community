export interface WireResponse {
  url: string;
  status: number;
  contentType: string;
  body: string;
}
export type WireShape =
  | "code_envelope"
  | "legacy_result"
  | "bare_json"
  | "json_text"
  | "html"
  | "empty"
  | "text"
  | "parse_failed"
  | "binary";
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const looksLikeJson = (text: string) =>
  text.startsWith("{") || text.startsWith("[");
const looksLikeHtml = (text: string, contentType: string) =>
  contentType.includes("html") || /^\s*</.test(text);
export interface ClassifiedWire {
  shape: WireShape;
  value?: unknown;
  code?: number;
  message?: string;
}
export function classify(res: WireResponse): ClassifiedWire {
  const text = (res.body ?? "").trim();
  const contentType = (res.contentType ?? "").toLowerCase();
  if (text.length === 0) return { shape: "empty" };
  if (looksLikeJson(text)) {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return { shape: "parse_failed" };
    }
    if (isPlainObject(value) && typeof value.code === "number") {
      return {
        shape: contentType.includes("json") ? "code_envelope" : "json_text",
        value,
        code: value.code,
        message: typeof value.msg === "string" ? value.msg : undefined
      };
    }
    if (isPlainObject(value) && typeof value.result === "string") {
      return {
        shape: contentType.includes("json") ? "legacy_result" : "json_text",
        value,
        message: typeof value.message === "string" ? value.message : undefined
      };
    }
    return {
      shape: contentType.includes("json") ? "bare_json" : "json_text",
      value
    };
  }
  if (looksLikeHtml(text, contentType)) return { shape: "html" };
  return { shape: "text" };
}
export type FailureKind =
  | "auth"
  | "permission"
  | "business"
  | "http"
  | "datastore"
  | "empty"
  | "parse"
  | "network"
  | "canceled";
export interface SuccessOutcome<T> {
  ok: true;
  data: T;
  shape: WireShape;
  message?: string;
  noData: boolean;
}
export interface FailureOutcome {
  ok: false;
  kind: FailureKind;
  message: string;
  shape: WireShape | "transport";
  status: number;
  raw?: string;
}
export type Outcome<T> = SuccessOutcome<T> | FailureOutcome;
export function isFailure<T>(outcome: Outcome<T>): outcome is FailureOutcome {
  return outcome.ok === false;
}
export function isSuccess<T>(
  outcome: Outcome<T>
): outcome is SuccessOutcome<T> {
  return outcome.ok === true;
}
export const LEGACY_SUCCESS = 0;
export const LEGACY_FAILED = 1;
const fail = (
  kind: FailureKind,
  message: string,
  res: WireResponse,
  shape: WireShape | "transport",
  raw?: string
): FailureOutcome => ({
  ok: false,
  kind,
  message,
  shape,
  status: res?.status ?? 0,
  raw
});
export type ExpectShape = "any" | "object" | "array" | "text";
/**
 * 5xx 在 demo 数据集下几乎都源于「库里没这张表 / 没这份数据」，
 * 直接甩「请求失败（HTTP 500）」，用户会当成接口坏了。
 * 从响应体里认出缺表线索，换成能归因的说明；认不出就统一按「数据源未就绪」。
 */
const MISSING_TABLE_PATTERNS = [
  /Table\s+['"`]?([\w$]+(?:\.[\w$]+)?)['"`]?\s+doesn't exist/i,
  /Table\s+['"`]?([\w$]+(?:\.[\w$]+)?)['"`]?\s+not found/i,
  /Unknown\s+table\s+['"`]?([\w$]+(?:\.[\w$]+)?)['"`]?/i,
  /no\s+such\s+table[:\s]+['"`]?([\w$]+(?:\.[\w$]+)?)['"`]?/i
];
const DATA_SOURCE_NOT_READY = "数据源未就绪：这部分数据暂未接入或尚未导入";
/**
 * 部分服务会把驱动/框架的异常原文当业务提示返回（状态码 200、code≠0）。
 * 这类文本对用户没有意义，还会把 SQL 结构暴露在界面上。
 */
const INTERNAL_DETAIL_PATTERNS = [
  /bad SQL grammar/i,
  /PreparedStatementCallback/i,
  /SQL(?:Syntax|Integrity|Transaction)ErrorException/i,
  /DataIntegrityViolation/i,
  /\bTable\s+['"`]?[\w$]+['"`]?\s+(?:doesn't exist|not found)/i,
  /Unknown\s+(?:column|table)/i,
  /\bno\s+such\s+table\b/i,
  /java\.(?:lang|util|sql|io)\./,
  /org\.springframework\./,
  /com\.l3water\./,
  /\bCaused by:/,
  /\bat\s+[\w.$]+\([\w$]+\.java:\d+\)/
];
const isInternalDetail = (text: string) =>
  INTERNAL_DETAIL_PATTERNS.some(re => re.test(text));
export function interpret<T = unknown>(
  res: WireResponse,
  expect: ExpectShape = "any"
): Outcome<T> {
  const classified = classify(res);
  const text = (res.body ?? "").trim();
  if (res.status === 401) {
    return fail("auth", "登录状态已失效", res, classified.shape);
  }
  if (res.status === 403) {
    return fail(
      "permission",
      classified.message || "当前账号无权访问该数据",
      res,
      classified.shape
    );
  }
  if (res.status === 404) {
    return fail(
      "http",
      classified.message
        ? `网关 404：${classified.message}`
        : "网关 404：该接口域尚未交付",
      res,
      classified.shape,
      text.slice(0, 200)
    );
  }
  if (res.status >= 500) {
    const missing = MISSING_TABLE_PATTERNS.map(re => re.exec(text)).find(
      Boolean
    );
    return fail(
      "datastore",
      missing ? "这部分数据暂未导入" : DATA_SOURCE_NOT_READY,
      res,
      classified.shape,
      text.slice(0, 200)
    );
  }
  if (res.status >= 400) {
    return fail(
      "http",
      `请求失败（HTTP ${res.status}）`,
      res,
      classified.shape,
      text.slice(0, 200)
    );
  }
  switch (classified.shape) {
    case "empty":
      return fail("empty", "服务返回空响应", res, classified.shape);
    case "html":
      return fail(
        "parse",
        "返回的是 HTML，不是约定的数据",
        res,
        classified.shape,
        text.slice(0, 200)
      );
    case "text":
      if (expect === "text")
        return {
          ok: true,
          data: text as T,
          shape: classified.shape,
          message: text,
          noData: false
        };
      return fail(
        "parse",
        "返回内容不是可解析的数据",
        res,
        classified.shape,
        text.slice(0, 200)
      );
    case "parse_failed":
      return fail(
        "parse",
        "JSON 解析失败",
        res,
        classified.shape,
        text.slice(0, 200)
      );
    default:
      break;
  }
  const value = classified.value;
  const envelope = isPlainObject(value) ? value : undefined;
  const shapeMismatch = (data: unknown): FailureOutcome | undefined => {
    if (data === null || data === undefined) return undefined;
    if (expect === "array" && !Array.isArray(data)) {
      return fail("parse", "期望数组响应", res, classified.shape);
    }
    if (expect === "object" && !isPlainObject(data)) {
      return fail("parse", "期望对象响应", res, classified.shape);
    }
    return undefined;
  };
  if (envelope && typeof envelope.code === "number") {
    if (envelope.code !== LEGACY_SUCCESS) {
      const detail = classified.message || `业务失败（code=${envelope.code}）`;
      if (isInternalDetail(detail)) {
        return fail(
          "datastore",
          DATA_SOURCE_NOT_READY,
          res,
          classified.shape,
          text.slice(0, 500)
        );
      }
      return fail("business", detail, res, classified.shape);
    }
    const data = envelope.data as T;
    const mismatch = shapeMismatch(data);
    if (mismatch) return mismatch;
    return {
      ok: true,
      data,
      shape: classified.shape,
      message: classified.message,
      noData: data === null || data === undefined
    };
  }
  if (envelope && typeof envelope.result === "string") {
    if (envelope.result !== "success") {
      const detail = classified.message || "业务失败";
      if (isInternalDetail(detail)) {
        return fail(
          "datastore",
          DATA_SOURCE_NOT_READY,
          res,
          classified.shape,
          text.slice(0, 500)
        );
      }
      return fail("business", detail, res, classified.shape);
    }
    return {
      ok: true,
      data: envelope as T,
      shape: classified.shape,
      message: classified.message,
      noData: false
    };
  }
  const mismatch = shapeMismatch(value);
  if (mismatch) return mismatch;
  return {
    ok: true,
    data: value as T,
    shape: classified.shape,
    noData: value === null || value === undefined
  };
}
