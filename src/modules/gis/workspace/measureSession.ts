import type { AnyFeature } from "@/shared/gis/layers/layerData";
import { featureCoordinates } from "@/shared/gis/layers/layerData";
import type { RawPipeProperties, RawPointProperties } from "@/api/gis";
import {
  CLEARANCE_LIMITS,
  clearanceBetween,
  depthReading,
  depthReadings,
  polygonAreaM2,
  polylineLengthMeters,
  type ClearanceResult,
  type Position
} from "@/shared/gis/analysis/measure";
import type { MeasureKind } from "./modes";
import { diameterOf } from "./summary";
export interface MeasureSubject {
  readonly id: string;
  readonly kind: "管段" | "管点";
  readonly label: string;
  readonly line: readonly Position[];
  readonly elevations: readonly [unknown, unknown];
  readonly covers: readonly [unknown, unknown];
  readonly diameterMm: number | null;
}
export interface MeasureSession {
  readonly kind: MeasureKind;
  readonly vertices: readonly Position[];
  readonly subjects: readonly MeasureSubject[];
  readonly finished: boolean;
}
export function startSession(kind: MeasureKind): MeasureSession {
  return { kind, vertices: [], subjects: [], finished: false };
}
const MAX_VERTICES = 60;
export function addVertex(
  session: MeasureSession,
  position: Position
): MeasureSession {
  if (session.finished || session.vertices.length >= MAX_VERTICES)
    return session;
  return { ...session, vertices: [...session.vertices, position] };
}
export function finishSession(session: MeasureSession): MeasureSession {
  const enough =
    session.kind === "area"
      ? session.vertices.length >= 3
      : session.vertices.length >= 2;
  return enough ? { ...session, finished: true } : session;
}
export function pickSubject(
  session: MeasureSession,
  subject: MeasureSubject
): MeasureSession {
  if (session.kind === "depth") {
    return { ...session, subjects: [subject], finished: true };
  }
  if (session.kind !== "clearance") return session;
  return session.subjects.length >= 2
    ? { ...session, subjects: [subject], finished: false }
    : {
        ...session,
        subjects: [...session.subjects, subject],
        finished: session.subjects.length + 1 >= 2
      };
}
export function waitingFor(session: MeasureSession): string | null {
  switch (session.kind) {
    case "distance":
      return session.finished
        ? null
        : session.vertices.length < 2
          ? "在图上点第 1 个点（双击结束）"
          : "继续加点或双击结束";
    case "area":
      return session.finished
        ? null
        : session.vertices.length < 3
          ? `至少 3 个点围面（已 ${session.vertices.length} 个）`
          : "继续加顶点或双击闭合";
    case "clearance":
      return session.subjects.length === 0
        ? "点第 1 根管子"
        : session.subjects.length === 1
          ? `已选 ${session.subjects[0].label}，再点第 2 根`
          : null;
    case "depth":
      return session.subjects.length ? null : "点一根管子或一个管点";
  }
}
export interface ReadoutLine {
  readonly label: string;
  readonly value: string;
  readonly level: "ok" | "warn" | "muted";
}
export interface MeasureReadout {
  readonly title: string;
  readonly lines: readonly ReadoutLine[];
  readonly note: string;
  readonly pending: string | null;
}
function meters(value: number): string {
  return `${value.toFixed(value >= 100 ? 1 : 2)} m`;
}
function areaText(value: number): string {
  return value >= 1000000
    ? `${(value / 1000000).toFixed(3)} km²`
    : `${value.toFixed(1)} ㎡`;
}
const TITLES: Record<MeasureKind, string> = {
  distance: "距离量测",
  area: "面积量测",
  clearance: "垂直净距判定",
  depth: "埋深读数"
};
function line(
  label: string,
  value: number | null,
  format: (input: number) => string = meters,
  warn = false
): ReadoutLine {
  return value === null
    ? { label, value: "算不出", level: "muted" }
    : { label, value: format(value), level: warn ? "warn" : "ok" };
}
function clearanceLines(result: ClearanceResult): ReadoutLine[] {
  const breached = (label: string) =>
    result.breaches.some(breach => breach.startsWith(label));
  return [
    {
      label: "最小水平净距",
      value:
        result.horizontalM === null ? "算不出" : meters(result.horizontalM),
      level:
        result.horizontalM === null
          ? "muted"
          : breached("水平净距")
            ? "warn"
            : "ok"
    },
    {
      label: "垂直净距",
      value:
        result.verdict === "out-of-window"
          ? `窗口外不判（> ${CLEARANCE_LIMITS.searchWindowM} m）`
          : result.verticalM === null
            ? "算不出"
            : meters(result.verticalM),
      level:
        result.verticalM === null
          ? "muted"
          : breached("垂直净距")
            ? "warn"
            : "ok"
    },
    line("中心高程差", result.centerDeltaM),
    line("中心埋深差", result.depthDeltaM, meters, breached("中心埋深差"))
  ];
}
function clearanceNote(result: ClearanceResult): string {
  if (result.verdict === "out-of-window") {
    return `水平净距超出 ${CLEARANCE_LIMITS.searchWindowM} m 候选窗口，按老 config（horDistanceForVer）不判垂直净距——全网络两两配对凑出来的数没有意义。`;
  }
  if (result.verdict === "missing-elevation") {
    return "两端高程或管径缺采，管顶管底推不出来，只能给水平净距与中心高程差。";
  }
  if (result.verdict === "no-geometry") {
    return "选中要素的几何不足两个点，连水平距离都算不出。";
  }
  return `限值取自老 config：水平 ${CLEARANCE_LIMITS.horizontalM} m、垂直 ${CLEARANCE_LIMITS.verticalM} m、埋深差 ${CLEARANCE_LIMITS.depthM} m。相交或上下叠合时垂直净距为负，照实报不夹 0。`;
}
export function readoutOf(
  session: MeasureSession | null
): MeasureReadout | null {
  if (!session) return null;
  const pending = waitingFor(session);
  const title = TITLES[session.kind];
  if (session.kind === "distance") {
    const total = polylineLengthMeters(session.vertices);
    return {
      title,
      lines: [
        {
          label: "顶点数",
          value: String(session.vertices.length),
          level: "ok"
        },
        {
          label: "折线长",
          value: session.vertices.length < 2 ? "至少 2 个点" : meters(total),
          level: session.vertices.length < 2 ? "muted" : "ok"
        }
      ],
      note: "逐段大球面距离累加（haversine），沿管线走向量出来的长度不等于水平投影面积。",
      pending
    };
  }
  if (session.kind === "area") {
    const area = polygonAreaM2(session.vertices);
    return {
      title,
      lines: [
        {
          label: "顶点数",
          value: String(session.vertices.length),
          level: "ok"
        },
        {
          label: "面积",
          value: area === null ? "至少 3 个点" : areaText(area),
          level: area === null ? "muted" : "ok"
        },
        {
          label: "周长",
          value:
            session.vertices.length < 3
              ? "至少 3 个点"
              : meters(
                  polylineLengthMeters([
                    ...session.vertices,
                    session.vertices[0]
                  ])
                ),
          level: session.vertices.length < 3 ? "muted" : "ok"
        }
      ],
      note: "局部平面鞋带公式（等距圆柱近似），面积是近似值；自交多边形不检查，围的时候别交叉。",
      pending
    };
  }
  if (session.kind === "clearance") {
    if (session.subjects.length < 2) {
      return {
        title,
        lines: session.subjects.map(subject => ({
          label: "已选",
          value: subject.label,
          level: "ok"
        })),
        note: "两根管子都选中后才判净距；第三根一点就换成新的一对。",
        pending
      };
    }
    const [first, second] = session.subjects;
    const result = clearanceBetween(first, second);
    return {
      title: `${title}（${first.label} ↔ ${second.label}）`,
      lines: clearanceLines(result),
      note: clearanceNote(result),
      pending
    };
  }
  const subject = session.subjects[0];
  if (!subject) {
    return {
      title,
      lines: [],
      note: "埋深取管顶埋深（老 initMapCross.js 口径），中心埋深 = 管顶埋深 + 半径。",
      pending
    };
  }
  const lines: ReadoutLine[] = [];
  if (subject.kind === "管段") {
    for (const reading of depthReadings(subject.covers, subject.diameterMm)) {
      lines.push({
        label: `${reading.label}管顶埋深`,
        value: reading.coverM === null ? "未采集" : meters(reading.coverM),
        level:
          reading.coverM === null ? "muted" : reading.tooShallow ? "warn" : "ok"
      });
      lines.push({
        label: `${reading.label}中心埋深`,
        value:
          reading.centerCoverM === null
            ? subject.diameterMm === null
              ? "缺管径，推不出"
              : "未采集"
            : meters(reading.centerCoverM),
        level: reading.centerCoverM === null ? "muted" : "ok"
      });
    }
  } else {
    const reading = depthReading(subject.covers[0], subject.diameterMm, "管点");
    lines.push({
      label: "管点埋深",
      value: reading.coverM === null ? "未采集" : meters(reading.coverM),
      level:
        reading.coverM === null ? "muted" : reading.tooShallow ? "warn" : "ok"
    });
  }
  return {
    title: `${title}（${subject.label}）`,
    lines,
    note: `最小埋深 ${CLEARANCE_LIMITS.depthM} m（老 config depthDistance）；库里存 0 一律按未采集读，不当"埋深 0 米"。`,
    pending
  };
}
export function sessionFeatures(session: MeasureSession | null): unknown[] {
  if (!session) return [];
  const features: unknown[] = [];
  if (session.kind === "distance" && session.vertices.length >= 2) {
    features.push({
      type: "Feature",
      properties: { role: "path" },
      geometry: { type: "LineString", coordinates: session.vertices }
    });
  }
  if (session.kind === "area" && session.vertices.length >= 2) {
    const ring =
      session.vertices.length >= 3
        ? [...session.vertices, session.vertices[0]]
        : session.vertices;
    features.push({
      type: "Feature",
      properties: { role: "path" },
      geometry: { type: "LineString", coordinates: ring }
    });
  }
  for (const subject of session.subjects) {
    if (subject.line.length >= 2) {
      features.push({
        type: "Feature",
        properties: { role: "subject" },
        geometry: { type: "LineString", coordinates: subject.line }
      });
    } else {
      features.push({
        type: "Feature",
        properties: { role: "subject" },
        geometry: { type: "Point", coordinates: subject.line[0] ?? [0, 0] }
      });
    }
  }
  session.vertices.forEach((position, index) => {
    features.push({
      type: "Feature",
      properties: { role: "vertex", index },
      geometry: { type: "Point", coordinates: position }
    });
  });
  return features;
}
export function subjectOf(feature: AnyFeature): MeasureSubject {
  const isPoint = feature.geometry.type === "Point";
  const line = featureCoordinates(feature);
  if (isPoint) {
    const props = feature.properties as RawPointProperties;
    const spec = props.SPEC;
    return {
      id: String(props.OBJECTID ?? "—"),
      kind: "管点",
      label: `管点 ${
        typeof props.PNO === "string" && props.PNO !== ""
          ? props.PNO
          : props.OBJECTID
      }`,
      line,
      elevations: [null, null],
      covers: [props.DEEP ?? null, null],
      diameterMm: diameterOf(spec)
    };
  }
  const props = feature.properties as RawPipeProperties;
  return {
    id: String(props.OBJECTID ?? "—"),
    kind: "管段",
    label: `管段 ${props.OBJECTID ?? "—"}`,
    line,
    elevations: [props.S_H ?? null, props.E_H ?? null],
    covers: [props.S_DEEP ?? null, props.E_DEEP ?? null],
    diameterMm: diameterOf(props.D_S)
  };
}
