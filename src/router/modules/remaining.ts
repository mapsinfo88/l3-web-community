const Layout = () => import("@/layout/index.vue");
export default [
  {
    path: "/login",
    name: "Login",
    component: () => import("@/views/login/index.vue"),
    meta: {
      title: "登录",
      showLink: false
    }
  },
  {
    path: "/access-denied",
    name: "AccessDenied",
    component: () => import("@/views/error/403.vue"),
    meta: {
      title: "403",
      showLink: false
    }
  },
  {
    path: "/server-error",
    name: "ServerError",
    component: () => import("@/views/error/500.vue"),
    meta: {
      title: "500",
      showLink: false
    }
  },
  {
    path: "/ui-demo",
    name: "UiDemo",
    component: Layout,
    meta: {
      title: "统一 UI 示例",
      showLink: false,
      noAuth: true
    },
    children: [
      {
        path: "",
        name: "UiDemoPage",
        component: () => import("@/modules/portal/ui-demo/index.vue"),
        meta: { title: "统一 UI 示例", showLink: false, noAuth: true }
      }
    ]
  },
  ...(import.meta.env.VITE_ENABLE_MAPPING_CONSOLE === "true"
    ? [
        {
          path: "/form-preview",
          name: "FormPreview",
          component: Layout,
          meta: {
            title: "表单 Schema 预览",
            showLink: false,
            roles: ["operator", "admin"]
          },
          children: [
            {
              path: "",
              name: "FormPreviewPage",
              component: () =>
                import("@/modules/lowcode/form-preview/index.vue"),
              meta: {
                title: "表单 Schema 预览",
                showLink: false,
                roles: ["operator", "admin"]
              }
            }
          ]
        }
      ]
    : []),
  {
    path: "/redirect",
    component: Layout,
    meta: {
      title: "加载中...",
      showLink: false
    },
    children: [
      {
        path: "/redirect/:path(.*)",
        name: "Redirect",
        component: () => import("@/layout/redirect.vue")
      }
    ]
  }
] satisfies Array<RouteConfigsTable>;
