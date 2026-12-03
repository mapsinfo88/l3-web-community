import { getSvgInfo } from "@pureadmin/utils";
import { addIcon } from "@iconify/vue/dist/offline";
import EpHomeFilled from "~icons/ep/home-filled?raw";
import RiSearchLine from "~icons/ri/search-line?raw";
import RiInformationLine from "~icons/ri/information-line?raw";
import RiDashboard3Line from "~icons/ri/dashboard-3-line?raw";
import RiMap2Line from "~icons/ri/map-2-line?raw";
import RiPulseLine from "~icons/ri/pulse-line?raw";
import RiRadarLine from "~icons/ri/radar-line?raw";
import RiRouteLine from "~icons/ri/route-line?raw";
import RiSearchEyeLine from "~icons/ri/search-eye-line?raw";
import RiToolsLine from "~icons/ri/tools-line?raw";
import RiBarChart2Line from "~icons/ri/bar-chart-2-line?raw";
import RiSettings3Line from "~icons/ri/settings-3-line?raw";
import RiFlowChart from "~icons/ri/flow-chart?raw";
import RiEqualizerLine from "~icons/ri/equalizer-line?raw";
const icons = [
  ["ep/home-filled", EpHomeFilled],
  ["ri/search-line", RiSearchLine],
  ["ri/information-line", RiInformationLine],
  ["ri/dashboard-3-line", RiDashboard3Line],
  ["ri/map-2-line", RiMap2Line],
  ["ri/pulse-line", RiPulseLine],
  ["ri/radar-line", RiRadarLine],
  ["ri/route-line", RiRouteLine],
  ["ri/search-eye-line", RiSearchEyeLine],
  ["ri/tools-line", RiToolsLine],
  ["ri/bar-chart-2-line", RiBarChart2Line],
  ["ri/settings-3-line", RiSettings3Line],
  ["ri/flow-chart", RiFlowChart],
  ["ri/equalizer-line", RiEqualizerLine]
];
icons.forEach(([name, icon]) => {
  addIcon(name as string, getSvgInfo(icon as string));
});
