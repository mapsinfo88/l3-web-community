import { getConfig } from "@/config";
import NProgress from "@/utils/progress";
import { buildHierarchyTree } from "@/utils/tree";
import remainingRouter from "./modules/remaining";
import { useMultiTagsStoreHook } from "@/store/modules/multiTags";
import { usePermissionStoreHook } from "@/store/modules/permission";
import { isUrl, openLink, cloneDeep, isAllEmpty } from "@pureadmin/utils";
import {
  ascending,
  getTopMenu,
  initRouter,
  isOneOfArray,
  getHistoryMode,
  findRouteByPath,
  addPathMatch,
  handleAliveRoute,
  formatTwoStageRoutes,
  formatFlatteningRoutes
} from "./utils";
import {
  type Router,
  type RouteRecordRaw,
  type RouteComponent,
  createRouter
} from "vue-router";
import { getSession, hasToken, clearSession } from "@/utils/auth";
const modules: Record<string, any> = import.meta.glob(
  ["./modules/**/*.ts", "!./modules/**/remaining.ts"],
  {
    eager: true
  }
);
const routes = [];
Object.keys(modules).forEach(key => {
  routes.push(modules[key].default);
});
export const constantRoutes: Array<RouteRecordRaw> = formatTwoStageRoutes(
  formatFlatteningRoutes(buildHierarchyTree(ascending(routes.flat(Infinity))))
);
const initConstantRoutes: Array<RouteRecordRaw> = cloneDeep(constantRoutes);
export const constantMenus: Array<RouteComponent> = ascending(
  routes.flat(Infinity)
).concat(...remainingRouter);
export const remainingPaths = Object.keys(remainingRouter).map(v => {
  return remainingRouter[v].path;
});
export const router: Router = createRouter({
  history: getHistoryMode(import.meta.env.VITE_ROUTER_HISTORY),
  routes: constantRoutes.concat(...(remainingRouter as any)),
  strict: true,
  scrollBehavior(to, from, savedPosition) {
    return new Promise(resolve => {
      if (savedPosition) {
        return savedPosition;
      } else {
        if (from.meta.saveSrollTop) {
          const top: number =
            document.documentElement.scrollTop || document.body.scrollTop;
          resolve({ left: 0, top });
        }
      }
    });
  }
});
const loadedPaths = new Set<string>();
export function resetLoadedPaths() {
  loadedPaths.clear();
}
export function resetRouter() {
  router.clearRoutes();
  for (const route of initConstantRoutes.concat(...(remainingRouter as any))) {
    router.addRoute(route);
  }
  router.options.routes = formatTwoStageRoutes(
    formatFlatteningRoutes(buildHierarchyTree(ascending(routes.flat(Infinity))))
  );
  usePermissionStoreHook().clearAllCachePage();
  resetLoadedPaths();
}
const whiteList = ["/login"];
export async function bootstrapRoutes() {
  if (hasToken() && getSession()) {
    await initRouter();
    return;
  }
  addPathMatch();
}
function restoreFirstPaintTags(to: ToRouteType) {
  if (useMultiTagsStoreHook().getMultiTagsCache) return;
  const route = findRouteByPath(to.path, router.options.routes[0].children);
  getTopMenu(true);
  if (!route?.meta?.title) return;
  if (
    isAllEmpty(route.parentId) &&
    route.meta?.backstage &&
    route.children?.length
  ) {
    const { path, name, meta } = route.children[0];
    useMultiTagsStoreHook().handleTags("push", { path, name, meta });
  } else {
    const { path, name, meta } = route;
    useMultiTagsStoreHook().handleTags("push", { path, name, meta });
  }
}
router.beforeEach((to: ToRouteType, _from, next) => {
  if (to.meta?.noAuth) {
    next();
    return;
  }
  to.meta.loaded = loadedPaths.has(to.path);
  if (!to.meta.loaded) {
    NProgress.start();
  }
  if (to.meta?.keepAlive) {
    handleAliveRoute(to, "add");
    if (_from.name === undefined || _from.name === "Redirect") {
      handleAliveRoute(to);
    }
  }
  const userInfo = getSession();
  const externalLink = isUrl(to?.name as string);
  if (!externalLink) {
    to.matched.some(item => {
      if (!item.meta.title) return "";
      const Title = getConfig().Title;
      if (Title) document.title = `${item.meta.title} | ${Title}`;
      else document.title = item.meta.title as string;
    });
  }
  function toCorrectRoute() {
    whiteList.includes(to.fullPath) ? next(_from.fullPath) : next();
  }
  if (hasToken() && userInfo) {
    if (to.meta?.roles && !isOneOfArray(to.meta?.roles, userInfo?.roles)) {
      next({ path: "/error/403" });
    }
    if (_from?.name) {
      if (externalLink) {
        openLink(to?.name as string);
        NProgress.done();
      } else {
        toCorrectRoute();
      }
    } else {
      if (
        usePermissionStoreHook().wholeMenus.length === 0 &&
        to.path !== "/login"
      ) {
        initRouter().then(() => {
          restoreFirstPaintTags(to);
          if (isAllEmpty(to.name)) {
            next({
              path: to.path,
              query: to.query,
              hash: to.hash,
              replace: true
            });
          } else {
            toCorrectRoute();
          }
        });
      } else {
        if (_from.name === undefined && to.path !== "/login") {
          restoreFirstPaintTags(to);
        }
        toCorrectRoute();
      }
    }
  } else {
    if (to.path !== "/login") {
      if (whiteList.indexOf(to.path) !== -1) {
        next();
      } else {
        clearSession();
        next({ path: "/login" });
      }
    } else {
      next();
    }
  }
});
router.afterEach(to => {
  loadedPaths.add(to.path);
  NProgress.done();
});
export default router;
