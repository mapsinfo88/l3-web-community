import type { AuthMenuNode } from "@/api/portal";
import type { MenuNode } from "./manifest";
export const ALWAYS_VISIBLE_PATHS = ["/portal"];
interface ModuleRule {
  path: string;
  code?: string;
  names: string[];
  why?: string;
}
export const MODULE_TABLE: ModuleRule[] = [
  {
    path: "/gis",
    code: "GIS",
    names: ["管网管理", "GIS分析", "GIS 分析", "GIS"]
  },
  { path: "/monitor", code: "MONITOR", names: ["在线监测"] },
  { path: "/dispatch", code: "DISPATCH", names: ["调度管理"] },
  {
    path: "/routing",
    names: ["巡检管理"],
    why: "非 8 域顶层，code 回退 menuId，只能按名称对表"
  },
  { path: "/leak", code: "LEAK", names: ["测漏管理"] },
  {
    path: "/equip",
    code: "EQUIP",
    names: ["设施维护管理", "设施维护"],
    why: "库里叫「设施维护管理」，manifest 标题少一个「管理」"
  },
  { path: "/kpi", code: "KPI", names: ["绩效分析"] },
  {
    path: "/flow",
    names: ["流程管理"],
    why: "非 8 域顶层，code 回退 menuId"
  },
  {
    path: "/system-setting",
    names: ["系统设置"],
    why: "锚点行全部在库「系统设置」树（seed 8 行 + 报警设置 SEQ71，授权管理员/bpmadmin）；页面 path 保持 /system/*，本 path 仅作顶级标识"
  },
  {
    path: "/system",
    code: "SYSTEM",
    names: ["系统管理", "组织管理"],
    why: "系统管理顶层带规范码 SYSTEM；组织管理非 8 域走名称。普通用户经系统管理/组织管理行命中；管理员勾系统设置时其顶层同为 SYSTEM 码也可命中（子页 strict 细分），双锚点页照常可见"
  }
];
export function normalizeMenuName(name: unknown): string {
  return String(name ?? "")
    .replace(/\s+/g, "")
    .replace(/[（(].*?[)）]/g, "")
    .trim()
    .toLowerCase();
}
export interface MatchedModule {
  path: string;
  via: "code" | "name";
  rule: string;
  backendName: string;
  backendCode: string;
  backendMenuId: string;
}
export interface HiddenModule {
  path: string;
  title: string;
}
export interface UnmatchedTop {
  name: string;
  code: string;
  menuId: string;
}
export interface MenuAccessReport {
  matched: MatchedModule[];
  hidden: HiddenModule[];
  unmatched: UnmatchedTop[];
}
const titleOf = (node: MenuNode): string =>
  String(node?.meta?.title ?? node?.name ?? "");
const codeOf = (node: AuthMenuNode): string => String(node?.code ?? "");
const nameOf = (node: AuthMenuNode): string => String(node?.name ?? "");
const menuIdOf = (node: AuthMenuNode): string => String(node?.menuId ?? "");
export function matchTopModules(
  tops: AuthMenuNode[],
  manifest: MenuNode[] = []
): MenuAccessReport {
  const list = Array.isArray(tops)
    ? tops.filter(node => node && typeof node === "object")
    : [];
  const live = list.filter(node => node.disabled !== true);
  const matched: MatchedModule[] = [];
  for (const rule of MODULE_TABLE) {
    const entry = manifest.find(node => node?.path === rule.path);
    if (!entry) continue;
    const hit =
      (rule.code
        ? live.find(
            node => codeOf(node).toUpperCase() === rule.code!.toUpperCase()
          )
        : undefined) ??
      live.find(node =>
        rule.names.some(
          name => normalizeMenuName(name) === normalizeMenuName(nameOf(node))
        )
      );
    if (!hit) continue;
    matched.push({
      path: rule.path,
      via:
        rule.code && codeOf(hit).toUpperCase() === rule.code.toUpperCase()
          ? "code"
          : "name",
      rule: rule.code ? `${rule.path} ← ${rule.code}` : `${rule.path} ← 名称`,
      backendName: nameOf(hit),
      backendCode: codeOf(hit),
      backendMenuId: menuIdOf(hit)
    });
  }
  const allowed = new Set(matched.map(item => item.path));
  const hidden: HiddenModule[] = manifest
    .filter(
      node =>
        node?.path &&
        !ALWAYS_VISIBLE_PATHS.includes(node.path) &&
        MODULE_TABLE.some(rule => rule.path === node.path) &&
        !allowed.has(node.path)
    )
    .map(node => ({ path: node.path, title: titleOf(node) }));
  const attributable = (node: AuthMenuNode): boolean =>
    MODULE_TABLE.some(
      rule =>
        (!!rule.code &&
          codeOf(node).toUpperCase() === rule.code.toUpperCase()) ||
        rule.names.some(
          name => normalizeMenuName(name) === normalizeMenuName(nameOf(node))
        )
    );
  const unmatched: UnmatchedTop[] = list
    .filter(node => !attributable(node))
    .map(node => ({
      name: nameOf(node),
      code: codeOf(node),
      menuId: menuIdOf(node)
    }));
  return { matched, hidden, unmatched };
}
export function filterManifestByTops(
  manifest: MenuNode[],
  tops: AuthMenuNode[]
) {
  const report = matchTopModules(tops, manifest);
  const allowed = new Set(report.matched.map(item => item.path));
  const gated = new Set(
    MODULE_TABLE.map(rule => rule.path).concat(ALWAYS_VISIBLE_PATHS)
  );
  const kept = (Array.isArray(manifest) ? manifest : []).filter(node => {
    if (!node?.path) return false;
    if (!gated.has(node.path)) return true;
    return ALWAYS_VISIBLE_PATHS.includes(node.path) || allowed.has(node.path);
  });
  return { manifest: kept, report };
}
export interface SubpageRule {
  path: string;
  code?: string;
  legacyPath?: string;
  name: string;
  strict?: boolean;
}
export const SUBPAGE_TABLE: SubpageRule[] = [
  {
    path: "/dispatch/index",
    legacyPath: "dispatch/index",
    name: "调度工作台",
    strict: true
  },
  {
    path: "/dispatch/events",
    legacyPath: "dispatch/events",
    name: "事件工作台",
    strict: true
  },
  {
    path: "/dispatch/work",
    legacyPath: "dispatch/work",
    name: "任务工作台",
    strict: true
  },
  {
    path: "/dispatch/repair-month-report",
    legacyPath: "dispatch/repair-month-report",
    name: "维修月报",
    strict: true
  },
  {
    path: "/dispatch/water-supply-month-report",
    legacyPath: "dispatch/water-supply-month-report",
    name: "供水月报",
    strict: true
  },
  {
    path: "/flow/design",
    legacyPath: "flow/design",
    name: "流程定义管理",
    strict: true
  },
  {
    path: "/flow/categories",
    legacyPath: "flow/categories",
    name: "流程分类",
    strict: true
  },
  {
    path: "/flow/instances",
    legacyPath: "flow/instances",
    name: "流程实例管理",
    strict: true
  },
  {
    path: "/flow/agents",
    legacyPath: "flow/agents",
    name: "流程代理",
    strict: true
  },
  {
    path: "/flow/tasks",
    legacyPath: "flow/tasks",
    name: "任务中心",
    strict: true
  },
  {
    path: "/flow/history",
    legacyPath: "bpm/processdef/processInstance/finishedInstance/index.jsp",
    name: "流程历史管理",
    strict: true
  },
  {
    path: "/routing/plan",
    legacyPath: "routing/go2RoutingPlan",
    name: "巡检计划",
    strict: true
  },
  {
    path: "/routing/approve",
    legacyPath: "routing/go2RoutingApprove",
    name: "计划审批",
    strict: true
  },
  {
    path: "/routing/task",
    legacyPath: "routing/go2RoutingTask",
    name: "任务管理",
    strict: true
  },
  {
    path: "/routing/monitor",
    legacyPath: "routing/go2RoutingMonitor",
    name: "巡检监控",
    strict: true
  },
  {
    path: "/routing/his-track",
    legacyPath: "routing/go2RoutingHisTrack",
    name: "历史巡检轨迹",
    strict: true
  },
  {
    path: "/routing/day-report",
    legacyPath: "routing/go2RoutingDayReport",
    name: "巡检日报",
    strict: true
  },
  {
    path: "/routing/month-report",
    legacyPath: "routing/go2RoutingMonthReport",
    name: "巡检月报",
    strict: true
  },
  {
    path: "/kpi/repair-timely",
    legacyPath: "kpi/go2RepairTimely",
    name: "抢修及时率",
    strict: true
  },
  {
    path: "/kpi/leak-deal-timely",
    legacyPath: "kpi/go2LeakDealTimely",
    name: "测漏工单及时率",
    strict: true
  },
  {
    path: "/kpi/valve-deal-timely",
    legacyPath: "kpi/go2ValveDealTimely",
    name: "处理工单及时率",
    strict: true
  },
  {
    path: "/kpi/routing-break-timely",
    legacyPath: "kpi/go2RoutingBreakDealTimely",
    name: "违章处理及时率",
    strict: true
  },
  {
    path: "/kpi/routing-task-finish",
    legacyPath: "kpi/go2RoutingTaskFinish",
    name: "任务完成率",
    strict: true
  },
  {
    path: "/kpi/dispatch-event-deal",
    legacyPath: "kpi/go2DispatchEventDeal",
    name: "事件处理效率",
    strict: true
  },
  {
    path: "/kpi/dispatch-charge-back",
    legacyPath: "kpi/go2DispatchChargeBack",
    name: "退单率",
    strict: true
  },
  {
    path: "/leak/plan",
    legacyPath: "leak/go2LeakPlan.mvc",
    name: "测漏计划",
    strict: true
  },
  {
    path: "/leak/approve",
    legacyPath: "leak/go2LeakApprove.mvc",
    name: "测漏审批",
    strict: true
  },
  {
    path: "/leak/task",
    legacyPath: "leak/go2LeakTask.mvc",
    name: "任务管理",
    strict: true
  },
  {
    path: "/leak/query",
    legacyPath: "leak/query.mvc",
    name: "测漏状态",
    strict: true
  },
  {
    path: "/leak/report",
    legacyPath: "leak/go2LeakReport.mvc",
    name: "报表统计",
    strict: true
  },
  {
    path: "/equip/plan",
    legacyPath: "equip/go2EquipPlan.mvc",
    name: "计划管理",
    strict: true
  },
  {
    path: "/equip/approve",
    legacyPath: "equip/go2EquipApprove.mvc",
    name: "计划审批",
    strict: true
  },
  {
    path: "/equip/task",
    legacyPath: "equip/go2EquipTask.mvc",
    name: "任务管理",
    strict: true
  },
  {
    path: "/equip/state",
    legacyPath: "equip/getEquipState.mvc",
    name: "设施维护状态",
    strict: true
  },
  {
    path: "/equip/report",
    legacyPath: "equip/go2EquipReport.mvc",
    name: "报表统计",
    strict: true
  },
  {
    path: "/system/dict",
    legacyPath: "system/dict",
    name: "数据字典",
    strict: true
  },
  {
    path: "/system/config",
    legacyPath: "system/config",
    name: "系统参数",
    strict: true
  },
  {
    path: "/system/alarm-setting",
    legacyPath: "alarmSetting/getAlarmList.mvc",
    name: "报警设置",
    strict: true
  },
  {
    path: "/system/people",
    legacyPath: "bpm/identity/user/list.jsp",
    name: "人员设置",
    strict: true
  },
  {
    path: "/system/department",
    legacyPath: "bpm/identity/dept/index.jsp",
    name: "部门设置",
    strict: true
  },
  {
    path: "/system/menu",
    legacyPath: "bpm/identity/menu/index.jsp",
    name: "菜单设置",
    strict: true
  },
  {
    path: "/system/group",
    legacyPath: "bpm/identity/group/privsgroup/list.jsp",
    name: "权限组管理",
    strict: true
  },
  {
    path: "/system/permission",
    legacyPath: "bpm/identity/privs/setprivs.jsp",
    name: "权限设置",
    strict: true
  },
  {
    path: "/system/role",
    legacyPath: "system/role",
    name: "角色名册",
    strict: true
  },
  {
    path: "/system/post",
    legacyPath: "system/post",
    name: "岗位维护",
    strict: true
  },
  {
    path: "/system/group-member",
    legacyPath: "system/group-member",
    name: "组成员",
    strict: true
  },
  {
    path: "/system/group-users",
    legacyPath: "system/group-users",
    name: "组用户列表",
    strict: true
  },
  {
    path: "/system/log",
    legacyPath: "system/log",
    name: "日志审计",
    strict: true
  },
  {
    path: "/system/online",
    legacyPath: "system/online",
    name: "在线用户",
    strict: true
  }
];
export interface SubpageAccessReport {
  matched: string[];
  missing: string[];
  hidden: string[];
}
function flattenAuthNodes(nodes: AuthMenuNode[]): AuthMenuNode[] {
  const out: AuthMenuNode[] = [];
  const walk = (list: AuthMenuNode[]) => {
    for (const node of Array.isArray(list) ? list : []) {
      if (!node || typeof node !== "object") continue;
      out.push(node);
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(nodes);
  return out;
}
function normalizeLegacyUrl(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\.(mvc|do)$/i, "")
    .toLowerCase();
}
export function filterManifestBySubpages(
  manifest: MenuNode[],
  tops: AuthMenuNode[]
): {
  manifest: MenuNode[];
  report: SubpageAccessReport;
} {
  const flat = flattenAuthNodes(Array.isArray(tops) ? tops : []);
  const report: SubpageAccessReport = { matched: [], missing: [], hidden: [] };
  const hiddenPaths = new Set<string>();
  const keptModules = new Set(
    (Array.isArray(manifest) ? manifest : []).map(node => node?.path)
  );
  for (const rule of SUBPAGE_TABLE) {
    const parent = `/${rule.path.split("/").filter(Boolean)[0] ?? ""}`;
    if (!keptModules.has(parent)) continue;
    const hit = flat.find(node => {
      if (rule.code) {
        return codeOf(node).toUpperCase() === rule.code.toUpperCase();
      }
      if (rule.legacyPath) {
        return (
          normalizeLegacyUrl(node?.url) === normalizeLegacyUrl(rule.legacyPath)
        );
      }
      return normalizeMenuName(nameOf(node)) === normalizeMenuName(rule.name);
    });
    if (!hit) {
      if (rule.strict) {
        report.hidden.push(rule.path);
        hiddenPaths.add(rule.path);
      } else {
        report.missing.push(rule.path);
      }
      continue;
    }
    report.matched.push(rule.path);
    if (hit.disabled === true) {
      report.hidden.push(rule.path);
      hiddenPaths.add(rule.path);
    }
  }
  if (!hiddenPaths.size) return { manifest, report };
  return {
    manifest: (Array.isArray(manifest) ? manifest : [])
      .map(node => {
        if (!node?.children?.length) return node;
        const children = node.children.filter(
          child => !hiddenPaths.has(child?.path ?? "")
        );
        if (children.length === node.children.length) return node;
        if (!children.length) return null;
        const next: MenuNode = { ...node, children };
        if (node.redirect && hiddenPaths.has(node.redirect)) {
          next.redirect = children[0].path;
        }
        return next;
      })
      .filter((node): node is MenuNode => Boolean(node)),
    report
  };
}
