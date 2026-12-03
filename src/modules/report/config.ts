import {
  systemDeptTree,
  systemGroupList,
  systemGroupMembers
} from "@/api/system";
import { isFailure } from "@/api/adapters/envelope";
import { matchStateGroup, type StateDomain } from "@/modules/flow/state/config";
export interface OptionItem {
  value: string;
  label: string;
}
export interface ReportColumn {
  key: string;
  label: string;
  width?: string;
}
export const planReportColumns: ReportColumn[] = [
  { key: "realName", label: "员工姓名", width: "110" },
  { key: "userName", label: "登录名", width: "120" },
  { key: "deptName", label: "所属部门", width: "150" },
  { key: "mobile", label: "手机号", width: "130" },
  { key: "planMonth", label: "报告周期", width: "100" },
  { key: "planFinishRate", label: "计划完成率", width: "110" }
];
const COLUMN_LABELS_BY_DOMAIN: Record<StateDomain, Record<string, string>> = {
  leak: {
    planMonth: "报告月份",
    planFinishRate: "报告周期内计划完成率"
  },
  equip: {
    planFinishRate: "报告周期内计划完成率"
  }
};
export const LEAK_LINE_LABEL = "测漏总结";
export function reportColumnLabel(
  domain: StateDomain,
  column: ReportColumn
): string {
  return COLUMN_LABELS_BY_DOMAIN[domain][column.key] ?? column.label;
}
export const monthOptions = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: `${index + 1} 月`
}));
export const rateText = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  const rate = Number(value);
  return Number.isFinite(rate) ? `${Math.round(rate)}%` : "—";
};
export async function loadDeptOptions(): Promise<{
  options: OptionItem[];
  error?: string;
}> {
  const outcome = await systemDeptTree();
  if (isFailure(outcome)) return { options: [], error: outcome.message };
  return {
    options: outcome.data
      .filter(dept => dept.id)
      .map(dept => ({
        value: String(dept.id),
        label: String(dept.name ?? dept.id)
      }))
  };
}
export async function loadReportUsers(domain: StateDomain): Promise<{
  options: OptionItem[];
  error?: string;
}> {
  const groupsOutcome = await systemGroupList();
  if (isFailure(groupsOutcome)) {
    return { options: [], error: groupsOutcome.message };
  }
  const groups = groupsOutcome.data.filter(
    group => group.groupId && matchStateGroup(domain, group)
  );
  if (groups.length === 0) return { options: [] };
  const seen = new Set<string>();
  const options: OptionItem[] = [];
  let firstError = "";
  const memberResults = await Promise.all(
    groups.map(group =>
      group.groupId ? systemGroupMembers(group.groupId) : Promise.resolve(null)
    )
  );
  memberResults.forEach(result => {
    if (result === null) return;
    if (isFailure(result)) {
      firstError ||= result.message;
      return;
    }
    result.data.forEach(member => {
      if (String(member.memberType ?? "").toUpperCase() !== "U") return;
      const id = member.memberId;
      if (!id || seen.has(id)) return;
      seen.add(id);
      options.push({
        value: String(id),
        label: String(member.memberName ?? id)
      });
    });
  });
  return options.length > 0
    ? { options }
    : { options, error: firstError || undefined };
}
export const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
