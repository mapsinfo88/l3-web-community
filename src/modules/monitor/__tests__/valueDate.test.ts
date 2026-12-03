import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import type { RawPressPoint } from "@/api/monitor";
import { toPressPointView } from "../types";
const ISO = "2016-10-08T14:52:54.000+00:00";
function pressPoint(valueDate: RawPressPoint["valueDate"]) {
  return {
    code: "c221",
    deviceName: "水站",
    press: 0.2782,
    valueDate
  } as RawPressPoint;
}
describe("valueDate 归一化", () => {
  it("认毫秒整数（时间戳形状）", () => {
    const view = toPressPointView(pressPoint(1475936574000));
    expect(view.collectedAtText).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/
    );
  });
  it("认 ISO-8601 字符串（新后端形状）", () => {
    const view = toPressPointView(pressPoint(ISO));
    expect(view.collectedAtText).toBe(dayjs(ISO).format("YYYY-MM-DD HH:mm:ss"));
  });
  it("缺失与非法值仍然是空，不猜时间", () => {
    for (const raw of [undefined, null, "", "not-a-date"]) {
      expect(toPressPointView(pressPoint(raw)).collectedAtText).toBe("");
    }
  });
});
