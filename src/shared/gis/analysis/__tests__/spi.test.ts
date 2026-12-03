import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RawFeature, RawPipeProperties } from "@/api/gis";
import type {
  AnalysisEngine,
  BatchRowFor,
  BatchKind,
  BufferInput,
  BufferSource,
  ClearanceBatchInput,
  ClearanceBatchResult
} from "../spi";
import { DEFAULT_BUFFER_RADIUS_M, DEFAULT_FIRE_RADIUS_M } from "../spi";
import { DemoAnalysisEngine } from "../demoEngine";
import {
  ENGINE_MODE,
  getAnalysisEngine,
  registerAnalysisEngine,
  resetAnalysisEngine
} from "../engineProvider";

const pipe: RawFeature<RawPipeProperties> = {
  type: "Feature",
  geometry: {
    type: "LineString",
    coordinates: [
      [116.2, 39.9],
      [116.201, 39.9]
    ]
  },
  properties: {
    OBJECTID: 1,
    MATERIAL: "PE",
    D_S: 300,
    ROAD: "测试路",
    STATUS: null,
    S_POINT: "A",
    E_POINT: "B",
    LLENGTH: 100,
    S_DEEP: 1.2,
    E_DEEP: 1.2,
    S_H: 60,
    E_H: 60
  }
};

function engineStub(): AnalysisEngine {
  return {
    analyzeBuffer: vi.fn(async input => ({
      source: input.source,
      radiusM: input.radiusM,
      membership: input.membership,
      pipeHits: [],
      pointHits: [],
      stats: { pipes: 0, points: 0, pipeLengthM: 0, unknownLengthPipes: 0 }
    })),
    analyzeCoverDepth: vi.fn(async () => ({
      rows: [],
      stats: {
        total: 0,
        computed: 0,
        nonCompliant: 0,
        missingCover: 0,
        missingDiameter: 0
      }
    })),
    analyzeRegionSweep: vi.fn(async () => ({
      pairs: [],
      covers: [],
      stats: {
        total: 0,
        pairs: 0,
        pairRows: 0,
        coverRows: 0,
        missingCover: 0,
        missingDiameter: 0,
        pairsMissingCover: 0,
        pairsMissingDiameter: 0
      }
    })),
    analyzeDemolition: vi.fn(async input => ({
      points: [],
      pipes: [],
      scodeCounts: [],
      stats: {
        pointTotal: 0,
        pipeTotal: 0,
        pipeLengthM: 0,
        rangeAreaM2: null,
        noGeometryPipes: 0
      },
      ring: input.ring
    })),
    analyzeFire: vi.fn(async input => ({
      center: input.center,
      radiusM: input.radiusM,
      hydrants: [],
      pipes: [],
      edgeId: null,
      sourceNodeId: null,
      edgePickedBy: null,
      burst: null,
      affectedPipes: [],
      burstReason: null,
      notes: [],
      stats: {
        hydrants: 0,
        pipes: 0,
        pipeLengthM: 0,
        unknownLengthPipes: 0,
        affectedEdges: 0,
        affectedLengthM: 0,
        boundaryValves: 0
      }
    })),
    analyzeBatch: vi.fn(
      async <Kind extends BatchKind>(input: ClearanceBatchInput<Kind>) =>
        ({
          rows: [],
          stats: {
            total: 0,
            scanned: 0,
            self: 0,
            sharedEndpoint: 0,
            missingCover: 0,
            missingDiameter: 0,
            computed: 0,
            nonCompliant: 0,
            overlapping: 0
          },
          baseline: [String(input.baseline.properties.OBJECTID), false] as const
        }) as ClearanceBatchResult<BatchRowFor<Kind>>
    ) as AnalysisEngine["analyzeBatch"]
  };
}

describe("AnalysisEngine SPI 边界", () => {
  beforeEach(() => resetAnalysisEngine());

  it("社区版默认注入 DemoAnalysisEngine", () => {
    expect(ENGINE_MODE).toBe("demo");
    expect(getAnalysisEngine()).toBeInstanceOf(DemoAnalysisEngine);
  });

  it("注册自定义引擎后生效，重置后回到默认", () => {
    const stub = engineStub();
    registerAnalysisEngine(stub);
    expect(getAnalysisEngine()).toBe(stub);
    resetAnalysisEngine();
    expect(getAnalysisEngine()).toBeInstanceOf(DemoAnalysisEngine);
  });

  it("analysisSession 走注入点而非直接 import 算法", async () => {
    const stub = engineStub();
    registerAnalysisEngine(stub);
    const source: BufferSource = {
      kind: "pipe",
      id: "1",
      label: "管段 1",
      lines: [
        [
          [116.2, 39.9],
          [116.201, 39.9]
        ]
      ],
      points: []
    };
    const input: BufferInput = {
      source,
      radiusM: DEFAULT_BUFFER_RADIUS_M,
      membership: "intersects",
      pipes: [pipe],
      points: []
    };
    await getAnalysisEngine().analyzeBuffer(input);
    expect(stub.analyzeBuffer).toHaveBeenCalledTimes(1);
    expect(stub.analyzeBuffer).toHaveBeenCalledWith(input);
  });

  it("DemoAnalysisEngine 回放固定样例，回声字段仍取自入参", async () => {
    const engine = new DemoAnalysisEngine();
    const source: BufferSource = {
      kind: "pipe",
      id: "1",
      label: "管段 1",
      lines: [
        [
          [116.2, 39.9],
          [116.201, 39.9]
        ]
      ],
      points: []
    };
    const buffer = await engine.analyzeBuffer({
      source,
      radiusM: DEFAULT_BUFFER_RADIUS_M,
      membership: "intersects",
      pipes: [pipe],
      points: []
    });
    // 回声：面板要拿它画域、定位，必须与用户刚点的输入一致
    expect(buffer.source.id).toBe("1");
    expect(buffer.radiusM).toBe(DEFAULT_BUFFER_RADIUS_M);
    expect(buffer.membership).toBe("intersects");

    const cover = await engine.analyzeCoverDepth({ pipes: [pipe], ring: null });
    expect(cover.rows.map(row => row.id)).toEqual([
      "DEMO-01",
      "DEMO-02",
      "DEMO-03"
    ]);
    expect(cover.stats.total).toBe(3);

    const region = await engine.analyzeRegionSweep({
      pipes: [pipe],
      ring: null
    });
    expect(region.stats.total).toBe(4);

    const fire = await engine.analyzeFire({
      center: [116.2, 39.9],
      radiusM: DEFAULT_FIRE_RADIUS_M,
      pipes: [pipe],
      points: [],
      topology: null
    });
    expect(fire.center).toEqual([116.2, 39.9]);
    expect(fire.radiusM).toBe(DEFAULT_FIRE_RADIUS_M);

    const vertical = await engine.analyzeBatch({
      kind: "vertical",
      baseline: pipe,
      pipes: [pipe],
      radiusM: 5
    });
    expect(vertical.baseline[0]).toBe("1");

    const ring = [
      [116.199, 39.899],
      [116.202, 39.899],
      [116.202, 39.901],
      [116.199, 39.901],
      [116.199, 39.899]
    ] as [number, number][];
    const demolition = await engine.analyzeDemolition({
      points: [],
      pipes: [pipe],
      ring
    });
    expect(demolition.ring).toEqual(ring);
    expect(demolition.stats.pipeTotal).toBe(1);
  });

  it("社区版不做计算：换一套入参，六个方法回的还是同一批样例", async () => {
    const engine = new DemoAnalysisEngine();
    const other: RawFeature<RawPipeProperties> = {
      ...pipe,
      properties: {
        ...pipe.properties,
        OBJECTID: 99,
        MATERIAL: "球墨铸铁",
        D_S: 800,
        LLENGTH: 40,
        S_DEEP: 0.1,
        E_DEEP: 0.1
      }
    };
    const one = await engine.analyzeCoverDepth({ pipes: [pipe], ring: null });
    const two = await engine.analyzeCoverDepth({ pipes: [other], ring: null });
    expect(two).toEqual(one);

    const batchA = await engine.analyzeBatch({
      kind: "horizontal",
      baseline: pipe,
      pipes: [pipe],
      radiusM: 3
    });
    const batchB = await engine.analyzeBatch({
      kind: "horizontal",
      baseline: other,
      pipes: [other],
      radiusM: 30
    });
    // 行数据是写死的；只有基线 id 这类回声字段跟着入参走
    expect(batchB.rows).toEqual(batchA.rows);
    expect(batchA.baseline[0]).toBe("1");
    expect(batchB.baseline[0]).toBe("99");
  });
});
