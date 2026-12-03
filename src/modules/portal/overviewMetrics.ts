import type { WaterCellView } from "../monitor/types";
export type PostureBand = "normal" | "attention" | "faulty";
export interface PostureSlice {
  band: PostureBand;
  label: string;
  count: number;
  ratio: number | null;
}
type CellSignal = Pick<
  WaterCellView,
  "pumpRunning" | "faulty" | "collectedAt" | "outInstantFlow"
>;
export interface WellSummary {
  total: number;
  running: number;
  stopped: number;
  statusUnknown: number;
  faulty: number;
  noCollectedAt: number;
  noInstantFlow: number;
  postures: PostureSlice[];
}
export function summarizeWells(cells: readonly CellSignal[]): WellSummary {
  let running = 0;
  let stopped = 0;
  let statusUnknown = 0;
  let faulty = 0;
  let noCollectedAt = 0;
  let noInstantFlow = 0;
  for (const cell of cells) {
    if (cell.faulty === true) {
      faulty += 1;
      continue;
    }
    if (cell.pumpRunning === true) running += 1;
    else if (cell.pumpRunning === false) stopped += 1;
    else statusUnknown += 1;
    if (cell.collectedAt === null) noCollectedAt += 1;
    if (cell.outInstantFlow === null) noInstantFlow += 1;
  }
  const total = cells.length;
  const ratio = (count: number): number | null =>
    total === 0 ? null : (count / total) * 100;
  const attention = stopped + statusUnknown;
  return {
    total,
    running,
    stopped,
    statusUnknown,
    faulty,
    noCollectedAt,
    noInstantFlow,
    postures: [
      {
        band: "normal",
        label: "正常（运行中）",
        count: running,
        ratio: ratio(running)
      },
      {
        band: "attention",
        label: `关注（停机 ${stopped} · 状态未知 ${statusUnknown}）`,
        count: attention,
        ratio: ratio(attention)
      },
      { band: "faulty", label: "故障", count: faulty, ratio: ratio(faulty) }
    ]
  };
}
export function freshnessNotes(summary: WellSummary): string[] {
  if (summary.total === 0) return [];
  const notes: string[] = [];
  if (summary.noCollectedAt === summary.total) {
    notes.push(
      `${summary.total} 条记录全部没有采集时间戳（接口整列不返回 valueDate）：` +
        "本页读数只能按「最近一次返回值」理解，不能当成当前秒的实时值。"
    );
  } else if (summary.noCollectedAt > 0) {
    notes.push(
      `${summary.noCollectedAt}/${summary.total} 条缺采集时间，缺的那些不参与"实时"表述。`
    );
  }
  if (summary.noInstantFlow === summary.total) {
    notes.push(
      "瞬时流量整列无值——这是运营指标带缺的数据源，不是 0，也不该由别的字段倒推。"
    );
  }
  return notes;
}
export interface EntrySourceNode {
  path?: string;
  component?: unknown;
  meta?: {
    title?: string;
    icon?: string;
    showLink?: boolean;
  };
  children?: EntrySourceNode[];
  redirect?: string;
}
export interface ModuleEntry {
  path: string;
  title: string;
  group: string;
  icon?: string;
}
export function moduleEntries(
  nodes: readonly EntrySourceNode[],
  selfPath = "/portal"
): ModuleEntry[] {
  const out: ModuleEntry[] = [];
  const walk = (list: readonly EntrySourceNode[], group: string) => {
    for (const node of list) {
      const path = node?.path;
      if (!path || node?.meta?.showLink === false) continue;
      const title = node.meta?.title ?? path;
      const top = group || title;
      if (node.children?.length) {
        walk(node.children, top);
      } else if (
        node.component != null &&
        node.redirect == null &&
        path !== selfPath
      ) {
        out.push({ path, title, group: top, icon: node.meta?.icon });
      }
    }
  };
  walk(nodes, "");
  return out;
}
export function groupEntries(entries: readonly ModuleEntry[]): Array<{
  group: string;
  items: ModuleEntry[];
}> {
  const groups: Array<{
    group: string;
    items: ModuleEntry[];
  }> = [];
  for (const entry of entries) {
    const found = groups.find(item => item.group === entry.group);
    if (found) found.items.push(entry);
    else groups.push({ group: entry.group, items: [entry] });
  }
  return groups;
}
