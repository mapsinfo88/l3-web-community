export type BasemapGroup = "L1" | "L2";
export interface BasemapLayerEntry {
  readonly id: string;
  readonly label: string;
  readonly group: BasemapGroup;
  readonly file: string;
  readonly defaultOn: boolean;
  readonly minzoom: number;
  readonly bbox: readonly [number, number, number, number] | null;
  readonly geometryTypes: readonly string[];
  readonly features: number;
  readonly bytesRaw: number;
}
export interface BasemapManifest {
  readonly kind: string;
  readonly snapshotAt: string;
  readonly source: string;
  readonly projection: string;
  readonly layers: readonly BasemapLayerEntry[];
  readonly notExported: readonly {
    table: string;
    reason: string;
  }[];
  readonly empty: readonly string[];
}
