export const PIPE_EXTENT: [[number, number], [number, number]] = [
  [116.1531, 39.8715],
  [116.2336, 39.9456]
];
export const DISTRICT_EXTENT: [[number, number], [number, number]] = [
  [116.10695, 39.87166],
  [116.25181, 39.99277]
];
export const MAP_CENTER: [number, number] = [
  (PIPE_EXTENT[0][0] + PIPE_EXTENT[1][0]) / 2,
  (PIPE_EXTENT[0][1] + PIPE_EXTENT[1][1]) / 2
];
export const MAP_START_ZOOM = 12.6;
export const MAX_BOUNDS: [[number, number], [number, number]] = padBounds(
  DISTRICT_EXTENT,
  0.6
);
export const FULL_VIEW_PADDING = { top: 68, right: 24, bottom: 52, left: 312 };
export function padBounds(
  bounds: [[number, number], [number, number]],
  ratio: number
): [[number, number], [number, number]] {
  const [[west, south], [east, north]] = bounds;
  const dx = (east - west) * ratio;
  const dy = (north - south) * ratio;
  return [
    [west - dx, south - dy],
    [east + dx, north + dy]
  ];
}
export const PILOT_TILE_MIN_ZOOM = 16;
