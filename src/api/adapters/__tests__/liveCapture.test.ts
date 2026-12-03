import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { classify, interpret, isFailure, isSuccess } from "../envelope";
import { repoRoot } from "./fixtures";
const capturePath =
  process.env.L3_LIVE_CAPTURE ??
  path.join(repoRoot, "reports", "live-capture.json");
const hasCapture = existsSync(capturePath);
const capture = hasCapture
  ? (JSON.parse(readFileSync(capturePath, "utf8")) as {
      capturedAt: string;
      base: string;
      cases: Array<{
        opId: string;
        route: string;
        expect?: "any" | "object" | "array";
        status: number;
        contentType: string;
        upstreamDown?: boolean;
        body: string;
      }>;
    })
  : null;
const skipped = !hasCapture;
const allCases = capture?.cases ?? [];
const upstreamDownCases = allCases.filter(c => c.upstreamDown === true);
const TRANSPORT_ABSENT_STATUS = new Set([502, 503, 504]);
const transportAbsentCases = allCases.filter(
  c => c.upstreamDown !== true && TRANSPORT_ABSENT_STATUS.has(c.status)
);
const cases = allCases.filter(
  c => c.upstreamDown !== true && !TRANSPORT_ABSENT_STATUS.has(c.status)
);
describe.skipIf(skipped)("真实响应复核（reports/live-capture.json）", () => {
  it("上游未监听 / 网关无响应的抓取行数如实上报（不是通过，是缺席）", () => {
    if (upstreamDownCases.length) {
      console.log(
        `[部分复核] ${cases.length}/${allCases.length} 条参与复核；` +
          `${upstreamDownCases.length} 条因上游未监听跳过：` +
          [...new Set(upstreamDownCases.map(c => c.opId.split(".")[0]))].join(
            "、"
          ) +
          " —— 起齐服务后重跑 pnpm live:check 才算全量复核。"
      );
    }
    if (transportAbsentCases.length) {
      console.log(
        `[部分复核] ${transportAbsentCases.length} 条因网关层无可用响应（502/503/504）跳过：` +
          transportAbsentCases
            .map(c => `${c.opId}（HTTP ${c.status}）`)
            .join("、") +
          " —— 这是后端超时项，不是契约形态项，另行登记。"
      );
    }
    expect(
      cases.length + upstreamDownCases.length + transportAbsentCases.length
    ).toBe(allCases.length);
  });
  it("每条抓取都能被 adapter 解释成契约声明的形态", () => {
    const problems: string[] = [];
    for (const item of cases) {
      const wire = {
        url: `${capture?.base ?? ""}${item.route}`,
        status: item.status,
        contentType: item.contentType,
        body: item.body
      };
      const shape = classify(wire).shape;
      const outcome = interpret(wire, item.expect ?? "any");
      const label = `${item.opId}（HTTP ${item.status} / ${item.contentType || "?"}）`;
      if (item.status === 401) {
        problems.push(
          `${label} 凭证已失效（后端裁决 P0-2），带新 token 重跑 live:check`
        );
      } else if (shape === "parse_failed") {
        problems.push(`${label} JSON 解析失败：${item.body.slice(0, 160)}`);
      } else if (shape === "html" || shape === "text") {
        problems.push(
          `${label} 期望 JSON，实为 ${shape}：${item.body.slice(0, 160)}`
        );
      } else if (isFailure(outcome)) {
        problems.push(
          `${label} 业务失败：code/msg=${outcome.message}（kind=${outcome.kind}）`
        );
      } else if (isSuccess(outcome) && outcome.shape !== shape) {
        problems.push(`${label} 形态不一致 ${outcome.shape} ≠ ${shape}`);
      }
    }
    expect(problems).toEqual([]);
  });
  it("抓取里的 data 类型与契约声明一致", () => {
    const wrong: string[] = [];
    for (const item of cases) {
      const declared = item.expect ?? "any";
      if (declared === "any") continue;
      const outcome = interpret(
        {
          url: `${capture?.base ?? ""}${item.route}`,
          status: item.status,
          contentType: item.contentType,
          body: item.body
        },
        declared
      );
      if (!isSuccess(outcome)) {
        wrong.push(`${item.opId} 未取得成功结果，无法比类型`);
        continue;
      }
      if (outcome.noData) continue;
      const actual = Array.isArray(outcome.data)
        ? "array"
        : typeof outcome.data;
      if (actual !== declared) {
        wrong.push(`${item.opId} 契约声明 ${declared}，实得 ${actual}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
if (skipped) {
  it("未做真实环境复核", () => {
    console.log(
      "[跳过] reports/live-capture.json 不存在 —— 真实响应复核未做。" +
        " 需要 api-gateway 起好后运行 pnpm live:check。"
    );
  });
}
