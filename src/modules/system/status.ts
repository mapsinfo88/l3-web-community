import {
  registerStatusDomain,
  type StatusMetaEntry,
  type TagTone
} from "@/shared/workbench/status-registry";
export const SYSTEM_LABEL_DOMAIN = "system-label";
const LABEL_TONES: Record<string, TagTone> = {
  启用: "success",
  激活: "success",
  成功: "success",
  运行时: "success",
  正常: "success",
  停用: "info",
  已停用: "info",
  禁用: "info",
  需重启: "warning",
  草稿: "warning",
  失败: "danger",
  按钮: "warning",
  "按钮/权限点": "warning",
  菜单: "primary",
  人员: "success",
  用户组: "warning",
  部门: "primary",
  角色: "info",
  男: "primary",
  女: "warning"
};
const LABEL_META: Record<string, StatusMetaEntry> = Object.fromEntries(
  Object.entries(LABEL_TONES).map(([label, tone]) => [label, { label, tone }])
);
registerStatusDomain(SYSTEM_LABEL_DOMAIN, LABEL_META, {
  emptyLabel: "—",
  unknownLabel: "raw"
});
