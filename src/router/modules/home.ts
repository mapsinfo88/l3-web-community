const Layout = () => import("@/layout/index.vue");
export default {
  path: "/",
  name: "Home",
  component: Layout,
  redirect: "/portal",
  meta: {
    icon: "ep/home-filled",
    title: "总览",
    rank: 0,
    showLink: false
  }
} satisfies RouteConfigsTable;
