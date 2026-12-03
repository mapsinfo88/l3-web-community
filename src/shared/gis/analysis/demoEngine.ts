/**
 * 社区版分析引擎：**固定样例回放**，不做任何计算。
 *
 * 六个分析算法已移到私有服务（`l3-gis-analysis`），社区仓不再包含算法实现。
 * 这里给一组写死的示例结果，只为让面板、表格、导出、高亮这些界面链路能跑通；
 * 数字与所选数据无关，界面上必须靠 `ENGINE_MODE` 打出"演示数据"口径
 * （见 `analysisSession.ts` 的 `DEMO_RESULT_NOTICE`）。
 *
 * 保留的"回声"字段（`source` / `center` / `ring` / `baseline`）来自入参，
 * 因为面板要用它们画域、定位、标注，写死会与用户刚点的位置对不上。
 */
import type {
  AnalysisEngine,
  BatchKind,
  BatchRowFor,
  BufferInput,
  BufferResult,
  ClearanceBatchInput,
  ClearanceBatchResult,
  CoverInput,
  CoverResult,
  DemolitionInput,
  DemolitionResult,
  FireInput,
  FireResult,
  HorizontalBatchRow,
  RegionSweepInput,
  RegionSweepResult,
  VerticalBatchRow
} from "./spi";

const DEMO_COVER_ROWS: CoverResult["rows"] = [
  {
    id: "DEMO-01",
    road: "演示路",
    material: "PE",
    diameterMm: 300,
    coverDepthM: 0.52,
    compliant: false,
    deficitM: 0.18
  },
  {
    id: "DEMO-02",
    road: "演示路",
    material: "PE",
    diameterMm: 400,
    coverDepthM: 1.31,
    compliant: true,
    deficitM: 0
  },
  {
    id: "DEMO-03",
    road: "演示二路",
    material: "PVC",
    diameterMm: 200,
    coverDepthM: 0.61,
    compliant: false,
    deficitM: 0.09
  }
];

const DEMO_BATCH_ROWS = {
  vertical: [
    {
      id: "DEMO-11",
      material: "PE",
      diameterMm: 300,
      startCoverM: 1.2,
      endCoverM: 1.25,
      centerGapM: 0.45,
      verticalM: 0.35,
      standardM: 0.15,
      compliant: true,
      overlapping: false
    },
    {
      id: "DEMO-12",
      material: "PVC",
      diameterMm: 200,
      startCoverM: 0.9,
      endCoverM: 0.95,
      centerGapM: 0.3,
      verticalM: 0.08,
      standardM: 0.15,
      compliant: false,
      overlapping: false
    }
  ] satisfies readonly VerticalBatchRow[],
  horizontal: [
    {
      id: "DEMO-21",
      material: "PE",
      diameterMm: 300,
      startCoverM: null,
      endCoverM: null,
      centerGapM: 0.82,
      horizontalM: 0.52,
      standardM: 1,
      compliant: false,
      overlapping: false
    },
    {
      id: "DEMO-22",
      material: "PE",
      diameterMm: 400,
      startCoverM: null,
      endCoverM: null,
      centerGapM: 2.4,
      horizontalM: 2.1,
      standardM: 1,
      compliant: true,
      overlapping: false
    }
  ] satisfies readonly HorizontalBatchRow[]
};

export class DemoAnalysisEngine implements AnalysisEngine {
  async analyzeBuffer(input: BufferInput): Promise<BufferResult> {
    return {
      source: input.source,
      radiusM: input.radiusM,
      membership: input.membership,
      pipeHits: [
        {
          id: "DEMO-01",
          road: "演示路",
          material: "PE",
          diameterMm: 300,
          lengthM: 85.4,
          distanceM: 0
        },
        {
          id: "DEMO-07",
          road: "演示二路",
          material: "PVC",
          diameterMm: 200,
          lengthM: 111.2,
          distanceM: 12.4
        }
      ],
      pointHits: [
        {
          id: "DEMO-P1",
          nodeId: "P1",
          scode: "阀门",
          feature: null,
          pno: "1",
          distanceM: 8.6,
          position: [116.2, 39.9]
        }
      ],
      stats: {
        pipes: 2,
        points: 1,
        pipeLengthM: 196.6,
        unknownLengthPipes: 0
      }
    };
  }

  async analyzeCoverDepth(_input: CoverInput): Promise<CoverResult> {
    return {
      rows: DEMO_COVER_ROWS,
      stats: {
        total: 3,
        computed: 3,
        nonCompliant: 2,
        missingCover: 0,
        missingDiameter: 0
      }
    };
  }

  async analyzeRegionSweep(
    _input: RegionSweepInput
  ): Promise<RegionSweepResult> {
    return {
      pairs: [
        {
          idA: "DEMO-01",
          idB: "DEMO-05",
          horizontalM: 0.82,
          horizontalDeficitM: 0.18,
          verticalM: 0.35,
          verticalDeficitM: 0,
          horizontalOverlapping: false,
          verticalOverlapping: false
        },
        {
          idA: "DEMO-03",
          idB: "DEMO-09",
          horizontalM: 0.94,
          horizontalDeficitM: 0.06,
          verticalM: -0.12,
          verticalDeficitM: 0.27,
          horizontalOverlapping: false,
          verticalOverlapping: true
        }
      ],
      covers: [
        {
          id: "DEMO-01",
          material: "PE",
          diameterMm: 300,
          startCoverM: 0.67,
          endCoverM: 0.72,
          coverDepthM: 0.52,
          deficitM: 0.18
        }
      ],
      stats: {
        total: 4,
        pairs: 2,
        pairRows: 2,
        coverRows: 1,
        missingCover: 0,
        missingDiameter: 0,
        pairsMissingCover: 0,
        pairsMissingDiameter: 0
      }
    };
  }

  async analyzeDemolition(input: DemolitionInput): Promise<DemolitionResult> {
    return {
      points: [
        {
          id: "DEMO-P9",
          scode: "消防栓",
          expNo: null,
          position: [116.2, 39.9]
        }
      ],
      pipes: [
        {
          id: "DEMO-01",
          material: "PE",
          startCover: 0.72,
          endCover: 0.78,
          clippedLengthM: 42.7,
          fullyInside: false,
          pieces: [
            {
              points: [
                [116.2, 39.9],
                [116.2005, 39.9]
              ],
              lengthM: 42.7
            }
          ]
        }
      ],
      scodeCounts: [{ scode: "消防栓", count: 1 }],
      stats: {
        pointTotal: 1,
        pipeTotal: 1,
        pipeLengthM: 42.7,
        rangeAreaM2: 19013.47,
        noGeometryPipes: 0
      },
      ring: input.ring
    };
  }

  async analyzeFire(input: FireInput): Promise<FireResult> {
    return {
      center: input.center,
      radiusM: input.radiusM,
      hydrants: [
        {
          id: "DEMO-P9",
          scode: "消防栓",
          expNo: null,
          distanceM: 32.6,
          position: [116.2008, 39.90002]
        }
      ],
      pipes: [
        {
          id: "DEMO-01",
          road: "演示路",
          material: "PE",
          diameterMm: 300,
          lengthM: 85.4,
          distanceM: 0
        },
        {
          id: "DEMO-05",
          road: "演示二路",
          material: "PVC",
          diameterMm: 200,
          lengthM: 111.2,
          distanceM: 18.2
        }
      ],
      edgeId: null,
      sourceNodeId: null,
      edgePickedBy: null,
      burst: null,
      affectedPipes: [
        {
          id: "DEMO-01",
          road: "演示路",
          material: "PE",
          diameterMm: 300,
          lengthM: 85.4,
          distanceM: 0,
          inRadius: true,
          isBurstEdge: false
        }
      ],
      burstReason: "演示数据不含拓扑，影响域与关阀清单不计算。",
      notes: ["演示数据：火灾影响域需要拓扑，社区版不计算。"],
      stats: {
        hydrants: 1,
        pipes: 2,
        pipeLengthM: 196.6,
        unknownLengthPipes: 0,
        affectedEdges: 1,
        affectedLengthM: 85.4,
        boundaryValves: 0
      }
    };
  }

  async analyzeBatch<Kind extends BatchKind>(
    input: ClearanceBatchInput<Kind>
  ): Promise<ClearanceBatchResult<BatchRowFor<Kind>>> {
    const rows =
      input.kind === "vertical"
        ? DEMO_BATCH_ROWS.vertical
        : DEMO_BATCH_ROWS.horizontal;
    const baselineId = String(input.baseline.properties.OBJECTID);
    return {
      rows: rows as unknown as ClearanceBatchResult<BatchRowFor<Kind>>["rows"],
      stats: {
        total: rows.length + 1,
        scanned: rows.length + 1,
        self: 1,
        sharedEndpoint: 0,
        missingCover: 0,
        missingDiameter: 0,
        computed: rows.length,
        nonCompliant: rows.filter(row => !row.compliant).length,
        overlapping: 0
      },
      baseline: [baselineId, true]
    };
  }
}

export const demoAnalysisEngine = new DemoAnalysisEngine();
