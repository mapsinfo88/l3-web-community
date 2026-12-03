export interface MenuNode {
  path: string;
  name: string;
  component?: string;
  redirect?: string;
  meta: {
    title: string;
    icon?: string;
    rank?: number;
    showLink?: boolean;
    keepAlive?: boolean;
    cockpit?: boolean;
    code?: string;
    roles?: string[];
  };
  children?: MenuNode[];
}
export const menuManifest: MenuNode[] = [
  {
    path: "/portal",
    name: "Portal",
    component: "modules/portal/index.vue",
    meta: { title: "总览", icon: "ri/dashboard-3-line", rank: 1 }
  },
  {
    path: "/gis",
    name: "Gis",
    redirect: "/gis/index",
    meta: { title: "管网管理", icon: "ri/map-2-line", rank: 2 },
    children: [
      {
        path: "/gis/index",
        name: "GisIndex",
        component: "modules/gis/index.vue",
        meta: {
          title: "管网管理"
        }
      }
    ]
  },
  {
    path: "/monitor",
    name: "Monitor",
    redirect: "/monitor/index",
    meta: { title: "在线监测", icon: "ri/pulse-line", rank: 3 },
    children: [
      {
        path: "/monitor/index",
        name: "MonitorIndex",
        component: "modules/monitor/monIndex/index.vue",
        meta: {
          title: "在线监测",
          keepAlive: true,
          cockpit: true
        }
      },
      {
        path: "/monitor/water-cell/:code",
        name: "WaterCell",
        component: "modules/monitor/waterCell/index.vue",
        meta: { title: "水源井详情", showLink: false, cockpit: true }
      }
    ]
  },
  {
    path: "/dispatch",
    name: "Dispatch",
    redirect: "/dispatch/index",
    meta: { title: "调度管理", icon: "ri/radar-line", rank: 4 },
    children: [
      {
        path: "/dispatch/index",
        name: "DispatchIndex",
        component: "modules/dispatch/index.vue",
        meta: {
          title: "调度工作台",
          code: "DISPATCH.DASHBOARD"
        }
      },
      {
        path: "/dispatch/events",
        name: "DispatchEvents",
        component: "modules/dispatch/events/index.vue",
        meta: {
          title: "事件工作台",
          code: "DISPATCH.EVENTS"
        }
      },
      {
        path: "/dispatch/work",
        name: "DispatchWork",
        component: "modules/dispatch/work/index.vue",
        meta: {
          title: "任务工作台",
          code: "DISPATCH.WORK"
        }
      },
      {
        path: "/dispatch/repair-month-report",
        name: "DispatchRepairMonthReport",
        component: "modules/dispatch/report/repairMonthReport.vue",
        meta: {
          title: "维修月报",
          code: "DISPATCH.REPORT_REPAIR"
        }
      },
      {
        path: "/dispatch/water-supply-month-report",
        name: "DispatchWaterSupplyMonthReport",
        component: "modules/dispatch/report/waterSupplyMonthReport.vue",
        meta: {
          title: "供水月报",
          code: "DISPATCH.REPORT_WATERSUPPLY"
        }
      }
    ]
  },
  {
    path: "/routing",
    name: "Routing",
    redirect: "/routing/plan",
    meta: { title: "巡检管理", icon: "ri/route-line", rank: 5 },
    children: [
      {
        path: "/routing/plan",
        name: "RoutingPlan",
        component: "modules/routing/plan/index.vue",
        meta: { title: "巡检计划" }
      },
      {
        path: "/routing/approve",
        name: "RoutingApprove",
        component: "modules/routing/approve/index.vue",
        meta: { title: "巡检审批" }
      },
      {
        path: "/routing/task",
        name: "RoutingTask",
        component: "modules/routing/task/index.vue",
        meta: { title: "巡检任务" }
      },
      {
        path: "/routing/monitor",
        name: "RoutingMonitor",
        component: "modules/routing/monitor/index.vue",
        meta: { title: "巡检监控" }
      },
      {
        path: "/routing/his-track",
        name: "RoutingHisTrack",
        component: "modules/routing/track/index.vue",
        meta: { title: "历史轨迹" }
      },
      {
        path: "/routing/day-report",
        name: "RoutingDayReport",
        component: "modules/routing/report/dayReport.vue",
        meta: { title: "巡检日报" }
      },
      {
        path: "/routing/month-report",
        name: "RoutingMonthReport",
        component: "modules/routing/report/monthReport.vue",
        meta: { title: "巡检月报" }
      }
    ]
  },
  {
    path: "/leak",
    name: "Leak",
    redirect: "/leak/plan",
    meta: { title: "测漏管理", icon: "ri/search-eye-line", rank: 6 },
    children: [
      {
        path: "/leak/plan",
        name: "LeakPlan",
        component: "modules/leak/index.vue",
        meta: { title: "测漏计划" }
      },
      {
        path: "/leak/approve",
        name: "LeakApprove",
        component: "modules/leak/index.vue",
        meta: { title: "测漏审批" }
      },
      {
        path: "/leak/task",
        name: "LeakTask",
        component: "modules/leak/task/index.vue",
        meta: { title: "任务管理" }
      },
      {
        path: "/leak/query",
        name: "LeakQuery",
        component: "modules/flow/state/leakState.vue",
        meta: { title: "测漏状态" }
      },
      {
        path: "/leak/report",
        name: "LeakReport",
        component: "modules/report/leakReport.vue",
        meta: { title: "报表统计" }
      }
    ]
  },
  {
    path: "/equip",
    name: "Equip",
    redirect: "/equip/plan",
    meta: { title: "设施维护", icon: "ri/tools-line", rank: 7 },
    children: [
      {
        path: "/equip/plan",
        name: "EquipPlan",
        component: "modules/equip/plan/index.vue",
        meta: { title: "计划管理" }
      },
      {
        path: "/equip/approve",
        name: "EquipApprove",
        component: "modules/equip/approve/index.vue",
        meta: { title: "计划审批" }
      },
      {
        path: "/equip/task",
        name: "EquipTask",
        component: "modules/equip/task/index.vue",
        meta: { title: "任务管理" }
      },
      {
        path: "/equip/state",
        name: "EquipState",
        component: "modules/flow/state/equipState.vue",
        meta: { title: "设施维护状态" }
      },
      {
        path: "/equip/report",
        name: "EquipReport",
        component: "modules/report/equipReport.vue",
        meta: { title: "报表统计" }
      }
    ]
  },
  {
    path: "/kpi",
    name: "Kpi",
    redirect: "/kpi/repair-timely",
    meta: { title: "绩效分析", icon: "ri/bar-chart-2-line", rank: 8 },
    children: [
      {
        path: "/kpi/repair-timely",
        name: "KpiRepairTimely",
        component: "modules/kpi/index.vue",
        meta: { title: "抢修及时性" }
      },
      {
        path: "/kpi/leak-deal-timely",
        name: "KpiLeakDealTimely",
        component: "modules/kpi/index.vue",
        meta: { title: "漏损处理及时性" }
      },
      {
        path: "/kpi/valve-deal-timely",
        name: "KpiValveDealTimely",
        component: "modules/kpi/index.vue",
        meta: { title: "阀门处理及时性" }
      },
      {
        path: "/kpi/routing-break-timely",
        name: "KpiRoutingBreakTimely",
        component: "modules/kpi/index.vue",
        meta: {
          title: "巡检异常处理及时性"
        }
      },
      {
        path: "/kpi/routing-task-finish",
        name: "KpiRoutingTaskFinish",
        component: "modules/kpi/index.vue",
        meta: {
          title: "巡检任务完成率"
        }
      },
      {
        path: "/kpi/dispatch-event-deal",
        name: "KpiDispatchEventDeal",
        component: "modules/kpi/index.vue",
        meta: {
          title: "调度事件处理统计"
        }
      },
      {
        path: "/kpi/dispatch-charge-back",
        name: "KpiDispatchChargeBack",
        component: "modules/kpi/index.vue",
        meta: { title: "调度退单统计" }
      }
    ]
  },
  {
    path: "/flow",
    name: "Flow",
    redirect: "/flow/design",
    meta: { title: "流程管理", icon: "ri/flow-chart", rank: 11 },
    children: [
      {
        path: "/flow/design",
        name: "FlowDesign",
        component: "modules/flow/design/index.vue",
        meta: {
          title: "流程定义管理"
        }
      },
      {
        path: "/flow/categories",
        name: "FlowCategories",
        component: "modules/flow/categories/index.vue",
        meta: {
          title: "流程分类"
        }
      },
      {
        path: "/flow/instances",
        name: "FlowInstances",
        component: "modules/flow/design/instances.vue",
        meta: {
          title: "流程实例管理"
        }
      },
      {
        path: "/flow/history",
        name: "FlowHistory",
        component: "modules/flow/design/instances.vue",
        meta: {
          title: "流程历史管理"
        }
      },
      {
        path: "/flow/agents",
        name: "FlowAgents",
        component: "modules/flow/agents/index.vue",
        meta: {
          title: "流程代理"
        }
      },
      {
        path: "/flow/tasks",
        name: "FlowTasks",
        component: "modules/flow/tasks/index.vue",
        meta: {
          title: "任务中心"
        }
      }
    ]
  },
  {
    path: "/system-setting",
    name: "SystemSetting",
    redirect: "/system/dict",
    meta: { title: "系统设置", icon: "ri/equalizer-line", rank: 9 },
    children: [
      {
        path: "/system/dict",
        name: "SystemDict",
        component: "modules/system/dict/index.vue",
        meta: {
          title: "数据字典"
        }
      },
      {
        path: "/system/config",
        name: "SystemConfig",
        component: "modules/system/config/index.vue",
        meta: {
          title: "系统参数"
        }
      },
      {
        path: "/system/alarm-setting",
        name: "SystemAlarmSetting",
        component: "modules/system/alarmSetting/index.vue",
        meta: {
          title: "报警设置"
        }
      },
      {
        path: "/system/log",
        name: "SystemLog",
        component: "modules/system/log/index.vue",
        meta: {
          title: "日志审计"
        }
      },
      {
        path: "/system/online",
        name: "SystemOnline",
        component: "modules/system/online/index.vue",
        meta: {
          title: "在线用户"
        }
      }
    ]
  },
  {
    path: "/system",
    name: "System",
    redirect: "/system/department",
    meta: { title: "系统管理", icon: "ri/settings-3-line", rank: 10 },
    children: [
      {
        path: "/system/people",
        name: "SystemPeople",
        component: "modules/system/people/index.vue",
        meta: {
          title: "人员设置"
        }
      },
      {
        path: "/system/department",
        name: "SystemDepartment",
        component: "modules/system/department/index.vue",
        meta: {
          title: "部门设置"
        }
      },
      {
        path: "/system/menu",
        name: "SystemMenu",
        component: "modules/system/menu/index.vue",
        meta: {
          title: "菜单设置"
        }
      },
      {
        path: "/system/group",
        name: "SystemPrivsGroup",
        component: "modules/system/group/index.vue",
        meta: {
          title: "权限组管理"
        }
      },
      {
        path: "/system/permission",
        name: "SystemPermission",
        component: "modules/system/permission/index.vue",
        meta: {
          title: "权限设置"
        }
      },
      {
        path: "/system/role",
        name: "SystemRole",
        component: "modules/system/role/index.vue",
        meta: {
          title: "角色名册（只读）"
        }
      },
      {
        path: "/system/post",
        name: "SystemPost",
        component: "modules/system/post/index.vue",
        meta: {
          title: "岗位维护"
        }
      },
      {
        path: "/system/group-member",
        name: "SystemGroupMember",
        component: "modules/system/groupMember/index.vue",
        meta: {
          title: "组成员"
        }
      },
      {
        path: "/system/group-users",
        name: "SystemGroupUsers",
        component: "modules/system/groupUsers/index.vue",
        meta: {
          title: "组用户列表"
        }
      },
      {
        path: "/system/profile",
        name: "SystemProfile",
        component: "modules/system/profile/index.vue",
        meta: { title: "个人资料" }
      }
    ]
  }
];
export function getMenuManifest(): MenuNode[] {
  return structuredClone(menuManifest);
}
