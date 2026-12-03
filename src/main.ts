import "@/shared/topbar/topbar.scss";
import App from "./App.vue";
import router, { bootstrapRoutes } from "./router";
import { setupStore } from "@/store";
import { getPlatformConfig } from "./config";
import { MotionPlugin } from "@vueuse/motion";
import { createApp, type Directive } from "vue";
import { useElementPlus } from "@/plugins/elementPlus";
import { injectResponsiveStorage } from "@/utils/responsive";
import { startSessionWatch } from "@/utils/sessionWatch";
import Table from "@pureadmin/table";
import "./style/reset.scss";
import "./style/index.scss";
import "./shared/workbench/styles.scss";
import "./style/tailwind.css";
import "element-plus/dist/index.css";
import "./assets/iconfont/iconfont.js";
import "./assets/iconfont/iconfont.css";
const app = createApp(App);
import * as directives from "@/directives";
Object.keys(directives).forEach(key => {
  app.directive(
    key,
    (
      directives as {
        [key: string]: Directive;
      }
    )[key]
  );
});
import {
  IconifyIconOffline,
  IconifyIconOnline,
  FontIcon
} from "./components/ReIcon";
app.component("IconifyIconOffline", IconifyIconOffline);
app.component("IconifyIconOnline", IconifyIconOnline);
app.component("FontIcon", FontIcon);
import { Auth } from "@/components/ReAuth";
import { Perms } from "@/components/RePerms";
app.component("Auth", Auth);
app.component("Perms", Perms);
import "tippy.js/dist/tippy.css";
import "tippy.js/themes/light.css";
import VueTippy from "vue-tippy";
app.use(VueTippy);
getPlatformConfig(app).then(async config => {
  setupStore(app);
  await bootstrapRoutes();
  app.use(router);
  await router.isReady();
  startSessionWatch();
  injectResponsiveStorage(app, config);
  app.use(MotionPlugin).use(useElementPlus).use(Table);
  app.mount("#app");
});
