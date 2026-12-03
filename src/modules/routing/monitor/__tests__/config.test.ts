import { describe, expect, it } from "vitest";
import {
  formatMeters,
  normalizeInspectorPositions,
  normalizeInspectors,
  positionKey,
  toAnchors
} from "../config";
function localMinute(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
describe("巡检监控：人员名单归一", () => {
  it("契约 camelCase 与老接口大写键都能认", () => {
    expect(
      normalizeInspectors([
        { id: "u1", realName: "张三", userName: "zhangsan" },
        { ID: "u2", REALNAME: "李四", USERNAME: "lisi" }
      ])
    ).toEqual([
      { id: "u1", realName: "张三", userName: "zhangsan" },
      { id: "u2", realName: "李四", userName: "lisi" }
    ]);
  });
  it("id 缺失时用登录名兜底，整行都空则丢弃", () => {
    expect(
      normalizeInspectors([{ userName: "wangwu" }, {}, null as never])
    ).toEqual([{ id: "wangwu", realName: "", userName: "wangwu" }]);
  });
  it("摊平老接口偶尔多套的一层数组", () => {
    expect(
      normalizeInspectors([[{ id: "u1", realName: "张三", userName: "zs" }]])
    ).toHaveLength(1);
  });
});
describe("巡检监控：最新坐标归一", () => {
  it("契约样例全大写：数字字符串转数字、时间截到分钟", () => {
    expect(
      normalizeInspectorPositions([
        {
          ID: "00cf6239-0337-497a-9d22-bd1683cc4fe1",
          NAME: "高嵩",
          X: "495404.121",
          Y: "319934.1869999999",
          TIME: "2016-08-30 13:43:18.0",
          ACCOUNT: "gaosong",
          TASK_ID: "2357c6ad-ad74-461b-ae5e-56812a815de4"
        }
      ])
    ).toEqual([
      {
        account: "gaosong",
        name: "高嵩",
        x: 495404.121,
        y: 319934.1869999999,
        time: "2016-08-30 13:43",
        taskId: "2357c6ad-ad74-461b-ae5e-56812a815de4"
      }
    ]);
  });
  it("老 JS 的小写 x/y/name/account 也认，数字直接收", () => {
    expect(
      normalizeInspectorPositions([
        {
          x: 496000,
          y: 320500,
          name: "李四",
          account: "lisi",
          timeString: "2026-11-02T09:18:00.000+00:00"
        }
      ])
    ).toEqual([
      {
        account: "lisi",
        name: "李四",
        x: 496000,
        y: 320500,
        time: localMinute("2026-11-02T09:18:00.000+00:00"),
        taskId: ""
      }
    ]);
  });
  it("坐标缺失、空串或非数字的行丢弃，不编 0,0", () => {
    expect(
      normalizeInspectorPositions([
        { ACCOUNT: "a", X: "", Y: "319934" },
        { ACCOUNT: "b", X: "495404" },
        { ACCOUNT: "c", X: "abc", Y: "319934" },
        { ACCOUNT: "d", X: null, Y: null },
        { ACCOUNT: "ok", X: "1", Y: "2" }
      ])
    ).toEqual([{ account: "ok", name: "", x: 1, y: 2, time: "—", taskId: "" }]);
  });
  it("名字缺失时留空由页面兜底，不把 null 变成字符串", () => {
    const [point] = normalizeInspectorPositions([
      { ACCOUNT: "lisi", X: "1", Y: "2", NAME: null }
    ]);
    expect(point.name).toBe("");
  });
});
describe("巡检监控：投影坐标 → 底图经纬度", () => {
  const at = (x: number, y: number) => ({
    account: "a",
    name: "A",
    x,
    y,
    time: "",
    taskId: ""
  });
  it("正常序（X=东坐标、Y=北坐标）直接换算，落在石景山", () => {
    const [anchor] = toAnchors([at(487175.78, 306141.712)]);
    expect(anchor.placeable).toBe(true);
    expect(anchor.swapped).toBe(false);
    expect(anchor.lng).toBeCloseTo(116.2008, 3);
    expect(anchor.lat).toBeCloseTo(39.9213, 3);
  });
  it("X/Y 写反的行按 (Y,X) 纠正后仍落在城区，并标 swapped", () => {
    const [anchor] = toAnchors([at(306271.126, 487009.543)]);
    expect(anchor.placeable).toBe(true);
    expect(anchor.swapped).toBe(true);
    expect(anchor.lng).toBeCloseTo(116.1989, 3);
    expect(anchor.lat).toBeCloseTo(39.9224, 3);
  });
  it("两种序都在范围外的脏数据不坐标上图，也不改写原始 x/y", () => {
    const [anchor] = toAnchors([at(68362.069, 337638.572)]);
    expect(anchor.placeable).toBe(false);
    expect(anchor.x).toBe(68362.069);
    expect(anchor.y).toBe(337638.572);
  });
  it("空数组为空", () => {
    expect(toAnchors([])).toEqual([]);
  });
  it("点位键优先登录名，没有登录名时退化成坐标", () => {
    expect(
      positionKey({
        account: "lisi",
        name: "李四",
        x: 1,
        y: 2,
        time: "",
        taskId: ""
      })
    ).toBe("lisi");
    expect(
      positionKey({ account: "", name: "", x: 1, y: 2, time: "", taskId: "" })
    ).toBe("1,2");
  });
});
describe("巡检监控：米制坐标显示", () => {
  it("抹掉 varchar 带进来的浮点噪声，保留到毫米", () => {
    expect(formatMeters(306274.13100000005)).toBe("306274.131");
    expect(formatMeters(487175.78)).toBe("487175.78");
    expect(formatMeters(487175.7804)).toBe("487175.78");
  });
  it("非有限数给破折号，不显示 NaN", () => {
    expect(formatMeters(Number.NaN)).toBe("—");
    expect(formatMeters(Number.POSITIVE_INFINITY)).toBe("—");
  });
});
