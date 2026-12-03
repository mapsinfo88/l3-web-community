export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface LabelCandidate extends Rect {
  anchorX: number;
  anchorY: number;
}
export interface LabelPlacement {
  x: number;
  y: number;
}
export interface Viewport {
  w: number;
  h: number;
}
export function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}
export function inSafeRects(rect: Rect, safe: readonly Rect[]): boolean {
  return safe.some(item => overlaps(rect, item));
}
function candidateOffsets(w: number, h: number): Array<[number, number]> {
  const anchors: Array<[number, number]> = [
    [10, -h / 2],
    [-(w + 10), -h / 2],
    [10, 8],
    [10, -h - 8]
  ];
  const shifts = [0, -(h + 3), h + 3, -2 * (h + 3), 2 * (h + 3)];
  const offsets: Array<[number, number]> = [];
  for (const [ox, oy] of anchors)
    for (const dy of shifts) offsets.push([ox, oy + dy]);
  return offsets;
}
export function layoutLabels(
  candidates: readonly LabelCandidate[],
  safe: readonly Rect[],
  viewport: Viewport
): Array<LabelPlacement | null> {
  const placed: Rect[] = [];
  return candidates.map(candidate => {
    const { anchorX, anchorY, w, h } = candidate;
    for (const [ox, oy] of candidateOffsets(w, h)) {
      const rect: Rect = {
        x: anchorX + ox,
        y: anchorY + oy,
        w,
        h
      };
      if (
        rect.x < 2 ||
        rect.y < 2 ||
        rect.x + w > viewport.w - 2 ||
        rect.y + h > viewport.h - 2
      )
        continue;
      if (inSafeRects(rect, safe)) continue;
      if (placed.some(item => overlaps(rect, item))) continue;
      placed.push(rect);
      return { x: rect.x, y: rect.y };
    }
    return null;
  });
}
export function rectsOf(
  elements: readonly (Element | null | undefined)[],
  origin: DOMRect
): Rect[] {
  return elements
    .filter((element): element is Element => Boolean(element))
    .map(element => {
      const r = element.getBoundingClientRect();
      return {
        x: r.left - origin.left,
        y: r.top - origin.top,
        w: r.width,
        h: r.height
      };
    });
}
