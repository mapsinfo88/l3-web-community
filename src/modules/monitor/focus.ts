import type { MonitorTreeNode } from "./tree";
export const DEVICE_BY = "device";
export type MonitorFocusTarget =
  | {
      readonly kind: "none";
    }
  | {
      readonly kind: "device";
      readonly code: string;
    }
  | {
      readonly kind: "unsupportedBy";
      readonly by: string;
    };
export function parseMonitorFocusQuery(
  query: Record<string, unknown>
): MonitorFocusTarget {
  const raw = query.focus;
  const code = typeof raw === "string" ? raw.trim() : "";
  if (!code) return { kind: "none" };
  const by = typeof query.by === "string" ? query.by.trim() : "";
  if (!by || by === DEVICE_BY) return { kind: "device", code };
  return { kind: "unsupportedBy", by };
}
export interface DeviceNodeMatch {
  readonly node: MonitorTreeNode;
  readonly ancestorIds: readonly string[];
}
const DEVICE_KINDS: readonly MonitorTreeNode["kind"][] = ["well", "pressPoint"];
export function findDeviceNode(
  nodes: readonly MonitorTreeNode[],
  code: string
): DeviceNodeMatch | null {
  if (!code) return null;
  for (const node of nodes) {
    if (DEVICE_KINDS.includes(node.kind) && node.code === code)
      return { node, ancestorIds: [] };
    if (node.children?.length) {
      const found = findDeviceNode(node.children, code);
      if (found)
        return {
          node: found.node,
          ancestorIds: [node.id, ...found.ancestorIds]
        };
    }
  }
  return null;
}
