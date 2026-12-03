import type { Component } from "vue";
import Building2 from "~icons/ri/building-2-line";
import Community from "~icons/ri/community-line";
import Drop from "~icons/ri/drop-line";
import FlowChart from "~icons/ri/flow-chart";
import Flask from "~icons/ri/flask-line";
import InboxArchive from "~icons/ri/inbox-archive-line";
import MapPin from "~icons/ri/map-pin-2-line";
import NodeTree from "~icons/ri/node-tree";
import Radar from "~icons/ri/radar-line";
import Speed from "~icons/ri/speed-line";
import Stack from "~icons/ri/stack-line";
import UserCommunity from "~icons/ri/user-community-line";
import type { MonitorNodeKind } from "../tree";
export interface TreeIcon {
  icon: Component;
  tone: "plant" | "panel" | "group" | "device" | "warn";
}
export const TREE_ICONS: Record<MonitorNodeKind, TreeIcon> = {
  plant: { icon: Community, tone: "plant" },
  panorama: { icon: FlowChart, tone: "panel" },
  pumpRoom: { icon: Speed, tone: "panel" },
  chlorine: { icon: Flask, tone: "panel" },
  pressureStation: { icon: Radar, tone: "panel" },
  category: { icon: Stack, tone: "group" },
  well: { icon: Drop, tone: "device" },
  pressPoint: { icon: MapPin, tone: "device" },
  bigUserGroup: { icon: UserCommunity, tone: "group" },
  area: { icon: NodeTree, tone: "group" },
  bigUser: { icon: Building2, tone: "device" },
  ungrouped: { icon: InboxArchive, tone: "warn" }
};
export const CODE_SUFFIX_KINDS: ReadonlySet<MonitorNodeKind> = new Set([
  "well",
  "pressPoint",
  "bigUser"
]);
export function treeIconOf(kind: MonitorNodeKind): TreeIcon {
  return TREE_ICONS[kind] ?? { icon: Stack, tone: "group" };
}
