export interface ProjectedPoint {
  x: number;
  y: number;
}
export interface LngLatPoint {
  lng: number;
  lat: number;
}
export const AFFINE = {
  A: 0.0000116954825390607,
  B: -1.9770493701610744e-8,
  C: 110.50912859795714,
  D: 1.554990864012089e-8,
  E: 0.000009006294422028351,
  F: 37.15648025448935
} as const;
export const VALID_RANGE = {
  minLng: 116.1,
  maxLng: 116.28,
  minLat: 39.86,
  maxLat: 39.96
} as const;
export function projectedToLngLat(p: ProjectedPoint): LngLatPoint {
  const { A, B, C, D, E, F } = AFFINE;
  return { lng: A * p.x + B * p.y + C, lat: D * p.x + E * p.y + F };
}
export function lngLatToProjected(p: LngLatPoint): ProjectedPoint {
  const { A, B, C, D, E, F } = AFFINE;
  const det = A * E - B * D;
  const dx = p.lng - C;
  const dy = p.lat - F;
  return { x: (E * dx - B * dy) / det, y: (-D * dx + A * dy) / det };
}
export function inValidRange(p: LngLatPoint): boolean {
  return (
    p.lng >= VALID_RANGE.minLng &&
    p.lng <= VALID_RANGE.maxLng &&
    p.lat >= VALID_RANGE.minLat &&
    p.lat <= VALID_RANGE.maxLat
  );
}
export interface PlacedPoint extends LngLatPoint {
  swapped: boolean;
  placeable: boolean;
}
export function placeProjectedPoint(p: ProjectedPoint): PlacedPoint {
  const direct = projectedToLngLat(p);
  if (inValidRange(direct))
    return { ...direct, swapped: false, placeable: true };
  const swapped = projectedToLngLat({ x: p.y, y: p.x });
  if (inValidRange(swapped))
    return { ...swapped, swapped: true, placeable: true };
  return { ...direct, swapped: false, placeable: false };
}
