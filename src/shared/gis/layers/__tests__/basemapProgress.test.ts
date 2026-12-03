import { describe, expect, it } from "vitest";
import {
  activeBar,
  basemapNoteText,
  beginDownload,
  emptyProgress,
  groupText,
  markRendered,
  megabytes,
  progressFromManifest,
  ratioOf,
  settleLayer
} from "../basemapProgress";
import type { BasemapManifest } from "../basemapTypes";
const entry = (
  id: string,
  group: "L1" | "L2",
  bytesRaw: number
): BasemapManifest["layers"][number] => ({
  id,
  label: id,
  group,
  file: `${id}.json`,
  defaultOn: group === "L1",
  minzoom: 0,
  bbox: [116.1, 39.9, 116.2, 39.95],
  geometryTypes: ["LineString"],
  features: 10,
  bytesRaw
});
const MANIFEST: BasemapManifest = {
  kind: "l3-basemap-snapshot",
  snapshotAt: "2026-11-04T06:00:00.000Z",
  source: "sde",
  projection: "EPSG:4326",
  layers: [
    entry("road", "L1", 2048 * 1024),
    entry("railway", "L1", 1024 * 1024),
    entry("green", "L1", 1024 * 1024),
    entry("water", "L1", 1024 * 1024),
    entry("pilot-resl", "L2", 4 * 1024 * 1024),
    entry("pilot-resr", "L2", 4 * 1024 * 1024)
  ],
  notExported: [],
  empty: []
};
describe("清单到进度记账", () => {
  it("层数与体积来自清单：L2 两组四层合计 8 MB", () => {
    const progress = progressFromManifest(MANIFEST);
    expect(progress.L1.total).toBe(4);
    expect(progress.L2.total).toBe(2);
    expect(megabytes(progress.L2.bytes)).toBe("8.0 MB");
    expect(progress.L1.phase).toBe("idle");
  });
  it("没有清单时是空进度，不是拿 0/0 去显示", () => {
    expect(progressFromManifest(null)).toEqual(emptyProgress());
    expect(ratioOf(emptyProgress().L1)).toBe(0);
  });
});
describe("下载 → 渲染 → 已装", () => {
  const start = () => {
    let progress = progressFromManifest(MANIFEST);
    progress = beginDownload(progress, "L1", 4, 0);
    return progress;
  };
  it("开始下载就进入下载态，文案带体积（未压缩）", () => {
    const progress = start();
    expect(progress.L1.phase).toBe("downloading");
    expect(groupText("L1", progress.L1, true)).toBe("下载中 0/4（约 5.0 MB）");
  });
  it("每落定一层进度前进；全部落定后转渲染态，不是直接已装", () => {
    let progress = start();
    progress = settleLayer(progress, "L1", true);
    expect(groupText("L1", progress.L1, true)).toBe("下载中 1/4（约 5.0 MB）");
    progress = settleLayer(progress, "L1", true);
    progress = settleLayer(progress, "L1", true);
    progress = settleLayer(progress, "L1", true);
    expect(progress.L1.phase).toBe("rendering");
    expect(groupText("L1", progress.L1, true)).toBe("渲染中 4/4");
    expect(ratioOf(progress.L1)).toBe(1);
  });
  it("地图 idle 之后才是已装", () => {
    let progress = start();
    for (let i = 0; i < 4; i++) progress = settleLayer(progress, "L1", true);
    progress = markRendered(progress, "L1");
    expect(groupText("L1", progress.L1, true)).toBe("已装 4/4");
  });
  it("渲染态不会被重复触发的 sync 打回下载/已装", () => {
    let progress = start();
    for (let i = 0; i < 4; i++) progress = settleLayer(progress, "L1", true);
    progress = beginDownload(progress, "L1", 0, 4);
    expect(progress.L1.phase).toBe("rendering");
  });
});
describe("失败与门槛", () => {
  it("失败要报出来，且允许下次重试（不进已装）", () => {
    let progress = progressFromManifest(MANIFEST);
    progress = beginDownload(progress, "L1", 4, 0);
    progress = settleLayer(progress, "L1", true);
    progress = settleLayer(progress, "L1", true);
    progress = settleLayer(progress, "L1", false);
    progress = settleLayer(progress, "L1", false);
    expect(progress.L1.phase).toBe("rendering");
    progress = markRendered(progress, "L1");
    expect(groupText("L1", progress.L1, true)).toBe(
      "已装 2/4，失败 2 层（下次进入自动重试）"
    );
  });
  it("全失败时直说装载失败，不假装渲染中", () => {
    let progress = progressFromManifest(MANIFEST);
    progress = beginDownload(progress, "L2", 2, 0);
    progress = settleLayer(progress, "L2", false);
    progress = settleLayer(progress, "L2", false);
    expect(progress.L2.phase).toBe("done");
    expect(groupText("L2", progress.L2, true)).toBe(
      "装载失败 2 层（下次进入自动重试）"
    );
  });
  it("试点片只装门槛内的少数层：本轮落定就收敛，不卡在下载中", () => {
    let progress = progressFromManifest(MANIFEST);
    progress = beginDownload(progress, "L2", 1, 0);
    progress = settleLayer(progress, "L2", true);
    expect(progress.L2.phase).toBe("rendering");
    expect(ratioOf(progress.L2)).toBe(1);
  });
  it("试点片没勾与勾了没到门槛是两种话", () => {
    const progress = progressFromManifest(MANIFEST);
    expect(groupText("L2", progress.L2, false)).toBe("未勾选");
    expect(groupText("L2", progress.L2, true)).toBe("未到门槛");
  });
});
describe("整行说明与进度条", () => {
  it("说明里同时有快照日期、两组状态与门槛解释", () => {
    const progress = progressFromManifest(MANIFEST);
    const text = basemapNoteText({
      snapshotAt: "2026-11-04T06:00:00.000Z",
      minZoom: 16,
      progress,
      pilotChecked: false
    });
    expect(text).toContain("底图快照 2026-11-04");
    expect(text).toContain("L1 未装载");
    expect(text).toContain("L2 试点片未勾选");
    expect(text).toContain("缩放 ≥16");
  });
  it("两组同时在途时报体积大的那组；都装完就没有进度条", () => {
    let progress = progressFromManifest(MANIFEST);
    progress = beginDownload(progress, "L1", 4, 0);
    progress = beginDownload(progress, "L2", 2, 0);
    const bar = activeBar(progress);
    expect(bar?.group).toBe("L2");
    expect(bar?.ratio).toBe(0);
    expect(bar?.text).toContain("L2 试点片 下载中 0/2");
    progress = progressFromManifest(MANIFEST);
    progress = beginDownload(progress, "L1", 4, 0);
    for (let i = 0; i < 4; i++) progress = settleLayer(progress, "L1", true);
    progress = markRendered(progress, "L1");
    expect(activeBar(progress)).toBeNull();
  });
});
