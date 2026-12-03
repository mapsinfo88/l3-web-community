import { describe, expect, it } from "vitest";
import type { DeviceNodeView } from "../types";
import { buildMonitorTree, CATEGORY_LEVEL } from "../tree";
import { DEVICE_BY, findDeviceNode, parseMonitorFocusQuery } from "../focus";
function device(
  code: string,
  parentCode: string,
  name: string,
  deviceType: string,
  levels: string
): DeviceNodeView {
  return {
    id: null,
    code,
    parentCode,
    name,
    deviceType,
    levels,
    isLeaf: levels !== CATEGORY_LEVEL,
    extendAttr: "",
    lng: null,
    lat: null,
    raw: {}
  };
}
const tree = buildMonitorTree({
  plants: [device("c1", "", "乌里托水厂", "水厂", "1")],
  devices: [
    device("c11", "c1", "水源井", "水源井", "2"),
    device("c111", "c11", "1#", "水源井", "3"),
    device("c12", "c1", "监测点", "监测点", "2"),
    device("c121", "c12", "P1", "监测点", "3")
  ],
  areas: [],
  pressurePlantCodes: []
}).nodes;
describe("parseMonitorFocusQuery", () => {
  it("没有 focus 就是正常进入，不动页面状态", () => {
    expect(parseMonitorFocusQuery({})).toEqual({ kind: "none" });
    expect(parseMonitorFocusQuery({ focus: "" })).toEqual({ kind: "none" });
    expect(parseMonitorFocusQuery({ focus: "   " })).toEqual({ kind: "none" });
  });
  it("by=device 与省略 by 都按设备编号定位", () => {
    expect(parseMonitorFocusQuery({ focus: "c111", by: DEVICE_BY })).toEqual({
      kind: "device",
      code: "c111"
    });
    expect(parseMonitorFocusQuery({ focus: "c111" })).toEqual({
      kind: "device",
      code: "c111"
    });
  });
  it("标识两端空白不影响命中", () => {
    expect(parseMonitorFocusQuery({ focus: " c111 " })).toEqual({
      kind: "device",
      code: "c111"
    });
  });
  it("by 是别的口径时不降级猜测", () => {
    expect(parseMonitorFocusQuery({ focus: "1234", by: "objectid" })).toEqual({
      kind: "unsupportedBy",
      by: "objectid"
    });
  });
});
describe("findDeviceNode", () => {
  it("命中水源井叶子，并带回从根到它的父节点 id", () => {
    const hit = findDeviceNode(tree, "c111");
    expect(hit?.node.kind).toBe("well");
    expect(hit?.node.name).toBe("1#");
    expect(hit?.ancestorIds).toEqual(["plant:c1", "category:c11"]);
  });
  it("命中监测点", () => {
    const hit = findDeviceNode(tree, "c121");
    expect(hit?.node.kind).toBe("pressPoint");
    expect(hit?.ancestorIds).toEqual(["plant:c1", "category:c12"]);
  });
  it("类别行与水厂行都不算命中：它们点了不换面板", () => {
    expect(findDeviceNode(tree, "c11")).toBeNull();
    expect(findDeviceNode(tree, "c1")).toBeNull();
  });
  it("找不到的编号返回 null，由页面出声", () => {
    expect(findDeviceNode(tree, "c999")).toBeNull();
  });
  it("空编号直接算找不到（缺这一列的行转文本就是空串）", () => {
    expect(findDeviceNode(tree, "")).toBeNull();
  });
  it("挂在「未分组」下的设备照样能定位（主图吃的也是同一批台账行）", () => {
    const orphan = buildMonitorTree({
      plants: [device("c1", "", "乌里托水厂", "水厂", "1")],
      devices: [device("c999", "c404", "孤儿井", "水源井", "3")],
      areas: [],
      pressurePlantCodes: []
    }).nodes;
    const hit = findDeviceNode(orphan, "c999");
    expect(hit?.node.kind).toBe("well");
    expect(hit?.ancestorIds).toEqual(["ungrouped"]);
  });
  it("空树不炸", () => {
    expect(findDeviceNode([], "c111")).toBeNull();
  });
});
