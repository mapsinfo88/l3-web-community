import {
  registerStatusDomain,
  type StatusMetaEntry
} from "@/shared/workbench/status-registry";
export const FLOW_LABEL_DOMAIN = "flow-label";
const LABEL_META: Record<string, StatusMetaEntry> = {
  已超时: { label: "已超时", tone: "danger" },
  未签收: { label: "未签收", tone: "warning" },
  办理人: { label: "办理人", tone: "info" },
  已签: { label: "已签", tone: "success" },
  已跳过: { label: "已跳过", tone: "info" },
  待签: { label: "待签", tone: "warning" },
  已结束: { label: "已结束", tone: "info" },
  运行中: { label: "运行中", tone: "success" },
  已停用: { label: "已停用", tone: "info" },
  生效中: { label: "生效中", tone: "success" },
  未到生效时间: { label: "未到生效时间", tone: "warning" },
  全部流程: { label: "全部流程", tone: "info" },
  流程范围: { label: "流程范围", tone: "info" },
  当前节点: { label: "当前节点", tone: "success" },
  待办任务: { label: "待办任务", tone: "info" },
  已挂起: { label: "已挂起", tone: "warning" },
  已部署: { label: "已部署", tone: "success" },
  未部署: { label: "未部署", tone: "info" },
  流程停用: { label: "流程停用", tone: "danger" },
  启动版本: { label: "启动版本", tone: "warning" },
  "无 XML": { label: "无 XML", tone: "danger" },
  只读: { label: "只读", tone: "info" },
  未保存: { label: "未保存", tone: "warning" },
  当前连线是该网关的默认流: {
    label: "当前连线是该网关的默认流",
    tone: "success"
  },
  "能力-可用": { label: "能力清单可用", tone: "success" },
  "能力-不可用": { label: "能力清单不可用", tone: "danger" },
  "能力-加载中": { label: "能力清单加载中", tone: "info" },
  "服务原话-成功": { label: "服务原话", tone: "success" },
  "服务原话-失败": { label: "服务原话", tone: "warning" },
  "判定-持有": { label: "流程节点判定", tone: "success" },
  "判定-未持有": { label: "流程节点判定", tone: "info" },
  "判定-未知": { label: "流程节点判定", tone: "info" }
};
registerStatusDomain(FLOW_LABEL_DOMAIN, LABEL_META, {
  emptyLabel: "—",
  unknownLabel: "raw"
});
