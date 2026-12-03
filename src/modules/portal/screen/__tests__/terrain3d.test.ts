import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import type { Map as LibreMap } from "maplibre-gl";
import { isFailure } from "@/api/adapters/envelope";
import {
  BUILDINGS_LAYER,
  HILLSHADE_LAYER,
  OV_SOURCE_BUILDINGS,
  OV_SOURCE_DEM,
  add3dLayers,
  loadDemTiles,
  remove3dLayers
} from "../map/overview3dLayers";
import {
  TERRAIN_EXAGGERATION,
  VIEW2D,
  VIEW3D,
  loadBuildings
} from "../map/terrain3d";
interface Call {
  id: string;
  before?: string;
}
function fakeMap() {
  const sources = new Map<string, unknown>();
  const layers = new Map<string, Call>();
  const calls: string[] = [];
  const map = {
    addSource: vi.fn((id: string, spec: unknown) => {
      calls.push(`addSource:${id}`);
      sources.set(id, spec);
    }),
    getSource: vi.fn((id: string) => sources.get(id)),
    removeSource: vi.fn((id: string) => {
      calls.push(`removeSource:${id}`);
      sources.delete(id);
    }),
    addLayer: vi.fn(
      (
        layer: {
          id: string;
        },
        before?: string
      ) => {
        calls.push(`addLayer:${layer.id}`);
        layers.set(layer.id, { id: layer.id, before });
      }
    ),
    getLayer: vi.fn((id: string) => layers.get(id)),
    removeLayer: vi.fn((id: string) => {
      calls.push(`removeLayer:${id}`);
      layers.delete(id);
    }),
    setTerrain: vi.fn(),
    setSky: vi.fn(),
    setLight: vi.fn()
  };
  return {
    map: map as unknown as LibreMap,
    sources,
    layers,
    calls,
    spies: map
  };
}
const TILEJSON = {
  tiles: ["tiles/{z}/{x}/{y}.png"],
  minzoom: 10,
  maxzoom: 13,
  tileSize: 512,
  bounds: [116.0889, 39.8572, 116.2699, 40.009]
};
function mockFetch(payload: unknown, _ok = true, status = 200) {
  const body = JSON.stringify(payload);
  return vi.fn(
    async () =>
      new Response(body, {
        status,
        headers: { "content-type": "application/json" }
      })
  ) as unknown as typeof fetch;
}
const FEATURES = {
  type: "FeatureCollection",
  features: [{ properties: { id: 1, height: 9.6 } }]
};
function mockSplitFetch(
  gz: () => Response,
  plain: () => Response = () =>
    new Response(JSON.stringify(FEATURES), { status: 200 })
) {
  return vi.fn(async (url: string | URL | Request) => {
    const text = String(url);
    return text.includes(".gz") ? gz() : plain();
  });
}
function gzResponse(payload: unknown): Response {
  return new Response(gzipSync(Buffer.from(JSON.stringify(payload))), {
    status: 200,
    headers: { "content-type": "application/gzip" }
  });
}
describe("loadDemTiles", () => {
  it("把相对模板拼成清单同目录下的路径，且不编码 {z}", async () => {
    vi.stubGlobal("fetch", mockFetch(TILEJSON));
    const spec = await loadDemTiles(
      "/vdms/static/portal/gis/terrain/tiles.json"
    );
    expect(spec.tiles).toEqual([
      "/vdms/static/portal/gis/terrain/tiles/{z}/{x}/{y}.png"
    ]);
    expect(spec.tiles[0]).not.toContain("%7B");
    expect(spec).toMatchObject({ minzoom: 10, maxzoom: 13, tileSize: 512 });
    vi.unstubAllGlobals();
  });
  it("绝对地址原样保留", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch({
        ...TILEJSON,
        tiles: ["https://cdn.example.com/dem/{z}/{x}/{y}.png"]
      })
    );
    const spec = await loadDemTiles("/gis/terrain/tiles.json");
    expect(spec.tiles[0]).toBe("https://cdn.example.com/dem/{z}/{x}/{y}.png");
    vi.unstubAllGlobals();
  });
  it("缺 tiles / 缺 bounds / 缺 minzoom 都直接抛错，不留半份清单", async () => {
    const cases = [
      { ...TILEJSON, tiles: [] },
      { ...TILEJSON, bounds: [1, 2, 3] },
      { ...TILEJSON, minzoom: undefined },
      { ...TILEJSON, tileSize: 0 }
    ];
    for (const payload of cases) {
      vi.stubGlobal("fetch", mockFetch(payload));
      await expect(loadDemTiles("/gis/terrain/tiles.json")).rejects.toThrow();
      vi.unstubAllGlobals();
    }
  });
  it("HTTP 失败给出可读错误", async () => {
    vi.stubGlobal("fetch", mockFetch({}, false, 404));
    await expect(loadDemTiles("/gis/terrain/tiles.json")).rejects.toThrow(
      /404/
    );
    vi.unstubAllGlobals();
  });
});
describe("add3dLayers / remove3dLayers", () => {
  const spec = {
    tiles: ["/gis/terrain/tiles/{z}/{x}/{y}.png"],
    tileSize: 512,
    minzoom: 10,
    maxzoom: 13,
    bounds: [116.0889, 39.8572, 116.2699, 40.009] as [
      number,
      number,
      number,
      number
    ]
  };
  it("挂上 dem / 建筑两个源与两层，且插在正确的前序图层之前", () => {
    const { map, sources, layers, spies } = fakeMap();
    add3dLayers(map, spec);
    expect(sources.has(OV_SOURCE_DEM)).toBe(true);
    expect(sources.has(OV_SOURCE_BUILDINGS)).toBe(true);
    expect(layers.get(HILLSHADE_LAYER.id)?.before).toBe("ov-district-fill");
    expect(layers.get(BUILDINGS_LAYER.id)?.before).toBe("ov-district-line");
    expect(spies.addSource).toHaveBeenCalledWith(
      OV_SOURCE_DEM,
      expect.objectContaining({
        type: "raster-dem",
        encoding: "mapbox",
        tileSize: 512,
        tiles: ["/gis/terrain/tiles/{z}/{x}/{y}.png"]
      })
    );
    expect(BUILDINGS_LAYER).toMatchObject({
      type: "fill-extrusion",
      paint: {
        "fill-extrusion-base": 0,
        "fill-extrusion-height": ["get", "height"]
      }
    });
  });
  it("重复调用幂等：不会再 addSource / addLayer", () => {
    const { map, spies } = fakeMap();
    add3dLayers(map, spec);
    const sourceCalls = spies.addSource.mock.calls.length;
    const layerCalls = spies.addLayer.mock.calls.length;
    add3dLayers(map, spec);
    expect(spies.addSource.mock.calls.length).toBe(sourceCalls);
    expect(spies.addLayer.mock.calls.length).toBe(layerCalls);
  });
  it("摘除时先摘图层再摘源，两层两源全部清空", () => {
    const { map, sources, layers, calls } = fakeMap();
    add3dLayers(map, spec);
    calls.length = 0;
    remove3dLayers(map);
    expect(layers.size).toBe(0);
    expect(sources.size).toBe(0);
    expect(calls).toEqual([
      `removeLayer:${BUILDINGS_LAYER.id}`,
      `removeLayer:${HILLSHADE_LAYER.id}`,
      `removeSource:${OV_SOURCE_BUILDINGS}`,
      `removeSource:${OV_SOURCE_DEM}`
    ]);
  });
  it("摘一个没挂过的三维态不抛错（二维切二维的重入）", () => {
    const { map } = fakeMap();
    expect(() => remove3dLayers(map)).not.toThrow();
  });
});
describe("loadBuildings", () => {
  async function failureOf(run: () => Promise<unknown>) {
    const outcome = await run();
    expect(isFailure(outcome as never)).toBe(true);
    return outcome as {
      kind: string;
      status: number;
    };
  }
  it("FeatureCollection 正常返回要素数", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch({
        type: "FeatureCollection",
        features: [{ properties: { id: 1 } }]
      })
    );
    const outcome = await loadBuildings();
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.data.features).toHaveLength(1);
    vi.unstubAllGlobals();
  });
  it("不是 FeatureCollection 判 parse 失败，不把坏数据灌进地图", async () => {
    vi.stubGlobal("fetch", mockFetch({ features: [] }));
    const failed = await failureOf(() => loadBuildings());
    expect(failed.kind).toBe("parse");
    vi.unstubAllGlobals();
  });
  it("HTTP 500 判 http 失败并带状态码", async () => {
    vi.stubGlobal("fetch", mockFetch({}, false, 500));
    const failed = await failureOf(() => loadBuildings());
    expect(failed.status).toBe(500);
    vi.unstubAllGlobals();
  });
  it("gzip 字节自动解压，且不再回退去拉 6.7 MB 原始文件", async () => {
    const fetchMock = mockSplitFetch(() => gzResponse(FEATURES));
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await loadBuildings();
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.data.features).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain(".gz");
    vi.unstubAllGlobals();
  });
  it("gzip 404 时回退原始 JSON，仍拿到完整建筑面", async () => {
    const fetchMock = mockSplitFetch(
      () => new Response("not found", { status: 404 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await loadBuildings();
    expect(outcome.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).not.toContain(".gz");
    vi.unstubAllGlobals();
  });
  it("gzip 字节损坏时回退原始 JSON，不把坏数据灌进地图", async () => {
    const fetchMock = mockSplitFetch(
      () =>
        new Response(new Uint8Array([0x1f, 0x8b, 0x00, 0x01]), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const outcome = await loadBuildings();
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.data.features).toHaveLength(1);
    vi.unstubAllGlobals();
  });
  it("浏览器没有 DecompressionStream 时直接拉原始 JSON", async () => {
    const fetchMock = mockSplitFetch(() => gzResponse(FEATURES));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("DecompressionStream", undefined);
    const outcome = await loadBuildings();
    expect(outcome.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).not.toContain(".gz");
    vi.unstubAllGlobals();
  });
  it("Abort 判 canceled，不当成错误弹给用户", async () => {
    const abort = new AbortController();
    abort.abort();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      }) as unknown as typeof fetch
    );
    const failed = await failureOf(() => loadBuildings(abort.signal));
    expect(failed.kind).toBe("canceled");
    vi.unstubAllGlobals();
  });
});
describe("相机常量", () => {
  it("三维 55°/-12°，二维归零；地形夸张系数 1（真实比例）", () => {
    expect(VIEW3D).toEqual({ pitch: 55, bearing: -12 });
    expect(VIEW2D).toEqual({ pitch: 0, bearing: 0 });
    expect(TERRAIN_EXAGGERATION).toBe(1);
  });
});
