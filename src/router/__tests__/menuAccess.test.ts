import { describe, expect, it } from "vitest";
import {
  ALWAYS_VISIBLE_PATHS,
  MODULE_TABLE,
  filterManifestBySubpages,
  filterManifestByTops,
  matchTopModules,
  normalizeMenuName
} from "@/router/menu/access";
import { getMenuManifest } from "@/router/menu/manifest";
import type { AuthMenuNode } from "@/api/portal";
const FULL_TOPS: AuthMenuNode[] = [
  {
    code: "GIS",
    name: "GIS分析",
    menuId: "m-gis",
    parentId: "0",
    children: []
  },
  { code: "DISPATCH", name: "调度管理", menuId: "m-dis", parentId: "0" },
  { code: "MONITOR", name: "在线监测", menuId: "m-mon", parentId: "0" },
  { code: "LEAK", name: "测漏管理", menuId: "m-leak", parentId: "0" },
  { code: "EQUIP", name: "设施维护管理", menuId: "m-equip", parentId: "0" },
  { code: "KPI", name: "绩效分析", menuId: "m-kpi", parentId: "0" },
  { code: "SYSTEM", name: "系统设置", menuId: "m-sys1", parentId: "0" },
  { code: "SYSTEM", name: "系统管理", menuId: "m-sys2", parentId: "0" },
  { code: "m-alarm", name: "报警", menuId: "m-alarm", parentId: "0" },
  { code: "m-routing", name: "巡检管理", menuId: "m-routing", parentId: "0" },
  { code: "m-work", name: "业务办理", menuId: "m-work", parentId: "0" },
  { code: "m-flow", name: "流程管理", menuId: "m-flow", parentId: "0" },
  { code: "m-org", name: "组织管理", menuId: "m-org", parentId: "0" }
];
const manifest = getMenuManifest();
const gatedPaths = MODULE_TABLE.map(rule => rule.path);
const ungatedPaths = manifest
  .map(node => node.path)
  .filter(
    path => !gatedPaths.includes(path) && !ALWAYS_VISIBLE_PATHS.includes(path)
  );
describe("顶层模块级菜单门禁", () => {
  it("管理员全量授权：9 个模块放行，只有报警/业务办理对不上表", () => {
    const report = matchTopModules(FULL_TOPS, manifest);
    expect(report.matched.map(item => item.path).sort()).toEqual(
      [...gatedPaths].sort()
    );
    expect(report.hidden).toEqual([]);
    expect(report.unmatched.map(item => item.name).sort()).toEqual([
      "业务办理",
      "报警"
    ]);
    expect(report.unmatched.map(item => item.menuId)).not.toContain("m-sys1");
  });
  it("规范码优先于名称：GIS/MONITOR 走 code，巡检与流程只能走名称", () => {
    const report = matchTopModules(FULL_TOPS, manifest);
    const via = new Map(report.matched.map(item => [item.path, item.via]));
    expect(via.get("/gis")).toBe("code");
    expect(via.get("/monitor")).toBe("code");
    expect(via.get("/system")).toBe("code");
    expect(via.get("/routing")).toBe("name");
    expect(via.get("/flow")).toBe("name");
  });
  it("名称写法差异不阻断对表：空格、「管理」后缀都归一", () => {
    expect(normalizeMenuName("GIS 分析")).toBe(normalizeMenuName("GIS分析"));
    expect(normalizeMenuName(" 在线监测 ")).toBe("在线监测");
    expect(normalizeMenuName("绩效分析（月度）")).toBe("绩效分析");
    const report = matchTopModules(
      [
        { code: "GIS", name: "GIS 分析", menuId: "g" },
        { code: "KPIx", name: "绩效分析（月度）", menuId: "k" }
      ],
      manifest
    );
    expect(report.matched.find(item => item.path === "/kpi")?.via).toBe("name");
  });
  it("2026-11-21 改名：库行叫「管网管理」仍能对上 /gis（名称别名 + 规范码双路）", () => {
    const byName = matchTopModules(
      [{ code: "", name: "管网管理", menuId: "g1" }],
      manifest
    );
    expect(byName.matched.find(item => item.path === "/gis")?.via).toBe("name");
    const byCode = matchTopModules(
      [{ code: "GIS", name: "管网管理", menuId: "g2" }],
      manifest
    );
    expect(byCode.matched.find(item => item.path === "/gis")?.via).toBe("code");
  });
  it("只给两个域时其余顶层隐藏，但总览永远保留", () => {
    const { manifest: kept, report } = filterManifestByTops(
      manifest,
      FULL_TOPS.filter(
        node => node.name === "在线监测" || node.name === "绩效分析"
      )
    );
    expect(kept.map(node => node.path).sort()).toEqual(
      ["/portal", "/monitor", "/kpi", ...ungatedPaths].sort()
    );
    expect(report.hidden.map(item => item.path)).toEqual([
      "/gis",
      "/dispatch",
      "/routing",
      "/leak",
      "/equip",
      "/flow",
      "/system-setting",
      "/system"
    ]);
    expect(kept.map(node => node.path)).toContain(ALWAYS_VISIBLE_PATHS[0]);
  });
  it("2026-11-23 拆分：只勾「系统设置」的管理员，两顶级都出现（新顶级走名称、/system 走 SYSTEM 码）", () => {
    const { manifest: kept, report } = filterManifestByTops(manifest, [
      { code: "SYSTEM", name: "系统设置", menuId: "m-sys1" }
    ]);
    const via = new Map(report.matched.map(item => [item.path, item.via]));
    expect(via.get("/system-setting")).toBe("name");
    expect(via.get("/system")).toBe("code");
    expect(kept.map(node => node.path)).toContain("/system-setting");
    expect(kept.map(node => node.path)).toContain("/system");
  });
  it("2026-11-23 拆分：正式用户只勾系统管理/组织管理，「系统设置」顶级不出现", () => {
    const { manifest: kept, report } = filterManifestByTops(manifest, [
      { code: "SYSTEM", name: "系统管理", menuId: "m-sys2" },
      { code: "m-org", name: "组织管理", menuId: "m-org" }
    ]);
    expect(kept.map(node => node.path)).not.toContain("/system-setting");
    expect(report.hidden.map(item => item.path)).toContain("/system-setting");
    expect(kept.map(node => node.path)).toContain("/system");
    expect(report.unmatched.map(item => item.menuId)).toEqual([]);
  });
  it("停用的顶层按未授权处理（disabled 不是 name 差异）", () => {
    const report = matchTopModules(
      [{ code: "MONITOR", name: "在线监测", menuId: "m1", disabled: true }],
      manifest
    );
    expect(report.matched).toEqual([]);
    expect(report.hidden.map(item => item.path)).toContain("/monitor");
  });
  it("空数组是「没分到菜单」而不是故障：全部表内顶层落 hidden，由调用方决定回落", () => {
    expect(matchTopModules([], manifest).matched).toEqual([]);
    expect(
      matchTopModules([], manifest)
        .hidden.map(item => item.path)
        .sort()
    ).toEqual([...gatedPaths].sort());
    expect(matchTopModules(undefined as any, manifest).matched).toEqual([]);
  });
  it("children 一概不看：子节点带规范码不影响门禁，也不会被当成顶层", () => {
    const report = matchTopModules(
      [
        {
          code: "m-x",
          name: "某个业务域",
          menuId: "x",
          children: [{ code: "GIS", name: "GIS分析", menuId: "x-child" }]
        }
      ],
      manifest
    );
    expect(report.matched).toEqual([]);
    expect(report.unmatched.map(item => item.menuId)).toEqual(["x"]);
  });
  it("不在对表里的 manifest 顶层一律保留（宁可多显示，不可静默丢页）", () => {
    const custom = [
      { path: "/portal", name: "Portal", meta: { title: "总览" } },
      { path: "/future", name: "Future", meta: { title: "新模块" } }
    ] as any;
    const { manifest: kept } = filterManifestByTops(custom, FULL_TOPS);
    expect(kept.map(node => node.path)).toEqual(["/portal", "/future"]);
  });
  it("门禁只裁顶层，子页原样留着（sys_menu 没有新建页的行）", () => {
    const { manifest: kept } = filterManifestByTops(manifest, [
      { code: "SYSTEM", name: "系统管理", menuId: "m-sys" }
    ]);
    const system = kept.find(node => node.path === "/system");
    expect(kept.map(node => node.path).sort()).toEqual(
      ["/portal", "/system", ...ungatedPaths].sort()
    );
    expect((system?.children ?? []).map(child => child.path)).toEqual(
      (manifest.find(node => node.path === "/system")?.children ?? []).map(
        child => child.path
      )
    );
  });
});
describe("子页二级门禁（按菜单授权）", () => {
  const lvningTops: AuthMenuNode[] = [
    {
      code: "m-routing",
      name: "巡检管理",
      menuId: "m-routing",
      children: [
        { name: "巡检计划", url: "routing/go2RoutingPlan.mvc", menuId: "r1" },
        { name: "任务管理", url: "routing/go2RoutingTask.mvc", menuId: "r2" },
        {
          name: "巡检监控",
          url: "routing/go2RoutingMonitor.mvc",
          menuId: "r3"
        },
        {
          name: "历史巡检轨迹",
          url: "routing/go2RoutingHisTrack.mvc",
          menuId: "r4"
        },
        {
          name: "巡检日报",
          url: "routing/go2RoutingDayReport.mvc",
          menuId: "r5"
        },
        {
          name: "巡检月报",
          url: "routing/go2RoutingMonthReport.mvc",
          menuId: "r6"
        }
      ]
    },
    {
      code: "KPI",
      name: "绩效分析",
      menuId: "m-kpi",
      children: [
        {
          name: "任务完成率",
          url: "kpi/go2RoutingTaskFinish.mvc",
          menuId: "k1"
        },
        {
          name: "违章处理及时率",
          url: "kpi/go2RoutingBreakDealTimely.mvc",
          menuId: "k2"
        }
      ]
    }
  ];
  const wangcaiTops: AuthMenuNode[] = [
    {
      code: "m-routing",
      name: "巡检管理",
      menuId: "m-routing",
      children: [
        {
          name: "计划审批",
          url: "routing/go2RoutingApprove.mvc",
          menuId: "r7"
        },
        {
          name: "巡检监控",
          url: "routing/go2RoutingMonitor.mvc",
          menuId: "r3"
        },
        {
          name: "历史巡检轨迹",
          url: "routing/go2RoutingHisTrack.mvc",
          menuId: "r4"
        },
        {
          name: "巡检日报",
          url: "routing/go2RoutingDayReport.mvc",
          menuId: "r5"
        },
        {
          name: "巡检月报",
          url: "routing/go2RoutingMonthReport.mvc",
          menuId: "r6"
        }
      ]
    }
  ];
  it("主任助理 lvning：有巡检计划/任务管理，没有计划审批", () => {
    const { manifest: topsKept } = filterManifestByTops(manifest, lvningTops);
    const { manifest: kept, report } = filterManifestBySubpages(
      topsKept,
      lvningTops
    );
    const routing = kept.find(node => node.path === "/routing");
    expect((routing?.children ?? []).map(child => child.path)).toEqual([
      "/routing/plan",
      "/routing/task",
      "/routing/monitor",
      "/routing/his-track",
      "/routing/day-report",
      "/routing/month-report"
    ]);
    expect(routing?.redirect).toBe("/routing/plan");
    expect(report.hidden).toContain("/routing/approve");
  });
  it("主任 wangcai：只看到计划审批与监控/轨迹/报表，看不到巡检计划/任务管理", () => {
    const { manifest: topsKept } = filterManifestByTops(manifest, wangcaiTops);
    const { manifest: kept } = filterManifestBySubpages(topsKept, wangcaiTops);
    const routing = kept.find(node => node.path === "/routing");
    expect((routing?.children ?? []).map(child => child.path)).toEqual([
      "/routing/approve",
      "/routing/monitor",
      "/routing/his-track",
      "/routing/day-report",
      "/routing/month-report"
    ]);
    expect(routing?.redirect).toBe("/routing/approve");
  });
  it("绩效分析：只保留授权的 2 张巡检考核页，默认跳转同步修正", () => {
    const { manifest: topsKept } = filterManifestByTops(manifest, lvningTops);
    const { manifest: kept, report } = filterManifestBySubpages(
      topsKept,
      lvningTops
    );
    const kpi = kept.find(node => node.path === "/kpi");
    expect((kpi?.children ?? []).map(child => child.path)).toEqual([
      "/kpi/routing-break-timely",
      "/kpi/routing-task-finish"
    ]);
    expect(kpi?.redirect).toBe("/kpi/routing-break-timely");
    expect(report.hidden).toEqual(
      expect.arrayContaining([
        "/kpi/repair-timely",
        "/kpi/leak-deal-timely",
        "/kpi/valve-deal-timely",
        "/kpi/dispatch-event-deal",
        "/kpi/dispatch-charge-back"
      ])
    );
  });
  it("dispatch 子页按对齐 seed 行严格裁剪：只授权部分时其余隐藏，redirect 修正", () => {
    const tops: AuthMenuNode[] = [
      {
        name: "调度管理",
        menuId: "m-dis",
        children: [
          { name: "调度工作台", url: "dispatch/index", menuId: "d1" },
          {
            name: "维修月报",
            url: "dispatch/repair-month-report",
            menuId: "d2"
          }
        ]
      }
    ];
    const { manifest: kept, report } = filterManifestBySubpages(manifest, tops);
    const dispatch = kept.find(node => node.path === "/dispatch");
    expect((dispatch?.children ?? []).map(child => child.path)).toEqual([
      "/dispatch/index",
      "/dispatch/repair-month-report"
    ]);
    expect(dispatch?.redirect).toBe("/dispatch/index");
    expect(report.hidden).toEqual(
      expect.arrayContaining([
        "/dispatch/events",
        "/dispatch/work",
        "/dispatch/water-supply-month-report"
      ])
    );
    expect(report.missing).not.toContain("/dispatch/index");
  });
  it("dispatch 子页全未授权时父模块一并隐藏（授权暂空的组不留空壳）", () => {
    const tops: AuthMenuNode[] = [
      { name: "调度管理", menuId: "m-dis", children: [] }
    ];
    const { manifest: kept } = filterManifestBySubpages(manifest, tops);
    expect(kept.find(node => node.path === "/dispatch")).toBeUndefined();
  });
  it("流程子页按 seed 行 flow/* 严格裁剪：只授权两页时其余隐藏，redirect 修正", () => {
    const tops: AuthMenuNode[] = [
      {
        name: "流程管理",
        menuId: "m-flow",
        children: [
          { name: "流程定义管理", url: "flow/design", menuId: "f1" },
          { name: "流程实例管理", url: "flow/instances", menuId: "f2" }
        ]
      }
    ];
    const { manifest: kept, report } = filterManifestBySubpages(manifest, tops);
    const flow = kept.find(node => node.path === "/flow");
    expect((flow?.children ?? []).map(child => child.path)).toEqual([
      "/flow/design",
      "/flow/instances"
    ]);
    expect(flow?.redirect).toBe("/flow/design");
    expect(report.hidden).toEqual(
      expect.arrayContaining([
        "/flow/categories",
        "/flow/agents",
        "/flow/tasks",
        "/flow/history"
      ])
    );
  });
  it("流程子页 seed 行齐全时六页全保留（含复用实例页的 /flow/history）", () => {
    const tops: AuthMenuNode[] = [
      {
        name: "流程管理",
        menuId: "m-flow",
        children: [
          { name: "流程定义管理", url: "flow/design", menuId: "f1" },
          { name: "流程分类", url: "flow/categories", menuId: "f2" },
          { name: "流程实例管理", url: "flow/instances", menuId: "f3" },
          { name: "流程代理管理", url: "flow/agents", menuId: "f4" },
          { name: "任务中心", url: "flow/tasks", menuId: "f5" },
          {
            name: "流程历史管理",
            url: "bpm/processdef/processInstance/finishedInstance/index.jsp",
            menuId: "f6"
          }
        ]
      }
    ];
    const { manifest: kept, report } = filterManifestBySubpages(manifest, tops);
    const flow = kept.find(node => node.path === "/flow");
    expect((flow?.children ?? []).map(child => child.path)).toEqual(
      (manifest.find(node => node.path === "/flow")?.children ?? []).map(
        child => child.path
      )
    );
    expect(report.hidden).not.toContain("/flow/design");
  });
  it("停用的子菜单按未授权处理（disabled=true 隐藏）", () => {
    const tops: AuthMenuNode[] = [
      {
        name: "巡检管理",
        menuId: "m-routing",
        children: [
          {
            name: "巡检计划",
            url: "routing/go2RoutingPlan.mvc",
            menuId: "r1",
            disabled: true
          },
          { name: "任务管理", url: "routing/go2RoutingTask.mvc", menuId: "r2" },
          {
            name: "巡检监控",
            url: "routing/go2RoutingMonitor.mvc",
            menuId: "r3"
          },
          {
            name: "历史巡检轨迹",
            url: "routing/go2RoutingHisTrack.mvc",
            menuId: "r4"
          },
          {
            name: "巡检日报",
            url: "routing/go2RoutingDayReport.mvc",
            menuId: "r5"
          },
          {
            name: "巡检月报",
            url: "routing/go2RoutingMonthReport.mvc",
            menuId: "r6"
          }
        ]
      }
    ];
    const { manifest: kept } = filterManifestBySubpages(manifest, tops);
    const routing = kept.find(node => node.path === "/routing");
    expect((routing?.children ?? []).map(child => child.path)).not.toContain(
      "/routing/plan"
    );
    expect(routing?.redirect).toBe("/routing/task");
  });
  it("URL 归一：前导斜杠与大写后缀也能命中", () => {
    const tops: AuthMenuNode[] = [
      {
        name: "巡检管理",
        menuId: "m-routing",
        children: [
          {
            name: "巡检计划",
            url: "/Routing/Go2RoutingPlan.MVC",
            menuId: "r1"
          }
        ]
      }
    ];
    const { report } = filterManifestBySubpages(manifest, tops);
    expect(report.matched).toContain("/routing/plan");
  });
});
describe("测漏·设施·系统管理的页级授权", () => {
  const leakEquipTops: AuthMenuNode[] = [
    {
      code: "LEAK",
      name: "测漏管理",
      menuId: "m-leak",
      children: [
        { name: "任务管理", url: "leak/go2LeakTask.mvc", menuId: "l3" },
        { name: "报表统计", url: "leak/go2LeakReport.mvc", menuId: "l5" }
      ]
    },
    {
      code: "EQUIP",
      name: "设施维护管理",
      menuId: "m-equip",
      children: [
        { name: "计划管理", url: "equip/go2EquipPlan.mvc", menuId: "e1" },
        { name: "计划审批", url: "equip/go2EquipApprove.mvc", menuId: "e2" },
        { name: "任务管理", url: "equip/go2EquipTask.mvc", menuId: "e3" },
        {
          name: "设施维护状态",
          url: "equip/getEquipState.mvc",
          menuId: "e4"
        },
        { name: "报表统计", url: "equip/go2EquipReport.mvc", menuId: "e5" }
      ]
    }
  ];
  it("测漏只给任务管理+报表统计：其余三页隐藏", () => {
    const { manifest: kept, report } = filterManifestBySubpages(
      manifest,
      leakEquipTops
    );
    const leak = kept.find(node => node.path === "/leak");
    expect((leak?.children ?? []).map(child => child.path)).toEqual([
      "/leak/task",
      "/leak/report"
    ]);
    expect(report.hidden).toEqual(
      expect.arrayContaining(["/leak/plan", "/leak/approve", "/leak/query"])
    );
  });
  it("设施全五页授权：一页不少，顺序不变", () => {
    const { manifest: kept } = filterManifestBySubpages(
      manifest,
      leakEquipTops
    );
    const equip = kept.find(node => node.path === "/equip");
    expect((equip?.children ?? []).map(child => child.path)).toEqual(
      (manifest.find(node => node.path === "/equip")?.children ?? []).map(
        child => child.path
      )
    );
  });
  it("跨域同名不串门：只给巡检的任务管理，测漏/设施的任务管理仍隐藏", () => {
    const tops: AuthMenuNode[] = [
      {
        code: "LEAK",
        name: "测漏管理",
        menuId: "m-leak",
        children: [
          { name: "测漏计划", url: "leak/go2LeakPlan.mvc", menuId: "l1" }
        ]
      },
      {
        code: "EQUIP",
        name: "设施维护管理",
        menuId: "m-equip",
        children: []
      },
      {
        name: "巡检管理",
        menuId: "m-routing",
        children: [
          { name: "任务管理", url: "routing/go2RoutingTask.mvc", menuId: "r3" }
        ]
      }
    ];
    const { manifest: kept, report } = filterManifestBySubpages(manifest, tops);
    expect(report.hidden).toEqual(
      expect.arrayContaining(["/leak/task", "/equip/task"])
    );
    const routing = kept.find(node => node.path === "/routing");
    expect((routing?.children ?? []).map(child => child.path)).toEqual([
      "/routing/task"
    ]);
  });
  it("系统管理拆分：勾系统设置树三行时，dict 落 /system-setting、人/部门落 /system，个人资料不受限", () => {
    const tops: AuthMenuNode[] = [
      {
        code: "SYSTEM",
        name: "系统设置",
        menuId: "m-sys1",
        children: [
          {
            name: "人员设置",
            url: "/bpm/identity/user/list.jsp",
            menuId: "s2"
          },
          {
            name: "部门设置",
            url: "/bpm/identity/dept/index.jsp",
            menuId: "s3"
          },
          { name: "数据字典", url: "system/dict", menuId: "s7" }
        ]
      }
    ];
    const { manifest: kept, report } = filterManifestBySubpages(manifest, tops);
    const setting = kept.find(node => node.path === "/system-setting");
    const system = kept.find(node => node.path === "/system");
    expect((setting?.children ?? []).map(child => child.path)).toEqual([
      "/system/dict"
    ]);
    expect((system?.children ?? []).map(child => child.path)).toEqual([
      "/system/people",
      "/system/department",
      "/system/profile"
    ]);
    expect(report.hidden).toEqual(
      expect.arrayContaining([
        "/system/config",
        "/system/alarm-setting",
        "/system/log",
        "/system/online",
        "/system/menu",
        "/system/role",
        "/system/post",
        "/system/group-member",
        "/system/permission"
      ])
    );
    expect(system?.redirect).toBe("/system/department");
  });
  it("系统管理拆分：默认跳转落在被隐藏页时改到剩余第一页（两顶级各自修正）", () => {
    const tops: AuthMenuNode[] = [
      {
        code: "SYSTEM",
        name: "系统设置",
        menuId: "m-sys1",
        children: [{ name: "系统参数", url: "system/config", menuId: "s8" }]
      }
    ];
    const { manifest: kept } = filterManifestBySubpages(manifest, tops);
    const setting = kept.find(node => node.path === "/system-setting");
    const system = kept.find(node => node.path === "/system");
    expect(setting?.redirect).toBe("/system/config");
    expect(system?.redirect).toBe("/system/profile");
  });
});
