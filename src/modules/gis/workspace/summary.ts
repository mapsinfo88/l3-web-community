import type { RawPipeProperties, RawPointProperties } from "@/api/gis";
import type { DeviceFeatureProperties } from "@/shared/gis/layers/devicePoints";
import {
  readCover,
  readElevation,
  toNumber
} from "@/shared/gis/analysis/section";
import { CLEARANCE_LIMITS } from "@/shared/gis/analysis/measure";
export type ElementKind = "管段" | "管点" | "监测设备";
export interface SummaryField {
  label: string;
  value: string;
}
export interface Badge {
  text: string;
  level: "warn" | "muted";
}
export interface ElementSummary {
  kind: ElementKind;
  headline: string;
  fields: SummaryField[];
  badges: Badge[];
  hasSection: boolean;
}
function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}
export function diameterOf(value: unknown): number | null {
  const direct = toNumber(value);
  if (direct !== null) return direct;
  const raw = text(value);
  if (!raw) return null;
  const digits = raw.replace(/[^0-9.]/g, "");
  return digits === "" ? null : toNumber(digits);
}
function unknownDiameterBadge(diameter: number | null): Badge | null {
  return diameter === null
    ? {
        text: "管径未知：垂直净距只能用中心高程比，判不出管顶管底",
        level: "muted"
      }
    : null;
}
function coverBadges(
  startValue: unknown,
  endValue: unknown,
  labels: readonly [string, string] = ["起点", "终点"]
): Badge[] {
  const covers = [readCover(startValue), readCover(endValue)];
  const out: Badge[] = [];
  if (covers.every(measure => measure.state === "unknown")) {
    out.push({ text: "两端埋深未采集（库存 0，不当 0 米读）", level: "warn" });
  } else {
    covers.forEach((measure, index) => {
      if (measure.state === "unknown") {
        out.push({ text: `${labels[index]}埋深未采集`, level: "muted" });
      }
      if (measure.state === "suspect") {
        out.push({
          text: `${labels[index]}埋深 ${measure.value} m 超出可信区间，不参与判定`,
          level: "warn"
        });
      }
    });
  }
  return out;
}
function elevationBadges(startValue: unknown, endValue: unknown): Badge[] {
  const values = [readElevation(startValue), readElevation(endValue)];
  const out: Badge[] = [];
  if (values.every(measure => measure.state === "unknown")) {
    out.push({ text: "两端高程未采集：画不出纵断面", level: "warn" });
  }
  values.forEach((measure, index) => {
    if (measure.state === "suspect") {
      out.push({
        text: `${index === 0 ? "起点" : "终点"}高程 ${measure.value} m 疑似单位录入错误，不参与坐标量程`,
        level: "warn"
      });
    }
  });
  return out;
}
export function summarizePipe(props: RawPipeProperties): ElementSummary {
  const diameter = diameterOf(props.D_S);
  const material = text(props.MATERIAL);
  const length = toNumber(props.LLENGTH);
  const road = text(props.ROAD);
  const parts = [
    diameter === null ? "DN 未知" : `DN${diameter}`,
    material ?? "材质未知",
    length === null ? "管长未知" : `${length.toFixed(2)} m`,
    road ?? "道路未知"
  ];
  const diameterBadge = unknownDiameterBadge(diameter);
  const lengthBadge: Badge[] =
    length === null
      ? [{ text: "管长缺采：断面横轴退化成等距示意", level: "muted" }]
      : [];
  const badges: Badge[] = [
    ...coverBadges(props.S_DEEP, props.E_DEEP),
    ...elevationBadges(props.S_H, props.E_H),
    ...lengthBadge,
    ...(diameterBadge ? [diameterBadge] : [])
  ];
  return {
    kind: "管段",
    headline: parts.join(" · "),
    fields: [
      { label: "OBJECTID", value: String(props.OBJECTID ?? "—") },
      {
        label: "起止点",
        value: `${text(props.S_POINT) ?? "—"} → ${text(props.E_POINT) ?? "—"}`
      },
      { label: "状态", value: text(props.STATUS) ?? "未知" }
    ],
    badges,
    hasSection: true
  };
}
export function summarizePoint(props: RawPointProperties): ElementSummary {
  const category = text(props.SCODE);
  const feature = text(props.FEATURE);
  const pno = text(props.PNO);
  const spec = text(props.SPEC);
  const road = text(props.ROAD);
  const parts = [
    category ?? "管点",
    feature ?? "类型未知",
    pno ?? "无编号",
    spec ?? "规格未知",
    road ?? "道路未知"
  ];
  const deep = toNumber(props.DEEP);
  const onoff = text(props.ONOFF);
  const badges: Badge[] = [];
  if (category === "阀门" && onoff === null) {
    badges.push({ text: "开关状态未知（库里无值，不是关闭）", level: "warn" });
  }
  if (deep === null || deep === 0) {
    badges.push({ text: "埋深未采集", level: "muted" });
  } else if (deep !== null && deep < CLEARANCE_LIMITS.depthM) {
    badges.push({
      text: `埋深 ${deep} m 小于最小埋深 ${CLEARANCE_LIMITS.depthM} m（老 config 阈值）`,
      level: "warn"
    });
  }
  return {
    kind: "管点",
    headline: parts.join(" · "),
    fields: [
      { label: "OBJECTID", value: String(props.OBJECTID ?? "—") },
      { label: "开关", value: onoff ?? "状态未知" },
      { label: "材质", value: text(props.MATERIAL) ?? "未知" }
    ],
    badges,
    hasSection: false
  };
}
export function summarizeDevice(
  props: DeviceFeatureProperties
): ElementSummary {
  const name = text(props.deviceName);
  const type = text(props.deviceType);
  const code = text(props.code);
  return {
    kind: "监测设备",
    headline: [type ?? "设备", name ?? "无名", code ?? "无编号"].join(" · "),
    fields: [
      { label: "编号", value: code ?? "—" },
      { label: "名称", value: name ?? "—" },
      { label: "所属", value: text(props.parentcode) ?? "未知" }
    ],
    badges: [
      { text: "实时读数不在本页：在线监测页按同一编号查看", level: "muted" },
      {
        text: "坐标取自设备台账，未与管网做同源性核验：用于定位到附近，不作为开挖依据",
        level: "warn"
      }
    ],
    hasSection: false
  };
}
export function summarizeSelected(
  feature: {
    geometry: {
      type: string;
    };
    properties: unknown;
  } | null,
  layerId?: string | null
): ElementSummary | null {
  if (!feature) return null;
  if (layerId === "devices")
    return summarizeDevice(feature.properties as DeviceFeatureProperties);
  return feature.geometry.type === "LineString"
    ? summarizePipe(feature.properties as RawPipeProperties)
    : summarizePoint(feature.properties as RawPointProperties);
}
const SECTION_KEYS = ["S_DEEP", "E_DEEP", "S_H", "E_H"];
export interface RawRow {
  key: string;
  value: string;
  note: string | null;
}
export function rawRows<T extends object>(
  props: T,
  order: readonly string[]
): RawRow[] {
  const record = props as Record<string, unknown>;
  const rest = Object.keys(record).filter(key => !order.includes(key));
  return [...order, ...rest].map(key => {
    const value = record[key];
    if (value === null || value === undefined || value === "") {
      return {
        key,
        value: key === "ONOFF" ? "状态未知" : "—",
        note: null
      };
    }
    if (SECTION_KEYS.includes(key) && Number(value) === 0) {
      return { key, value: String(value), note: "未采集" };
    }
    return { key, value: String(value), note: null };
  });
}
