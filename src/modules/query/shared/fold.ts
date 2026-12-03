export type FoldCount = number | null;
export function foldOpenOnCountChange(
  current: boolean,
  prev: FoldCount,
  next: FoldCount
): boolean {
  if ((next ?? 0) > 0 && !(prev ?? 0)) return true;
  if (!next) return false;
  return current;
}
export function foldOpenInitially(count: FoldCount): boolean {
  return (count ?? 0) > 0;
}
