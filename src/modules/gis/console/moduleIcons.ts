const MODULE_ICONS: Record<string, string> = {
  "/portal":
    `<path d="M11.6 5.4 5.4 12l6.2 6.6"/>` +
    `<path d="M5.8 12h8.8a4.2 4.2 0 0 1 4.2 4.2v1.4" opacity="0.72"/>`,
  "/gis":
    `<path d="M12 3.6 20.4 9.4l-3.2 10H6.8L3.6 9.4Z" opacity="0.55"/>` +
    `<path d="m8.6 14.4 2.8-4.2 3 2.6 2-2.8" stroke-width="1.3"/>`,
  "/monitor":
    `<path d="M4 13.4 9 8.6l3.4 3.2L20 5.4" />` +
    `<path d="M4.6 18.6h14.8" opacity="0.6"/>`,
  "/dispatch":
    `<rect x="4.2" y="5.4" width="15.6" height="10.4" rx="1.6" opacity="0.85"/>` +
    `<path d="M9.4 18.6h5.2M12 15.8v2.8"/>`,
  "/routing":
    `<path d="M5.4 18.4c0-6.6 4.6-6.2 6.8-8.4 1.8-1.8 1.2-4.6 6-4.6" opacity="0.9"/>` +
    `<circle cx="5.4" cy="18.4" r="1.7"/>`,
  "/leak": `<path d="M12 4.2c3.2 4 5.4 6.8 5.4 9.6a5.4 5.4 0 0 1-10.8 0c0-2.8 2.2-5.6 5.4-9.6Z" opacity="0.85"/>`,
  "/equip":
    `<rect x="5" y="6.4" width="14" height="8.8" rx="1.6"/>` +
    `<path d="M8.4 18.4h7.2M12 15.2v3.2" opacity="0.7"/>`,
  "/kpi":
    `<path d="M5.4 18.6V10M10.8 18.6V6.4M16.2 18.6v-6M20 18.6H4"/>` +
    `<path d="M5.4 10l5.4-3.6 5.4 3" opacity="0.55"/>`,
  "/flow":
    `<circle cx="7" cy="7" r="2.4"/>` +
    `<circle cx="16.6" cy="7" r="2.4" opacity="0.6"/>` +
    `<path d="M7 9.4v4.2a3 3 0 0 0 3 3h7.6" opacity="0.85"/>`,
  "/system":
    `<circle cx="12" cy="12" r="2.6"/>` +
    `<path d="M12 4.8v2.4M12 16.8v2.4M4.8 12h2.4M16.8 12h2.4M6.9 6.9l1.7 1.7M15.4 15.4l1.7 1.7M17.1 6.9l-1.7 1.7M8.6 15.4l-1.7 1.7" opacity="0.8"/>`
};
const FALLBACK_MODULE_ICON =
  `<rect x="5" y="5" width="14" height="14" rx="2.4" opacity="0.65"/>` +
  `<path d="M9 12h6" />`;
export function moduleIcon(path: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" ` +
    `fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" ` +
    `stroke-linecap="round" aria-hidden="true">${MODULE_ICONS[path] ?? FALLBACK_MODULE_ICON}</svg>`
  );
}
