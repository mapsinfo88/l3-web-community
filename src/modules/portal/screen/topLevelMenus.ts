import type { EntrySourceNode } from "../overviewMetrics";
export interface TopLevelEntry {
  path: string;
  title: string;
  target: string;
  childCount: number;
}
function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}
function visibleLeaves(node: EntrySourceNode): EntrySourceNode[] {
  const out: EntrySourceNode[] = [];
  const walk = (list: readonly EntrySourceNode[] | undefined) => {
    for (const item of list ?? []) {
      if (!item?.path || item?.meta?.showLink === false) continue;
      if (item.children?.length) walk(item.children);
      else if (item.component != null && item.redirect == null) out.push(item);
    }
  };
  walk(node.children);
  return out;
}
export function topLevelEntries(
  nodes: readonly EntrySourceNode[],
  selfPath = "/portal"
): TopLevelEntry[] {
  const out: TopLevelEntry[] = [];
  for (const node of nodes) {
    const path = text(node?.path);
    if (!path || path === selfPath || node?.meta?.showLink === false) continue;
    const title = node?.meta?.title ?? path;
    const leaves = visibleLeaves(node);
    const ownLeaf =
      !node?.children?.length &&
      node?.component != null &&
      node?.redirect == null;
    const leafPaths = new Set(leaves.map(leaf => text(leaf.path)));
    let target = text(node?.redirect);
    if (target && leaves.length > 0 && !leafPaths.has(target))
      target = text(leaves[0]?.path);
    if (!target && leaves.length > 0) target = text(leaves[0]?.path);
    if (!target && ownLeaf) target = path;
    if (!target) continue;
    out.push({
      path,
      title,
      target,
      childCount: ownLeaf ? 1 : leaves.length
    });
  }
  return out;
}
export function topLevelTotals(entries: readonly TopLevelEntry[]): {
  modules: number;
  leaves: number;
} {
  return {
    modules: entries.length,
    leaves: entries.reduce((sum, entry) => sum + entry.childCount, 0)
  };
}
export function menuSourceIsBackend(
  gatedCount: number,
  fellBackToManifest: boolean
): boolean {
  return gatedCount > 0 && !fellBackToManifest;
}
