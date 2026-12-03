import overviewWlt from "@/assets/monitor/BG_wlt_gylgzt.jpg";
import overviewYz from "@/assets/monitor/u4.jpg";
import pumpRoomWlt from "@/assets/monitor/BG_WLT_pumpRoom.jpg";
import pumpRoomYz from "@/assets/monitor/yzRoom.jpg";
import chlorineWlt from "@/assets/monitor/BG_WLT_addChlorine.jpg";
import chlorineYz from "@/assets/monitor/yzBG_addChlorine.jpg";
import stationYz from "@/assets/monitor/yzBG_Station.jpg";
import cellBase from "@/assets/monitor/BG_WaterCell.png";
import cellGeneralPress from "@/assets/monitor/BG_generalPressCell.png";
import cellSpecial1 from "@/assets/monitor/BG_WLT_specialPressCell1.png";
import cellSpecial5 from "@/assets/monitor/BG_WLT_specialPressCell5.png";
import cellSpecial7 from "@/assets/monitor/BG_WLT_specialPressCell7.png";
import pressPointBase from "@/assets/monitor/BG_presspoingt.png";
import bigUserBase from "@/assets/monitor/BG_bigUser.png";
export type WaterWorkMetric =
  | "poolLevel1"
  | "poolLevel2"
  | "poolLevel3"
  | "inTotalFlow"
  | "inInstantFlow"
  | "inTurbidity"
  | "outTotalFlow"
  | "outInstantFlow"
  | "outInstantFlow2"
  | "outWaterPress"
  | "outTurbidity"
  | "outChlorine";
export interface ReadingLayout {
  metric?: WaterWorkMetric;
  readingKey?: "press";
  label: string;
  x: number;
  y: number;
  width: number;
  unit: string;
  digits: number;
}
export interface SubPointLayout {
  code: string;
  label: string;
  x: number;
  y: number;
}
export interface OverviewLayout {
  image: string;
  width: number;
  height: number;
  displayHeight: number;
  readings: ReadingLayout[];
  pumpPoints: SubPointLayout[];
  chlorinePoints: SubPointLayout[];
  pressPointPoints: SubPointLayout[];
}
export interface PumpLayout {
  code: string;
  label: string;
  statusX: number;
  statusY: number;
  powerX: number;
  powerY: number;
}
export interface PumpRoomLayout {
  image: string;
  width: number;
  height: number;
  displayHeight: number;
  pumps: PumpLayout[];
}
export interface TankReadingLayout {
  x: number;
  y: number;
  width: number;
  unit: string;
  digits: number;
}
export interface TankLayout {
  code: string;
  label: string;
  statusX: number;
  statusY: number;
  level?: TankReadingLayout;
  dosage?: TankReadingLayout;
  outChlorine?: TankReadingLayout;
}
export interface ChlorineLayout {
  image: string;
  width: number;
  height: number;
  displayHeight: number;
  tanks: TankLayout[];
}
export type StationMetric =
  | "inWaterPress"
  | "outWaterPress"
  | "outInstantFlow"
  | "totalFlow";
export interface StationReadingLayout {
  metric: StationMetric;
  label: string;
  x: number;
  y: number;
  width: number;
  unit: string;
  digits: number;
}
export interface StationLayout {
  image: string;
  width: number;
  height: number;
  displayHeight: number;
  readings: StationReadingLayout[];
  pumps: SubPointLayout[];
}
export interface PlantLayout {
  overview: OverviewLayout;
  pumpRoom: PumpRoomLayout;
  chlorine: ChlorineLayout;
  station?: StationLayout;
}
const flow = (
  width = 160
): Omit<ReadingLayout, "metric" | "label" | "x" | "y"> => ({
  width,
  unit: "m³/h",
  digits: 1
});
export const PLANT_LAYOUTS: Record<string, PlantLayout> = {
  c1: {
    overview: {
      image: overviewWlt,
      width: 1150,
      height: 600,
      displayHeight: 465,
      readings: [
        {
          metric: "poolLevel1",
          label: "清水池1#",
          x: 450,
          y: 156,
          width: 96,
          unit: "m",
          digits: 2
        },
        {
          metric: "poolLevel2",
          label: "清水池2#",
          x: 800,
          y: 156,
          width: 96,
          unit: "m",
          digits: 2
        },
        {
          metric: "inTotalFlow",
          label: "进水累计流量",
          x: 550,
          y: 35,
          ...flow()
        },
        {
          metric: "inInstantFlow",
          label: "进水瞬时流量",
          x: 750,
          y: 35,
          ...flow()
        },
        {
          metric: "outTotalFlow",
          label: "总出水流量",
          x: 580,
          y: 380,
          ...flow()
        },
        {
          metric: "outInstantFlow",
          label: "出水瞬时流量",
          x: 80,
          y: 394,
          ...flow()
        },
        {
          metric: "outWaterPress",
          label: "配水压力",
          x: 260,
          y: 394,
          width: 120,
          unit: "MPa",
          digits: 3
        },
        {
          metric: "outTurbidity",
          label: "出水浊度",
          x: 890,
          y: 394,
          width: 120,
          unit: "NTU",
          digits: 2
        }
      ],
      pumpPoints: [
        { code: "c151", label: "1", x: 410, y: 280 },
        { code: "c152", label: "2", x: 600, y: 280 },
        { code: "c153", label: "3", x: 765, y: 280 },
        { code: "c154", label: "4", x: 940, y: 280 }
      ],
      chlorinePoints: [
        { code: "c141", label: "前加氯", x: 200, y: 80 },
        { code: "c142", label: "备用加氯", x: 180, y: 140 },
        { code: "c143", label: "后加氯", x: 140, y: 210 }
      ],
      pressPointPoints: []
    },
    pumpRoom: {
      image: pumpRoomWlt,
      width: 1150,
      height: 600,
      displayHeight: 465,
      pumps: [
        {
          code: "c151",
          label: "1",
          statusX: 360,
          statusY: 205,
          powerX: 330,
          powerY: 255
        },
        {
          code: "c152",
          label: "2",
          statusX: 540,
          statusY: 205,
          powerX: 520,
          powerY: 255
        },
        {
          code: "c153",
          label: "3",
          statusX: 710,
          statusY: 205,
          powerX: 700,
          powerY: 255
        },
        {
          code: "c154",
          label: "4",
          statusX: 880,
          statusY: 205,
          powerX: 870,
          powerY: 255
        }
      ]
    },
    chlorine: {
      image: chlorineWlt,
      width: 1150,
      height: 460,
      displayHeight: 340,
      tanks: [
        {
          code: "c141",
          label: "加氯罐1",
          statusX: 440,
          statusY: 220,
          level: { x: 410, y: 40, width: 96, unit: "m", digits: 2 },
          dosage: { x: 250, y: 145, width: 96, unit: "L/h", digits: 2 },
          outChlorine: { x: 90, y: 175, width: 110, unit: "mg/L", digits: 2 }
        },
        {
          code: "c142",
          label: "加氯罐2",
          statusX: 690,
          statusY: 220,
          level: { x: 607, y: 40, width: 96, unit: "m", digits: 2 }
        },
        {
          code: "c143",
          label: "加氯罐3",
          statusX: 940,
          statusY: 220,
          level: { x: 790, y: 40, width: 96, unit: "m", digits: 2 }
        }
      ]
    }
  },
  c2: {
    overview: {
      image: overviewYz,
      width: 1150,
      height: 600,
      displayHeight: 465,
      readings: [
        {
          metric: "poolLevel1",
          label: "清水池1#",
          x: 360,
          y: 136,
          width: 96,
          unit: "m",
          digits: 2
        },
        {
          metric: "poolLevel2",
          label: "清水池2#",
          x: 620,
          y: 136,
          width: 96,
          unit: "m",
          digits: 2
        },
        {
          metric: "poolLevel3",
          label: "清水池3#",
          x: 880,
          y: 136,
          width: 96,
          unit: "m",
          digits: 2
        },
        {
          metric: "inTotalFlow",
          label: "进水累计流量",
          x: 350,
          y: 35,
          ...flow()
        },
        {
          metric: "inInstantFlow",
          label: "进水瞬时流量",
          x: 520,
          y: 35,
          ...flow()
        },
        {
          metric: "inTurbidity",
          label: "进水浊度",
          x: 700,
          y: 35,
          width: 130,
          unit: "NTU",
          digits: 2
        },
        {
          metric: "outTotalFlow",
          label: "总出水流量",
          x: 485,
          y: 285,
          ...flow()
        },
        {
          metric: "outInstantFlow",
          label: "出水瞬时流量(南)",
          x: 80,
          y: 294,
          ...flow(180)
        },
        {
          metric: "outInstantFlow2",
          label: "出水瞬时流量(北)",
          x: 880,
          y: 294,
          ...flow(180)
        },
        {
          metric: "outWaterPress",
          label: "配水压力",
          x: 270,
          y: 285,
          width: 120,
          unit: "MPa",
          digits: 3
        },
        {
          metric: "outTurbidity",
          label: "出水浊度",
          x: 690,
          y: 285,
          width: 120,
          unit: "NTU",
          digits: 2
        }
      ],
      pumpPoints: [
        { code: "c261", label: "1", x: 280, y: 235 },
        { code: "c262", label: "2", x: 395, y: 235 },
        { code: "c263", label: "3", x: 505, y: 235 },
        { code: "c264", label: "4", x: 605, y: 235 },
        { code: "c265", label: "5", x: 705, y: 235 },
        { code: "c266", label: "6", x: 805, y: 235 },
        { code: "c267", label: "7", x: 905, y: 235 },
        { code: "c268", label: "8", x: 1015, y: 235 }
      ],
      chlorinePoints: [
        { code: "c251", label: "前加氯", x: 200, y: 80 },
        { code: "c252", label: "备用加氯", x: 180, y: 120 },
        { code: "c253", label: "后加氯", x: 140, y: 180 }
      ],
      pressPointPoints: [
        { code: "c221", label: "水站", x: 90, y: 345 },
        { code: "c222", label: "鲁谷西", x: 215, y: 345 },
        { code: "c223", label: "金顶山", x: 355, y: 345 },
        { code: "c224", label: "鲁谷东", x: 495, y: 345 },
        { code: "c225", label: "老山", x: 640, y: 345 },
        { code: "c226", label: "高科技", x: 770, y: 345 },
        { code: "c227", label: "射击场", x: 900, y: 345 },
        { code: "c228", label: "10号井", x: 1030, y: 345 }
      ]
    },
    pumpRoom: {
      image: pumpRoomYz,
      width: 1150,
      height: 600,
      displayHeight: 465,
      pumps: [
        {
          code: "c261",
          label: "1",
          statusX: 238,
          statusY: 210,
          powerX: 150,
          powerY: 360
        },
        {
          code: "c262",
          label: "2",
          statusX: 350,
          statusY: 210,
          powerX: 250,
          powerY: 360
        },
        {
          code: "c263",
          label: "3",
          statusX: 455,
          statusY: 210,
          powerX: 380,
          powerY: 360
        },
        {
          code: "c264",
          label: "4",
          statusX: 560,
          statusY: 210,
          powerX: 480,
          powerY: 360
        },
        {
          code: "c265",
          label: "5",
          statusX: 660,
          statusY: 210,
          powerX: 580,
          powerY: 360
        },
        {
          code: "c266",
          label: "6",
          statusX: 745,
          statusY: 210,
          powerX: 690,
          powerY: 360
        },
        {
          code: "c267",
          label: "7",
          statusX: 840,
          statusY: 210,
          powerX: 800,
          powerY: 360
        },
        {
          code: "c268",
          label: "8",
          statusX: 950,
          statusY: 210,
          powerX: 910,
          powerY: 360
        }
      ]
    },
    chlorine: {
      image: chlorineYz,
      width: 1150,
      height: 460,
      displayHeight: 340,
      tanks: [
        {
          code: "c251",
          label: "加氯罐1",
          statusX: 440,
          statusY: 220,
          level: { x: 410, y: 40, width: 96, unit: "m", digits: 2 },
          dosage: { x: 250, y: 145, width: 100, unit: "L/h", digits: 2 },
          outChlorine: { x: 90, y: 175, width: 124, unit: "mg/L", digits: 2 }
        },
        {
          code: "c252",
          label: "加氯罐2",
          statusX: 690,
          statusY: 220,
          level: { x: 607, y: 40, width: 96, unit: "m", digits: 2 }
        },
        {
          code: "c253",
          label: "加氯罐3",
          statusX: 940,
          statusY: 220,
          level: { x: 790, y: 40, width: 96, unit: "m", digits: 2 }
        }
      ]
    },
    station: {
      image: stationYz,
      width: 1150,
      height: 425,
      displayHeight: 340,
      readings: [
        {
          metric: "inWaterPress",
          label: "进水压力",
          x: 60,
          y: 85,
          width: 120,
          unit: "MPa",
          digits: 3
        },
        {
          metric: "outWaterPress",
          label: "出水压力",
          x: 890,
          y: 106,
          width: 140,
          unit: "MPa",
          digits: 3
        },
        {
          metric: "outInstantFlow",
          label: "出水瞬时流量",
          x: 960,
          y: 165,
          width: 160,
          unit: "m³/h",
          digits: 1
        }
      ],
      pumps: [
        { code: "c231", label: "1", x: 725, y: 80 },
        { code: "c232", label: "2", x: 760, y: 140 },
        { code: "c233", label: "3", x: 798, y: 220 }
      ]
    }
  }
};
export function plantLayout(plantCode: string): PlantLayout | null {
  return PLANT_LAYOUTS[plantCode] ?? null;
}
export type CellMetric =
  | "outInstantFlow"
  | "waterLevel"
  | "outPress"
  | "totalFlow";
export interface CellReadingLayout {
  metric: CellMetric;
  label: string;
  x: number;
  y: number;
  width: number;
  unit: string;
  digits: number;
}
export interface CellStatusLayout {
  aux: 1 | 2;
  label: string;
  x: number;
  y: number;
}
export interface CellLayout {
  image: string;
  width: number;
  height: number;
  readings: CellReadingLayout[];
  statuses: CellStatusLayout[];
}
export const CELL_LAYOUTS: Record<string, CellLayout> = {
  cell: {
    image: cellBase,
    width: 230,
    height: 485,
    readings: [
      {
        metric: "outInstantFlow",
        label: "流量",
        x: 52,
        y: 150,
        width: 100,
        unit: "m³/h",
        digits: 1
      },
      {
        metric: "waterLevel",
        label: "水位",
        x: 70,
        y: 440,
        width: 100,
        unit: "m",
        digits: 2
      }
    ],
    statuses: []
  },
  generalCell: {
    image: cellBase,
    width: 230,
    height: 485,
    readings: [
      {
        metric: "outInstantFlow",
        label: "流量",
        x: 52,
        y: 150,
        width: 100,
        unit: "m³/h",
        digits: 1
      },
      {
        metric: "waterLevel",
        label: "水位",
        x: 70,
        y: 440,
        width: 100,
        unit: "m",
        digits: 2
      }
    ],
    statuses: []
  },
  generalPressCell: {
    image: cellGeneralPress,
    width: 230,
    height: 485,
    readings: [
      {
        metric: "outInstantFlow",
        label: "流量",
        x: 52,
        y: 130,
        width: 100,
        unit: "m³/h",
        digits: 1
      },
      {
        metric: "outPress",
        label: "压力",
        x: 52,
        y: 160,
        width: 100,
        unit: "MPa",
        digits: 3
      },
      {
        metric: "waterLevel",
        label: "水位",
        x: 70,
        y: 440,
        width: 100,
        unit: "m",
        digits: 2
      }
    ],
    statuses: []
  },
  specialPressCell1: {
    image: cellSpecial1,
    width: 593,
    height: 485,
    readings: [
      {
        metric: "outInstantFlow",
        label: "流量",
        x: 402,
        y: 150,
        width: 100,
        unit: "m³/h",
        digits: 1
      },
      {
        metric: "outPress",
        label: "压力",
        x: 402,
        y: 180,
        width: 100,
        unit: "MPa",
        digits: 3
      },
      {
        metric: "waterLevel",
        label: "水位",
        x: 420,
        y: 410,
        width: 100,
        unit: "m",
        digits: 2
      }
    ],
    statuses: [{ aux: 1, label: "1", x: 205, y: 185 }]
  },
  specialPressCell2: {
    image: cellSpecial5,
    width: 756,
    height: 485,
    readings: [
      {
        metric: "outInstantFlow",
        label: "流量",
        x: 532,
        y: 130,
        width: 100,
        unit: "m³/h",
        digits: 1
      },
      {
        metric: "outPress",
        label: "压力",
        x: 532,
        y: 155,
        width: 100,
        unit: "MPa",
        digits: 3
      },
      {
        metric: "waterLevel",
        label: "水位",
        x: 550,
        y: 390,
        width: 100,
        unit: "m",
        digits: 2
      }
    ],
    statuses: [
      { aux: 2, label: "2", x: 189, y: 135 },
      { aux: 1, label: "1", x: 442, y: 185 }
    ]
  },
  specialPressCell3: {
    image: cellSpecial7,
    width: 717,
    height: 485,
    readings: [
      {
        metric: "outInstantFlow",
        label: "流量",
        x: 532,
        y: 130,
        width: 100,
        unit: "m³/h",
        digits: 1
      },
      {
        metric: "outPress",
        label: "压力",
        x: 532,
        y: 155,
        width: 100,
        unit: "MPa",
        digits: 3
      },
      {
        metric: "waterLevel",
        label: "水位",
        x: 550,
        y: 390,
        width: 100,
        unit: "m",
        digits: 2
      }
    ],
    statuses: [
      { aux: 2, label: "2", x: 203, y: 139 },
      { aux: 1, label: "1", x: 428, y: 189 }
    ]
  }
};
export function cellLayout(extendAttr: string | undefined): CellLayout {
  return (extendAttr && CELL_LAYOUTS[extendAttr]) || CELL_LAYOUTS.cell;
}
export const PRESS_POINT_IMAGE = pressPointBase;
export const BIG_USER_IMAGE = bigUserBase;
