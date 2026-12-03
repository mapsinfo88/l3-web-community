import {
  registerStatusDomain,
  type StatusMetaEntry
} from "@/shared/workbench/status-registry";
export const ROUTING_LABEL_DOMAIN = "routing-label";
const REGISTRY_META: Record<string, StatusMetaEntry> = {
  无流程待办: { label: "无流程待办", tone: "info" },
  当前待办: { label: "当前待办", tone: "warning" },
  超时: { label: "超时", tone: "danger" },
  未上图: { label: "未上图", tone: "warning" }
};
registerStatusDomain(ROUTING_LABEL_DOMAIN, REGISTRY_META, {
  unknownLabel: "raw"
});
