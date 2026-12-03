export const FORBIDDEN_REALTIME_WORDS = [
  "实时值",
  "当前值",
  "今日全部报警",
  "未处理数"
];
export interface MarkerIcon {
  path: string;
  color: string;
  label: string;
}
export const MARKER_ICON_DEFAULT: MarkerIcon = {
  path: "M8 2.4a5.6 5.6 0 1 0 0 11.2A5.6 5.6 0 0 0 8 2.4Z M8 6.6v3.2 M8 11.6h.01",
  color: "var(--ov-tx2)",
  label: "设备"
};
export const MARKER_ICONS: Record<string, MarkerIcon> = {
  水厂: {
    path: "M8 1.8C8 1.8 3.2 7.2 3.2 9.9a4.8 4.8 0 0 0 9.6 0C12.8 7.2 8 1.8 8 1.8Z",
    color: "var(--ov-cy)",
    label: "水厂"
  },
  加压站: {
    path: "M2.2 5.4h6.3v6.2H2.2z M8.5 7.3l4.5-2.2v7.4L8.5 10.3z",
    color: "var(--ov-bl)",
    label: "加压站"
  },
  监测点: {
    path: "M8 2.2a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8 2.2Z M8 8l3-2 M8 8h.01",
    color: "var(--ov-pu)",
    label: "监测点"
  },
  水源井: {
    path: "M2.8 6.2h10.4 M4.2 6.2v6.2a3.8 3.8 0 0 0 7.6 0V6.2 M8 2.4v3.8 M5.6 3.4h4.8",
    color: "var(--ov-gn)",
    label: "水源井"
  },
  压力: {
    path: "M8 2.2a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8 2.2Z M8 8l3-2 M8 8h.01",
    color: "var(--ov-pu)",
    label: "压力"
  },
  流量: {
    path: "M2 8h9.4 M8.4 4.6 12 8l-3.6 3.4",
    color: "var(--ov-gn)",
    label: "流量"
  },
  水位: {
    path: "M3.6 3.2h8.8v10H3.6z M3.6 8.2h8.8 M6 5.6h4",
    color: "var(--ov-bl)",
    label: "水位"
  },
  液位: {
    path: "M3.6 3.2h8.8v10H3.6z M3.6 8.2h8.8 M6 5.6h4",
    color: "var(--ov-bl)",
    label: "液位"
  },
  水质: {
    path: "M6.2 2.2h3.6 M7.1 2.2v4.6L3.8 13h8.4L9 6.8V2.2 M5.4 10h5.2",
    color: "var(--ov-am)",
    label: "水质"
  }
};
const LEGACY_MARKERS: Record<string, string> = {
  水厂: "waterWork",
  水源井: "well",
  监测点: "pressPoint",
  加压站: "station",
  大用户: "bigUser"
};
export function markerFor(type: string): string | null {
  const text = (type ?? "").trim();
  if (!text) return null;
  let file = LEGACY_MARKERS[text];
  if (!file) {
    for (const [name, candidate] of Object.entries(LEGACY_MARKERS)) {
      if (text.includes(name)) {
        file = candidate;
        break;
      }
    }
  }
  if (!file) {
    if (text.includes("水站")) file = "waterWork";
    else if (text.includes("测压")) file = "pressPoint";
    else if (text.includes("加压")) file = "station";
  }
  if (!file) return null;
  const base = import.meta.env.BASE_URL || "/";
  return `${base}gis/markers/${file}.png`;
}
export function iconFor(key: string): MarkerIcon {
  const text = (key ?? "").trim();
  if (!text) return MARKER_ICON_DEFAULT;
  if (MARKER_ICONS[text]) return MARKER_ICONS[text];
  for (const [name, icon] of Object.entries(MARKER_ICONS)) {
    if (text.includes(name)) return icon;
  }
  if (text.includes("水厂") || text.includes("水站"))
    return MARKER_ICONS["水厂"];
  if (text.includes("加压")) return MARKER_ICONS["加压站"];
  if (text.includes("测压") || text.includes("监测"))
    return MARKER_ICONS["监测点"];
  return MARKER_ICON_DEFAULT;
}
