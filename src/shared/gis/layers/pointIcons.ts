import type { Map as LibreMap } from "maplibre-gl";
import {
  SCODE_CLASSES,
  VALVE_STATE_CLASSES,
  VALVE_STATE_UNKNOWN
} from "./classifyPaint";
export const POINT_ICON_PREFIX = "pt-";
export function pointIconName(scode: string): string {
  return `${POINT_ICON_PREFIX}${scode}`;
}
export function valveStateIconName(onoff: string): string {
  const label =
    onoff === "开启" || onoff === "关闭" || onoff === "故障" ? onoff : "未知";
  return `${POINT_ICON_PREFIX}阀门-${label}`;
}
type ShapeBuilder = (color: string) => string;
const SHAPES: Record<string, ShapeBuilder> = {
  节点: color =>
    `<circle cx="12" cy="12" r="7.5" fill="none" stroke="${color}" stroke-width="2.4"/>` +
    `<circle cx="12" cy="12" r="3" fill="${color}"/>`,
  水表: color =>
    `<rect x="0.4" y="9.2" width="5.2" height="5.6" rx="1.6" fill="${color}"/>` +
    `<rect x="18.4" y="9.2" width="5.2" height="5.6" rx="1.6" fill="${color}"/>` +
    `<circle cx="12" cy="12" r="7.6" fill="${color}"/>` +
    `<circle cx="12" cy="12" r="7.6" fill="none" stroke="#0b1020" stroke-width="1" opacity="0.32"/>` +
    `<rect x="7.2" y="8.4" width="9.6" height="4.9" rx="1.1" fill="#fff" opacity="0.95"/>` +
    `<rect x="8.6" y="9.5" width="1.4" height="2.7" rx="0.45" fill="#0b1020" opacity="0.7"/>` +
    `<rect x="11.3" y="9.5" width="1.4" height="2.7" rx="0.45" fill="#0b1020" opacity="0.7"/>` +
    `<rect x="14" y="9.5" width="1.4" height="2.7" rx="0.45" fill="#0b1020" opacity="0.7"/>` +
    `<circle cx="9.4" cy="16.4" r="1.5" fill="#0b1020" opacity="0.42"/>` +
    `<circle cx="14.6" cy="16.4" r="1.5" fill="#0b1020" opacity="0.42"/>`,
  阀门: color =>
    `<path d="M12 4V20" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M12 12 3.5 6 3.5 18Z" fill="${color}"/>` +
    `<path d="M12 12 20.5 6 20.5 18Z" fill="${color}"/>`,
  消防栓: color =>
    `<path d="M9 21V11c0-2.2 1.3-3.5 3-3.5s3 1.3 3 3.5v10Z" fill="${color}"/>` +
    `<rect x="7.5" y="11.5" width="2.2" height="4" rx="1" fill="${color}"/>` +
    `<rect x="14.3" y="11.5" width="2.2" height="4" rx="1" fill="${color}"/>` +
    `<rect x="8" y="5" width="8" height="3.6" rx="1.2" fill="${color}"/>` +
    `<rect x="10.3" y="2.4" width="3.4" height="3" rx="1" fill="${color}"/>`,
  排气阀: color =>
    `<path d="M4.5 17.5a7.5 7.5 0 0 1 15 0Z" fill="${color}"/>` +
    `<path d="M12 3.5v9M8.5 7 12 3.5 15.5 7" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  测压点: color =>
    `<circle cx="12" cy="12" r="7.5" fill="${color}"/>` +
    `<circle cx="12" cy="12" r="7.5" fill="none" stroke="#0b1020" stroke-width="1" opacity="0.4"/>` +
    `<path d="M12 12 16.5 8" stroke="#0b1020" stroke-width="1.8" stroke-linecap="round"/>`,
  用户: color =>
    `<circle cx="12" cy="8" r="3.2" fill="${color}"/>` +
    `<path d="M5.5 20a6.5 6.5 0 0 1 13 0Z" fill="${color}"/>`,
  其它管点: color =>
    `<rect x="6" y="6" width="12" height="12" rx="2.5" fill="${color}"/>` +
    `<circle cx="12" cy="12" r="2.4" fill="#0b1020" opacity="0.5"/>`
};
export function pointIconSvg(scode: string, color: string): string | null {
  const build = SHAPES[scode];
  if (!build) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">${build(color)}</svg>`;
}
export function pointIconScodes(): string[] {
  return Object.keys(SHAPES);
}
function svgToImageData(svg: string, size: number): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("无法创建 2D canvas 上下文"));
        return;
      }
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      resolve(ctx.getImageData(0, 0, size, size));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("SVG 图标加载失败"));
    };
    img.src = url;
  });
}
export async function registerPointIcons(map: LibreMap): Promise<void> {
  const renderSize = 48;
  const pixelRatio = 2;
  for (const cls of SCODE_CLASSES) {
    if (cls.key === "阀门") continue;
    const name = pointIconName(cls.key);
    if (map.hasImage(name)) continue;
    const svg = pointIconSvg(cls.key, cls.color);
    if (!svg) continue;
    try {
      const data = await svgToImageData(svg, renderSize);
      map.addImage(name, data, { pixelRatio });
    } catch {}
  }
  const valveStates: Array<{
    onoff: string;
    color: string;
  }> = [
    { onoff: "开启", color: VALVE_STATE_CLASSES[0].color },
    { onoff: "关闭", color: VALVE_STATE_CLASSES[1].color },
    { onoff: "故障", color: VALVE_STATE_CLASSES[2].color },
    { onoff: "", color: VALVE_STATE_UNKNOWN.color }
  ];
  for (const st of valveStates) {
    const name = valveStateIconName(st.onoff);
    if (map.hasImage(name)) continue;
    const svg = pointIconSvg("阀门", st.color);
    if (!svg) continue;
    try {
      const data = await svgToImageData(svg, renderSize);
      map.addImage(name, data, { pixelRatio });
    } catch {}
  }
}
