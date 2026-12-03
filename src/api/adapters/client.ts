import { sendWire, TransportError, type WireRequest } from "@/utils/http";
import {
  interpret,
  isFailure,
  type ExpectShape,
  type Outcome
} from "./envelope";
import { notifyAuthExpired } from "./authEvents";
import { unknownOutcomeHint } from "./policy";
export async function callApi<T = unknown>(
  req: WireRequest,
  expect: ExpectShape = "any"
): Promise<Outcome<T>> {
  try {
    const wire = await sendWire(req);
    const outcome = interpret<T>(wire, expect);
    if (isFailure(outcome) && outcome.kind === "auth") {
      notifyAuthExpired({ reason: "http_401", url: req.path });
    }
    return outcome;
  } catch (error) {
    if (error instanceof TransportError) {
      if (error.kind === "canceled") {
        return {
          ok: false,
          kind: "canceled",
          message: "请求已取消",
          shape: "transport",
          status: 0
        };
      }
      return {
        ok: false,
        kind: "network",
        message: `${error.message}（${unknownOutcomeHint(req.opId)}）`,
        shape: "transport",
        status: 0
      };
    }
    return {
      ok: false,
      kind: "network",
      message: "请求未能完成",
      shape: "transport",
      status: 0
    };
  }
}
