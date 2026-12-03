import type { AreaDeviceView, BigUserNodeView, DeviceNodeView } from "./types";
export type MonitorNodeKind =
  | "plant"
  | "panorama"
  | "pumpRoom"
  | "chlorine"
  | "pressureStation"
  | "category"
  | "well"
  | "pressPoint"
  | "bigUserGroup"
  | "area"
  | "bigUser"
  | "ungrouped";
export interface MonitorTreeNode {
  id: string;
  kind: MonitorNodeKind;
  code: string;
  parentCode: string;
  name: string;
  deviceType: string;
  isLeaf: boolean;
  extendAttr?: string;
  children?: MonitorTreeNode[];
}
export const PANEL_NODES: {
  kind: MonitorNodeKind;
  name: string;
}[] = [
  { kind: "panorama", name: "工艺流程总图监测" },
  { kind: "pumpRoom", name: "泵房工艺流程监测" },
  { kind: "chlorine", name: "加氯系统工艺流程监测" },
  { kind: "pressureStation", name: "加压站工艺流程监测" }
];
export const BIG_USER_AREA_PREFIX = "dyh_";
export const CATEGORY_LEVEL = "2";
export const UNGROUPED_ID = "ungrouped";
export interface MonitorTreeResult {
  nodes: MonitorTreeNode[];
  ungrouped: MonitorTreeNode[];
}
export function isPanelKind(
  kind: MonitorNodeKind
): kind is "panorama" | "pumpRoom" | "chlorine" | "pressureStation" {
  return PANEL_NODES.some(panel => panel.kind === kind);
}
export function buildMonitorTree(params: {
  plants: DeviceNodeView[];
  devices: DeviceNodeView[];
  areas: AreaDeviceView[];
  pressurePlantCodes: string[];
}): MonitorTreeResult {
  const pressurePlants = new Set(params.pressurePlantCodes);
  const roots: MonitorTreeNode[] = [];
  const plantNodes = new Map<string, MonitorTreeNode>();
  for (const plant of params.plants) {
    if (!plant.code) continue;
    const node: MonitorTreeNode = {
      id: `plant:${plant.code}`,
      kind: "plant",
      code: plant.code,
      parentCode: plant.parentCode,
      name: plant.name || plant.code,
      deviceType: plant.deviceType || "水厂",
      isLeaf: false,
      children: PANEL_NODES.filter(
        panel =>
          panel.kind !== "pressureStation" || pressurePlants.has(plant.code)
      ).map(panel => ({
        id: `panel:${panel.kind}:${plant.code}`,
        kind: panel.kind,
        code: plant.code,
        parentCode: plant.code,
        name: panel.name,
        deviceType: panel.name,
        isLeaf: true
      }))
    };
    plantNodes.set(plant.code, node);
    roots.push(node);
  }
  const deviceRows = params.devices.filter(device => device.code);
  const parentCodes = new Set(deviceRows.map(row => row.parentCode));
  const categoryNodes = new Map<string, MonitorTreeNode>();
  for (const row of deviceRows) {
    if (row.levels !== CATEGORY_LEVEL && !parentCodes.has(row.code)) continue;
    categoryNodes.set(row.code, {
      id: `category:${row.code}`,
      kind: "category",
      code: row.code,
      parentCode: row.parentCode,
      name: row.name || row.code,
      deviceType: row.deviceType,
      isLeaf: false,
      children: []
    });
  }
  const ungrouped: MonitorTreeNode[] = [];
  for (const row of deviceRows) {
    const category = categoryNodes.get(row.code);
    if (category) {
      const plant = plantNodes.get(row.parentCode);
      if (plant?.children) plant.children.push(category);
      else ungrouped.push(category);
      continue;
    }
    const kind: MonitorNodeKind =
      row.deviceType === "监测点" ? "pressPoint" : "well";
    const node: MonitorTreeNode = {
      id: `${kind}:${row.code}`,
      kind,
      code: row.code,
      parentCode: row.parentCode,
      name: row.name || row.code,
      deviceType: row.deviceType,
      isLeaf: true,
      extendAttr: row.extendAttr
    };
    const parent =
      categoryNodes.get(row.parentCode) ?? plantNodes.get(row.parentCode);
    if (parent?.children) parent.children.push(node);
    else ungrouped.push(node);
  }
  const areaNodes = new Map<string, MonitorTreeNode>();
  for (const area of params.areas) {
    if (!area.code) continue;
    areaNodes.set(area.code, {
      id: `area:${area.code}`,
      kind: "area",
      code: area.code,
      parentCode: area.parentCode,
      name: area.name || area.code,
      deviceType: area.deviceType,
      isLeaf: false,
      children: []
    });
  }
  const groups = new Map<string, MonitorTreeNode>();
  for (const areaNode of areaNodes.values()) {
    const parentArea = areaNodes.get(areaNode.parentCode);
    if (parentArea) {
      parentArea.children?.push(areaNode);
      continue;
    }
    const groupCode = areaNode.parentCode;
    if (!groupCode) {
      roots.push(areaNode);
      continue;
    }
    let group = groups.get(groupCode);
    if (!group) {
      group = {
        id: `bigUserGroup:${groupCode}`,
        kind: "bigUserGroup",
        code: groupCode,
        parentCode: groupCode.startsWith(BIG_USER_AREA_PREFIX)
          ? groupCode.slice(BIG_USER_AREA_PREFIX.length)
          : "",
        name: "大用户数据",
        deviceType: "",
        isLeaf: false,
        children: []
      };
      groups.set(groupCode, group);
    }
    group.children?.push(areaNode);
  }
  for (const group of groups.values()) {
    const parent = plantNodes.get(group.parentCode);
    if (parent?.children) parent.children.push(group);
    else roots.push(group);
  }
  if (ungrouped.length) {
    roots.push({
      id: UNGROUPED_ID,
      kind: "ungrouped",
      code: "",
      parentCode: "",
      name: "未分组",
      deviceType: "",
      isLeaf: false,
      children: ungrouped
    });
  }
  return { nodes: roots, ungrouped };
}
export function toBigUserTreeNodes(
  users: BigUserNodeView[]
): MonitorTreeNode[] {
  return users
    .filter(user => user.code)
    .map(user => ({
      id: `bigUser:${user.code}`,
      kind: "bigUser" as const,
      code: user.code,
      parentCode: user.parentCode,
      name: user.name || user.code,
      deviceType: user.deviceType,
      isLeaf: true
    }));
}
