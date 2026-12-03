import { reactive } from "vue";
import { isFailure } from "@/api/adapters/envelope";
import { authMenuList, type AuthMenuNode } from "@/api/portal";
import {
  filterManifestBySubpages,
  filterManifestByTops,
  type MenuAccessReport,
  type SubpageAccessReport
} from "./access";
import { getMenuManifest, type MenuNode } from "./manifest";
export type MenuSource = "backend" | "manifest";
export interface MenuNotice {
  visible: boolean;
  level: "warning" | "info";
  text: string;
  fellBack: boolean;
}
export const menuNotice = reactive<MenuNotice>({
  visible: false,
  level: "warning",
  text: "",
  fellBack: false
});
export interface MenuLoadResult {
  manifest: MenuNode[];
  source: MenuSource;
  reason: string;
  report?: MenuAccessReport;
  subpageReport?: SubpageAccessReport;
}
function notice(level: MenuNotice["level"], text: string, fellBack: boolean) {
  menuNotice.visible = true;
  menuNotice.level = level;
  menuNotice.text = text;
  menuNotice.fellBack = fellBack;
}
const clearNotice = () => {
  menuNotice.visible = false;
  menuNotice.text = "";
  menuNotice.fellBack = false;
};
const backendTopNames = (tops: AuthMenuNode[]): string =>
  tops.map(node => String(node?.name ?? node?.menuId ?? "")).join("、");
export async function loadMenuTopology(): Promise<MenuLoadResult> {
  const full = getMenuManifest();
  let tops: AuthMenuNode[] = [];
  try {
    const outcome = await authMenuList();
    if (isFailure(outcome)) {
      notice(
        "warning",
        `菜单服务暂时不可用（${outcome.message}），已显示全部模块；` +
          "当前菜单不代表授权结果。",
        true
      );
      return { manifest: full, source: "manifest", reason: outcome.message };
    }
    tops = outcome.data;
  } catch (error) {
    const message = (error as Error)?.message ?? "未知异常";
    notice(
      "warning",
      `菜单服务暂时不可用（${message}），已显示全部模块。`,
      true
    );
    return { manifest: full, source: "manifest", reason: message };
  }
  if (!tops.length) {
    notice("warning", "当前账号还没有分配菜单，暂时显示全部模块。", true);
    return {
      manifest: full,
      source: "manifest",
      reason: "空菜单树"
    };
  }
  const { manifest: topManifest, report } = filterManifestByTops(full, tops);
  const { manifest, report: subpageReport } = filterManifestBySubpages(
    topManifest,
    tops
  );
  if (!report.matched.length) {
    notice(
      "warning",
      `当前账号的授权（${backendTopNames(tops)}）与系统模块不匹配，` +
        "已隐藏业务模块，只保留总览；请联系管理员确认授权。",
      false
    );
  } else {
    clearNotice();
  }
  if (subpageReport.hidden.length) {
    console.info("[menu] 子页门禁隐藏：", subpageReport.hidden);
  }
  return { manifest, source: "backend", reason: "", report, subpageReport };
}
