import type { IControl, Map as LibreMap } from "maplibre-gl";
import { PathStyleExtension } from "@deck.gl/extensions";
import { PathLayer } from "@deck.gl/layers";
import { MapboxOverlay } from "@deck.gl/mapbox";
import type { Pipe3dKind, Pipe3dPath, Pipe3dResult } from "./pipe3d";
export interface PipeOverlay {
  setResult(result: Pipe3dResult): void;
  dispose(): void;
}
function layerFor(kind: Pipe3dKind, data: Pipe3dPath[]): PathLayer<Pipe3dPath> {
  const common = {
    id: `ov-pipe3d-${kind}`,
    data,
    getPath: (d: Pipe3dPath) => d.path,
    getColor: (d: Pipe3dPath) => d.color,
    getWidth: (d: Pipe3dPath) => d.width,
    widthUnits: "pixels" as const,
    widthMinPixels: 1,
    widthMaxPixels: 12,
    capRounded: true,
    jointRounded: true,
    pickable: false
  };
  if (kind === "value") return new PathLayer<Pipe3dPath>(common);
  const dashed = {
    ...common,
    extensions: [new PathStyleExtension({ dash: true })],
    getDashArray: [4, 3] as [number, number],
    dashUnits: "pixels" as const,
    dashJustified: true
  };
  return new PathLayer<Pipe3dPath>(dashed as never);
}
function patchTransformAccess(map: LibreMap): void {
  const host = map as unknown as {
    transform?: unknown;
    _camera?: {
      transform?: unknown;
    };
  };
  if (host.transform !== undefined || !host._camera?.transform) return;
  Object.defineProperty(host, "transform", {
    configurable: true,
    get: () => host._camera?.transform
  });
}
export function attachPipeOverlay(map: LibreMap): PipeOverlay | null {
  let overlay: MapboxOverlay;
  try {
    patchTransformAccess(map);
    overlay = new MapboxOverlay({ interleaved: false, layers: [] });
    map.addControl(overlay as unknown as IControl);
  } catch (error) {
    console.warn("[B6] deck.gl 覆盖层挂载失败，三维管网回退为贴地图层", error);
    return null;
  }
  try {
    const own = map.getCanvas();
    for (const canvas of Array.from(
      map.getContainer().querySelectorAll("canvas")
    )) {
      if (canvas !== own) canvas.style.pointerEvents = "none";
    }
  } catch {}
  return {
    setResult(result) {
      const groups: Record<Pipe3dKind, Pipe3dPath[]> = {
        value: [],
        missing: [],
        bad: []
      };
      for (const item of result.paths) groups[item.kind].push(item);
      const layers = (Object.keys(groups) as Pipe3dKind[])
        .filter(kind => groups[kind].length > 0)
        .map(kind => layerFor(kind, groups[kind]));
      overlay.setProps({ layers });
    },
    dispose() {
      try {
        overlay.setProps({ layers: [] });
        map.removeControl(overlay as unknown as IControl);
      } catch {}
    }
  };
}
