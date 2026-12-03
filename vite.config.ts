import { getPluginsList } from "./build/plugins";
import { include, exclude } from "./build/optimize";
import { type UserConfigExport, type ConfigEnv, loadEnv } from "vite";
import { resolve } from "node:path";
import {
  root,
  alias,
  wrapperEnv,
  pathResolve,
  __APP_INFO__
} from "./build/utils";
export default ({ mode }: ConfigEnv): UserConfigExport => {
  const {
    VITE_CDN,
    VITE_PORT,
    VITE_COMPRESSION,
    VITE_PUBLIC_PATH,
    VITE_API_MODE,
    VITE_API_PREFIX,
    VITE_PROXY_TARGET,
    VITE_MOCK_TARGET,
    VITE_AUTH_TARGET,
    VITE_SYSTEM_TARGET,
    VITE_GIS_TARGET,
    VITE_MONITOR_TARGET
  } = wrapperEnv(loadEnv(mode, root));
  const apiPrefix = VITE_API_PREFIX || "/vdms";
  /**
   * 分析引擎的构建期注入（商业构建用）。
   *
   * `L3_GIS_ENGINE_PROVIDER` 指向一个私有 provider 模块（默认导出/具名导出
   * `getAnalysisEngine` / `registerAnalysisEngine` / `resetAnalysisEngine`），
   * 命中后把 `@/shared/gis/analysis/engineProvider` 整体换成它。
   *
   * 为什么走 alias 而不是运行期开关：社区产物里连 HTTP 实现的字节都不会有，
   * 也不给人留"运行期把引擎换掉"的口子。社区构建不设这个变量，
   * 走的就是 engineProvider.ts 里的 DemoAnalysisEngine。
   */
  const engineProviderOverride = process.env.L3_GIS_ENGINE_PROVIDER?.trim();
  const resolveAlias = engineProviderOverride
    ? {
        // 必须排在 "@" 之前：vite 按 alias 插入顺序取第一个命中的前缀
        "@/shared/gis/analysis/engineProvider": resolve(
          root,
          engineProviderOverride
        ),
        ...alias
      }
    : alias;
  const apiTarget =
    VITE_API_MODE === "mock" ? VITE_MOCK_TARGET : VITE_PROXY_TARGET;
  const DIRECT_PREFIXES: Array<[string | undefined, string[]]> = [
    [VITE_AUTH_TARGET, ["auth"]],
    [VITE_SYSTEM_TARGET, ["system"]],
    [VITE_GIS_TARGET, ["gis"]],
    [
      VITE_MONITOR_TARGET,
      ["monnitor", "device", "area", "areaRelate", "bigUser"]
    ]
  ];
  const prefixProxy: Record<
    string,
    {
      target: string;
      changeOrigin: boolean;
    }
  > = {};
  for (const [target, prefixes] of DIRECT_PREFIXES) {
    if (!target) continue;
    for (const prefix of prefixes) {
      prefixProxy[`${apiPrefix}/${prefix}`] = {
        target,
        changeOrigin: true
      };
    }
  }
  return {
    base: VITE_PUBLIC_PATH,
    root,
    resolve: {
      alias: resolveAlias
    },
    server: {
      port: VITE_PORT,
      host: "0.0.0.0",
      watch: { ignored: ["**/*.tmpdir/**"] },
      proxy: {
        ...prefixProxy,
        ...(apiTarget
          ? {
              [apiPrefix]: {
                target: apiTarget,
                changeOrigin: true
              }
            }
          : {})
      },
      warmup: {
        clientFiles: ["./index.html", "./src/{views,components}/*"]
      }
    },
    plugins: getPluginsList(VITE_CDN, VITE_COMPRESSION),
    optimizeDeps: {
      include,
      exclude
    },
    build: {
      target: "es2015",
      sourcemap: false,
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        input: {
          index: pathResolve("./index.html", import.meta.url)
        },
        output: {
          chunkFileNames: "static/js/[name]-[hash].js",
          entryFileNames: "static/js/[name]-[hash].js",
          assetFileNames: "static/[ext]/[name]-[hash].[ext]"
        }
      }
    },
    define: {
      __INTLIFY_PROD_DEVTOOLS__: false,
      __APP_INFO__: JSON.stringify(__APP_INFO__)
    }
  };
};
