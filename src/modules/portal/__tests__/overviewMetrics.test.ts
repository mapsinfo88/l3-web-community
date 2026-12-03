import { describe, expect, it } from "vitest";
import {
  freshnessNotes,
  groupEntries,
  moduleEntries,
  summarizeWells,
  type EntrySourceNode
} from "../overviewMetrics";
import { toWaterCellView } from "../../monitor/types";
const cell = (
  pumpRunning: boolean | null,
  faulty: boolean | null,
  collectedAt: number | null = 1700000000000,
  outInstantFlow: number | null = 12
) => ({ pumpRunning, faulty, collectedAt, outInstantFlow });
type RawCell = Parameters<typeof toWaterCellView>[0];
const raw = (value: Record<string, unknown>) => value as RawCell;
describe("summarizeWells：三色态势的分档", () => {
  it("运行 / 停机 / 故障各归各档", () => {
    const s = summarizeWells([
      cell(true, false),
      cell(true, false),
      cell(false, false),
      cell(true, true)
    ]);
    expect(s.total).toBe(4);
    expect(s.running).toBe(2);
    expect(s.stopped).toBe(1);
    expect(s.faulty).toBe(1);
    expect(s.statusUnknown).toBe(0);
  });
  it("故障优先于运行位：运行中的故障机不算正常", () => {
    const s = summarizeWells([cell(true, true)]);
    expect(s.running).toBe(0);
    expect(s.faulty).toBe(1);
    expect(s.postures.find(item => item.band === "normal")?.count).toBe(0);
  });
  it("状态位缺失是『不知道』，进关注档而不是停机档", () => {
    const s = summarizeWells([cell(null, null)]);
    expect(s.running).toBe(0);
    expect(s.stopped).toBe(0);
    expect(s.statusUnknown).toBe(1);
    const attention = s.postures.find(item => item.band === "attention");
    expect(attention?.count).toBe(1);
    expect(attention?.label).toContain("状态未知 1");
  });
  it("三档相加恒等于总数，占比之和是 100", () => {
    const s = summarizeWells([
      cell(true, false),
      cell(false, false),
      cell(null, null),
      cell(true, true),
      cell(false, true)
    ]);
    expect(s.postures.reduce((n, item) => n + item.count, 0)).toBe(s.total);
    expect(
      s.postures.reduce((n, item) => n + (item.ratio ?? 0), 0)
    ).toBeCloseTo(100, 6);
  });
  it("空列表：占比是 null 而不是 0%", () => {
    const s = summarizeWells([]);
    expect(s.total).toBe(0);
    expect(s.postures.every(item => item.ratio === null)).toBe(true);
  });
  it("采集时间与流量缺失按实测形态分开统计", () => {
    const s = summarizeWells([
      cell(true, false, null, null),
      cell(true, false, 1, null),
      cell(true, false, null, 5)
    ]);
    expect(s.noCollectedAt).toBe(2);
    expect(s.noInstantFlow).toBe(2);
  });
});
describe("toWaterCellView 归一化：三色数得出故障的前提", () => {
  it("1 / 0 / null / 键缺失 → true / false / null / null", () => {
    expect(toWaterCellView(raw({ failureStatus: 1 })).faulty).toBe(true);
    expect(toWaterCellView(raw({ failureStatus: 0 })).faulty).toBe(false);
    expect(toWaterCellView(raw({ failureStatus: true })).faulty).toBe(true);
    expect(toWaterCellView(raw({ failureStatus: null })).faulty).toBeNull();
    expect(toWaterCellView(raw({})).faulty).toBeNull();
  });
  it("运行位同理：非 0 即运行，缺失是 null", () => {
    expect(toWaterCellView(raw({ pumpRunStatus: 1 })).pumpRunning).toBe(true);
    expect(toWaterCellView(raw({ pumpRunStatus: 0 })).pumpRunning).toBe(false);
    expect(toWaterCellView(raw({})).pumpRunning).toBeNull();
  });
  it("valueDate 整列不存在 ⇒ 采集时间是 null，不是 0", () => {
    const view = toWaterCellView(raw({ code: "c211" }));
    expect(view.collectedAt).toBeNull();
    expect(view.collectedAtText).toBe("");
  });
  it("真库形态的一条故障井进三色就是故障档", () => {
    const cells = [
      toWaterCellView(raw({ pumpRunStatus: 1.0, failureStatus: 1.0 }))
    ];
    const s = summarizeWells(cells);
    expect(s.faulty).toBe(1);
    expect(s.running).toBe(0);
  });
});
describe("freshnessNotes：只在真缺的时候说话", () => {
  it("整列缺采集时间 + 整列缺流量 ⇒ 两条声明", () => {
    const notes = freshnessNotes(
      summarizeWells([cell(true, false, null, null)])
    );
    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain("没有采集时间戳");
    expect(notes[1]).toContain("瞬时流量整列无值");
  });
  it("部分缺失说清比例，不夸大成整列缺失", () => {
    const notes = freshnessNotes(
      summarizeWells([cell(true, false, null, 1), cell(true, false, 2, 1)])
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain("1/2");
  });
  it("数据齐全时一条都不冒出来", () => {
    expect(freshnessNotes(summarizeWells([cell(true, false)]))).toEqual([]);
  });
  it("空列表不编造『全部缺失』", () => {
    expect(freshnessNotes(summarizeWells([]))).toEqual([]);
  });
});
const menu: EntrySourceNode[] = [
  {
    path: "/portal",
    component: "modules/portal/index.vue",
    meta: { title: "总览" }
  },
  {
    path: "/gis",
    redirect: "/gis/index",
    meta: { title: "管网管理" },
    children: [
      {
        path: "/gis/index",
        component: "modules/gis/index.vue",
        meta: { title: "管网管理" }
      },
      {
        path: "/gis/secret",
        component: "modules/gis/detail.vue",
        meta: { title: "下钻页", showLink: false }
      }
    ]
  },
  { path: "/monitor", redirect: "/monitor/index", children: [] },
  { path: "/kpi/x", component: "modules/kpi/index.vue", meta: { title: "KPI" } }
];
describe("moduleEntries / groupEntries：入口清单", () => {
  it("目录、下钻页、跳转壳都不算入口", () => {
    expect(moduleEntries(menu).map(item => item.path)).toEqual([
      "/gis/index",
      "/kpi/x"
    ]);
  });
  it("总览自己不出现在入口里", () => {
    expect(moduleEntries(menu).some(item => item.path === "/portal")).toBe(
      false
    );
    expect(
      moduleEntries(menu, "/kpi/x").some(item => item.path === "/kpi/x")
    ).toBe(false);
  });
  it("分组标签取顶层模块名", () => {
    expect(groupEntries(moduleEntries(menu))).toEqual([
      {
        group: "管网管理",
        items: [
          {
            path: "/gis/index",
            title: "管网管理",
            group: "管网管理",
            icon: undefined
          }
        ]
      },
      {
        group: "KPI",
        items: [{ path: "/kpi/x", title: "KPI", group: "KPI", icon: undefined }]
      }
    ]);
  });
  it("缺 meta 的脏节点跳过或退化成路径，不抛异常", () => {
    const dirty = [
      { path: "" },
      {},
      { path: "/a", component: "views/a.vue" }
    ] as EntrySourceNode[];
    expect(moduleEntries(dirty)).toEqual([
      { path: "/a", title: "/a", group: "/a", icon: undefined }
    ]);
  });
  it("空清单返回空数组（入口区块自己走空态）", () => {
    expect(moduleEntries([])).toEqual([]);
    expect(groupEntries([])).toEqual([]);
  });
});
