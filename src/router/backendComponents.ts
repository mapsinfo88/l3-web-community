const modulesRoutes = import.meta.glob([
  "/src/views/**/*.{vue,tsx}",
  "/src/modules/**/*.vue",
  "!/src/modules/lowcode/mapping/**"
]);
export function backendComponentPaths(): string[] {
  return Object.keys(modulesRoutes);
}
export function resolveBackendComponent(component: unknown) {
  if (typeof component !== "string" || !component) return undefined;
  const key = backendComponentPaths().find(path => path.includes(component));
  return key ? modulesRoutes[key] : undefined;
}
