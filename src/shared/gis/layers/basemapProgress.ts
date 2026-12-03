import type { BasemapGroup, BasemapManifest } from "./basemapTypes";
export type { BasemapGroup };
export type BasemapPhase = "idle" | "downloading" | "rendering" | "done";
export interface GroupProgress {
  total: number;
  loaded: number;
  failed: number;
  bytes: number;
  target: number;
  phase: BasemapPhase;
}
export type BasemapProgress = Record<BasemapGroup, GroupProgress>;
export const idleGroup = (): GroupProgress => ({
  total: 0,
  loaded: 0,
  failed: 0,
  bytes: 0,
  target: 0,
  phase: "idle"
});
export const emptyProgress = (): BasemapProgress => ({
  L1: idleGroup(),
  L2: idleGroup()
});
export function progressFromManifest(
  manifest: BasemapManifest | null
): BasemapProgress {
  if (!manifest) return emptyProgress();
  const build = (group: BasemapGroup): GroupProgress => {
    const entries = manifest.layers.filter(entry => entry.group === group);
    return {
      total: entries.length,
      loaded: 0,
      failed: 0,
      bytes: entries.reduce((sum, entry) => sum + entry.bytesRaw, 0),
      target: 0,
      phase: "idle"
    };
  };
  return { L1: build("L1"), L2: build("L2") };
}
export function beginDownload(
  progress: BasemapProgress,
  group: BasemapGroup,
  pendingCount: number,
  loadedCount: number
): BasemapProgress {
  const current = progress[group];
  const loaded = Math.min(loadedCount, current.total);
  const target = loaded + pendingCount;
  if (pendingCount <= 0) {
    if (current.phase === "rendering")
      return { ...progress, [group]: { ...current, loaded, target } };
    return {
      ...progress,
      [group]: {
        ...current,
        loaded,
        target,
        phase: loaded > 0 ? "done" : "idle"
      }
    };
  }
  return {
    ...progress,
    [group]: { ...current, loaded, target, phase: "downloading" }
  };
}
export function settleLayer(
  progress: BasemapProgress,
  group: BasemapGroup,
  ok: boolean
): BasemapProgress {
  const current = progress[group];
  const next: GroupProgress = {
    ...current,
    loaded: current.loaded + (ok ? 1 : 0),
    failed: current.failed + (ok ? 0 : 1)
  };
  if (next.loaded + next.failed >= next.target) {
    next.phase = next.loaded > 0 ? "rendering" : "done";
  }
  return { ...progress, [group]: next };
}
export function markRendered(
  progress: BasemapProgress,
  group: BasemapGroup
): BasemapProgress {
  const current = progress[group];
  if (current.phase !== "rendering") return progress;
  return {
    ...progress,
    [group]: { ...current, phase: "done" }
  };
}
export function ratioOf(group: GroupProgress): number {
  if (!group.target) return 0;
  return Math.min(1, (group.loaded + group.failed) / group.target);
}
export function isBusy(group: GroupProgress): boolean {
  return group.phase === "downloading" || group.phase === "rendering";
}
export function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
export function groupText(
  group: BasemapGroup,
  progress: GroupProgress,
  checked: boolean
): string {
  if (progress.total === 0) return "清单里没有该组";
  switch (progress.phase) {
    case "downloading":
      return `下载中 ${progress.loaded + progress.failed}/${progress.total}（约 ${megabytes(progress.bytes)}）`;
    case "rendering":
      return `渲染中 ${progress.loaded}/${progress.total}`;
    case "done":
      if (progress.loaded === 0 && progress.failed > 0)
        return `装载失败 ${progress.failed} 层（下次进入自动重试）`;
      if (progress.failed > 0)
        return `已装 ${progress.loaded}/${progress.total}，失败 ${progress.failed} 层（下次进入自动重试）`;
      return `已装 ${progress.loaded}/${progress.total}`;
    default:
      if (group === "L2") return checked ? "未到门槛" : "未勾选";
      return "未装载";
  }
}
export interface BasemapNoteInput {
  snapshotAt: string;
  minZoom: number;
  progress: BasemapProgress;
  pilotChecked: boolean;
}
export function basemapNoteText(input: BasemapNoteInput): string {
  const date = input.snapshotAt ? input.snapshotAt.slice(0, 10) : "未知";
  const l1 = groupText("L1", input.progress.L1, true);
  const l2 = groupText("L2", input.progress.L2, input.pilotChecked);
  return `底图快照 ${date}：L1 ${l1}，L2 试点片${l2}（缩放 ≥${input.minZoom} 且视口进入该矩形并勾选才请求）`;
}
export function activeBar(progress: BasemapProgress): {
  group: BasemapGroup;
  ratio: number;
  text: string;
} | null {
  const order: BasemapGroup[] =
    progress.L2.bytes >= progress.L1.bytes ? ["L2", "L1"] : ["L1", "L2"];
  for (const group of order) {
    const current = progress[group];
    if (!isBusy(current)) continue;
    return {
      group,
      ratio: ratioOf(current),
      text: `${group === "L2" ? "L2 试点片" : "L1 全区底图"} ${groupText(group, current, true)}`
    };
  }
  return null;
}
