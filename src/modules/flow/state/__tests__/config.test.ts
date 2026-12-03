import { describe, expect, it } from "vitest";
import {
  currentMonth,
  isDoneStatus,
  matchStateGroup,
  normalizeRoster,
  normalizeStatePoints,
  safeLineColor,
  safeLineWidth
} from "../config";
describe("测漏/设备状态：名册归一", () => {
  it("契约三键与老接口大写键都能认，按登录名去重", () => {
    expect(
      normalizeRoster([
        { id: "u1", realName: "张三", userName: "zhangsan" },
        { ID: "u2", REALNAME: "李四", USERNAME: "lisi" },
        { id: "u1b", realName: "张三（重复）", userName: "zhangsan" }
      ])
    ).toEqual([
      { id: "u2", userName: "lisi", realName: "李四" },
      { id: "u1", userName: "zhangsan", realName: "张三" }
    ]);
  });
  it("缺登录名的行丢弃（状态查询按 sys_user.UserName 取数）", () => {
    expect(
      normalizeRoster([{ realName: "无账号" }, { userName: "wangwu" }])
    ).toEqual([{ id: "wangwu", userName: "wangwu", realName: "wangwu" }]);
  });
  it("摊平老接口偶尔多套的一层数组", () => {
    expect(
      normalizeRoster([[{ id: "u1", realName: "张三", userName: "zs" }]])
    ).toHaveLength(1);
  });
  it("组类型匹配：jishuban / zhamenban，类型缺失时按组名兜底", () => {
    expect(matchStateGroup("leak", { groupType: "jishuban" })).toBe(true);
    expect(matchStateGroup("leak", { groupType: "JISHUBAN " })).toBe(true);
    expect(
      matchStateGroup("leak", { groupType: null, groupName: "技术班组" })
    ).toBe(true);
    expect(matchStateGroup("leak", { groupType: "zhamenban" })).toBe(false);
    expect(matchStateGroup("equip", { groupType: "zhamenban" })).toBe(true);
    expect(
      matchStateGroup("equip", { groupType: "", groupName: "闸门班" })
    ).toBe(true);
    expect(matchStateGroup("equip", { groupType: "jishuban" })).toBe(false);
  });
});
describe("测漏/设备状态：点位归一", () => {
  it("契约大写键：线宽转数字、时间截到分钟、任务 ID 保留", () => {
    expect(
      normalizeStatePoints([
        {
          TaskId: "38416730-b665-490b-9256-3ef3350e8ec6",
          LineObjID: "L0001",
          LineStatus: "1",
          LineColor: "red",
          LineWidth: "3",
          LeakTime: "2016-08-05 10:00:00"
        }
      ])
    ).toEqual([
      {
        lineObjId: "L0001",
        lineStatus: "1",
        lineColor: "red",
        lineWidth: 3,
        time: "2016-08-05 10:00",
        taskId: "38416730-b665-490b-9256-3ef3350e8ec6"
      }
    ]);
  });
  it("老 JS 小写键也认；设备域用 EquipTime", () => {
    expect(
      normalizeStatePoints([
        {
          taskid: "t1",
          lineobjid: "L0002",
          linestatus: "1",
          linecolor: "#00e100",
          linewidth: 5,
          equiptime: "2026-11-02T09:18:00.000+00:00"
        }
      ])
    ).toEqual([
      {
        lineObjId: "L0002",
        lineStatus: "1",
        lineColor: "#00e100",
        lineWidth: 5,
        time: "2026-11-02 09:18",
        taskId: "t1"
      }
    ]);
  });
  it("缺 LineObjID 的行丢弃；缺时间留破折号；按时间倒序", () => {
    const points = normalizeStatePoints([
      { LineObjID: "", LineStatus: "1" },
      { LineObjID: "L-old", LeakTime: "2016-08-01 10:00:00" },
      { LineObjID: "L-new", LeakTime: "2016-08-05 10:00:00" },
      { LineObjID: "L-none" }
    ]);
    expect(points.map(point => point.lineObjId)).toEqual([
      "L-new",
      "L-old",
      "L-none"
    ]);
    expect(points[2].time).toBe("—");
    expect(points[2].lineWidth).toBe(3);
  });
});
describe("测漏/设备状态：状态与样式", () => {
  it("只有 LineStatus=1 算已测/已维护，其他值不上图", () => {
    expect(isDoneStatus("1")).toBe(true);
    expect(isDoneStatus("0")).toBe(false);
    expect(isDoneStatus("2")).toBe(false);
    expect(isDoneStatus("")).toBe(false);
  });
  it("线色只接受可识别格式，认不出按已测/其他回落", () => {
    expect(safeLineColor("#00e100", true)).toBe("#00e100");
    expect(safeLineColor("RED", true)).toBe("red");
    expect(safeLineColor("rgb(0, 225, 0)", true)).toBe("rgb(0, 225, 0)");
    expect(safeLineColor("url(javascript:alert(1))", true)).toBe("#1f9d6b");
    expect(safeLineColor("", false)).toBe("#c0c4cc");
  });
  it("线宽夹在 1..10", () => {
    expect(safeLineWidth(0)).toBe(1);
    expect(safeLineWidth(99)).toBe(10);
    expect(safeLineWidth(2.6)).toBe(3);
    expect(safeLineWidth(Number.NaN)).toBe(3);
  });
});
describe("测漏/设备状态：月份默认值", () => {
  it("当前月份是 YYYY-MM（地图页顶栏的默认查询月份）", () => {
    expect(currentMonth()).toMatch(/^\d{4}-\d{2}$/);
  });
});
