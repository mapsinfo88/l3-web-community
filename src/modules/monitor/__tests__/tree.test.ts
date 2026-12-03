import { describe, expect, it } from "vitest";
import type { AreaDeviceView, DeviceNodeView } from "../types";
import {
  BIG_USER_AREA_PREFIX,
  buildMonitorTree,
  CATEGORY_LEVEL,
  UNGROUPED_ID,
  type MonitorTreeNode
} from "../tree";
function device(
  code: string,
  parentCode: string,
  deviceName: string,
  deviceType: string,
  levels: string
): DeviceNodeView {
  return {
    id: null,
    code,
    parentCode,
    name: deviceName,
    deviceType,
    levels,
    isLeaf: levels !== CATEGORY_LEVEL,
    extendAttr: "",
    lng: null,
    lat: null,
    raw: {}
  };
}
function area(code: string, parentCode: string, name: string): AreaDeviceView {
  return { code, name, parentCode, areaType: "1", deviceType: "区域" };
}
const plants = [
  device("c1", "c0", "五里坨", "水站", "1"),
  device("c2", "c0", "杨庄", "水站", "1")
];
const deviceRows = [
  device("c11", "c1", "水源井", "水源井", CATEGORY_LEVEL),
  device("c21", "c2", "水源井", "水源井", CATEGORY_LEVEL),
  device("c22", "c2", "测压点", "监测点", CATEGORY_LEVEL),
  device("c111", "c11", "17#", "水源井", "3"),
  device("c211", "c21", "1#", "水源井", "3"),
  device("c221", "c22", "水站", "监测点", "3")
];
function child(node: MonitorTreeNode | undefined, ...path: string[]) {
  return path.reduce<MonitorTreeNode | undefined>(
    (current, name) => current?.children?.find(item => item.name === name),
    node
  );
}
describe("在线监测导航树建树", () => {
  const tree = buildMonitorTree({
    plants,
    devices: deviceRows,
    areas: [
      area("1", `${BIG_USER_AREA_PREFIX}c2`, "区域1"),
      area("2", "1", "古城区")
    ],
    pressurePlantCodes: ["c2"]
  });
  it("类别行成为水厂下的父节点，设备行挂在类别下而不是平铺", () => {
    const wulituo = tree.nodes.find(node => node.code === "c1");
    const yangzhuang = tree.nodes.find(node => node.code === "c2");
    expect(wulituo?.kind).toBe("plant");
    const wellCategory = child(yangzhuang, "水源井");
    expect(wellCategory?.kind).toBe("category");
    expect(wellCategory?.isLeaf).toBe(false);
    expect(wellCategory?.children?.map(node => node.name)).toEqual(["1#"]);
    expect(wellCategory?.children?.[0].kind).toBe("well");
    expect(wellCategory?.children?.[0].isLeaf).toBe(true);
    expect(child(wulituo, "水源井")?.children?.map(node => node.name)).toEqual([
      "17#"
    ]);
  });
  it("类别显示名取 deviceName，不写死 deviceType", () => {
    const yangzhuang = tree.nodes.find(node => node.code === "c2");
    const pointCategory = child(yangzhuang, "测压点");
    expect(pointCategory?.deviceType).toBe("监测点");
    expect(pointCategory?.children?.[0].kind).toBe("pressPoint");
  });
  it("levels 丢失时按被引用为 parentcode 认出类别行", () => {
    const built = buildMonitorTree({
      plants,
      devices: [
        device("c21", "c2", "水源井", "水源井", ""),
        device("c211", "c21", "1#", "水源井", "")
      ],
      areas: [],
      pressurePlantCodes: []
    });
    const category = child(
      built.nodes.find(node => node.code === "c2"),
      "水源井"
    );
    expect(category?.kind).toBe("category");
    expect(category?.children?.map(node => node.code)).toEqual(["c211"]);
    expect(built.ungrouped).toEqual([]);
  });
  it("挂不上水厂或类别的行收进未分组而不是留在水厂根上", () => {
    const built = buildMonitorTree({
      plants,
      devices: [device("c999", "c9", "野井", "水源井", "3")],
      areas: [],
      pressurePlantCodes: []
    });
    const ungrouped = built.nodes.find(node => node.id === UNGROUPED_ID);
    expect(ungrouped?.kind).toBe("ungrouped");
    expect(ungrouped?.children?.map(node => node.code)).toEqual(["c999"]);
    expect(built.nodes.filter(node => node.kind === "ungrouped")).toHaveLength(
      1
    );
    expect(built.ungrouped).toHaveLength(1);
    expect(built.nodes.at(-1)?.id).toBe(UNGROUPED_ID);
  });
  it("加压站面板入口只给真有加压站子设备的水厂", () => {
    const panelNames = (code: string) =>
      tree.nodes
        .find(node => node.code === code)
        ?.children?.filter(node => node.kind !== "category")
        .map(node => node.name) ?? [];
    expect(panelNames("c2")).toContain("加压站工艺流程监测");
    expect(panelNames("c1")).not.toContain("加压站工艺流程监测");
  });
  it("大用户顶层区域挂回它所属水厂，子区域继续嵌套", () => {
    const yangzhuang = tree.nodes.find(node => node.code === "c2");
    const group = yangzhuang?.children?.find(
      node => node.kind === "bigUserGroup"
    );
    expect(group?.name).toBe("大用户数据");
    expect(group?.code).toBe(`${BIG_USER_AREA_PREFIX}c2`);
    expect(group?.parentCode).toBe("c2");
    expect(group?.children?.map(node => node.name)).toEqual(["区域1"]);
    expect(child(group, "区域1")?.children?.map(node => node.name)).toEqual([
      "古城区"
    ]);
    const wulituo = tree.nodes.find(node => node.code === "c1");
    expect(wulituo?.children?.some(node => node.kind === "bigUserGroup")).toBe(
      false
    );
  });
});
