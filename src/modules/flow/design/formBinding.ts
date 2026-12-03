import type { BpmFormBinding } from "@/api/bpmDesign";
export interface NodeFormView {
  nodeId: string;
  nodeName: string;
  legacyUrl: string | null;
  formId: string | null;
  renderer: "schema" | "legacy" | "none";
}
function pathOf(url: string | null | undefined): string | null {
  if (!url) return null;
  const s = String(url).trim();
  if (!s) return null;
  const q = s.indexOf("?");
  const p = q >= 0 ? s.slice(0, q) : s;
  return p.startsWith("/") ? p : `/${p}`;
}
export function joinNodeForms(
  bindings: BpmFormBinding[] | null | undefined,
  formIds: string[] | null | undefined
): Map<string, NodeFormView> {
  const known = new Set(
    (formIds ?? []).map(s => String(s).trim()).filter(Boolean)
  );
  const out = new Map<string, NodeFormView>();
  for (const b of bindings ?? []) {
    const nodeId = String(b?.nodeId ?? "").trim();
    if (!nodeId) continue;
    const formType = b?.formType == null ? "" : String(b.formType).trim();
    const legacyUrl =
      b?.legacyUrl ?? b?.handleFormUrl ?? b?.startFormUrl ?? null;
    const explicitlyNone = formType === "-1";
    let formId: string | null =
      !explicitlyNone && formType && known.has(formType) ? formType : null;
    if (!formId && legacyUrl) {
      const p = pathOf(legacyUrl);
      const last = p?.split("/").filter(Boolean).pop();
      if (last && known.has(last)) formId = last;
    }
    const renderer: NodeFormView["renderer"] = formId
      ? "schema"
      : explicitlyNone || (!legacyUrl && !formType)
        ? "none"
        : "legacy";
    out.set(nodeId, {
      nodeId,
      nodeName: String(b?.nodeName ?? "").trim(),
      legacyUrl: legacyUrl ? String(legacyUrl) : null,
      formId,
      renderer
    });
  }
  return out;
}
export function rendererLabel(v: NodeFormView | undefined): string {
  if (!v) return "该节点未配置业务表单";
  switch (v.renderer) {
    case "schema":
      return `可用新表单渲染器（${v.formId}）`;
    case "legacy":
      return "仅业务表单可用（新表单未覆盖）";
    default:
      return "该节点无业务表单";
  }
}
