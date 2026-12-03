import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { transformSync } from "esbuild";
import { legacyFile } from "./verify-env.mjs";
const WS = path.resolve(import.meta.dirname, "..", "..");
function flag(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const LEGACY_REL = {
  xml: "src/src/main/webapp/static/js/mapJsAndCss/monitorConfig.xml",
  views: "src/src/main/webapp/WEB-INF/views/monitor",
  images: "src/src/main/webapp/static/images/monitor"
};
function legacyPath(rel) {
  try {
    return legacyFile(rel);
  } catch {
    return null;
  }
}
const CLI_LEGACY_XML = flag("legacy-xml", "");
const LEGACY_XML = CLI_LEGACY_XML || legacyPath(LEGACY_REL.xml);
const LEGACY_VIEWS = legacyPath(LEGACY_REL.views);
const LEGACY_IMAGES = legacyPath(LEGACY_REL.images);
const CONFIG_TS = path.join(
  WS,
  "l3-web/src/modules/monitor/config/processLayouts.ts"
);
const ASSETS_DIR = path.join(WS, "l3-web/src/assets/monitor");
const MODULE_DIR = path.join(WS, "l3-web/src/modules/monitor");
const MD = flag("md", "");
if (!LEGACY_XML || !fs.existsSync(LEGACY_XML)) {
  process.stdout.write(
    `[SKIP] 老配置不可达：${LEGACY_XML ?? "找不到老仓根（试过 L3_LEGACY_ROOT / 候选路径）"}\n` +
      "     没有老配置这份逐字段对照无从谈起。退出码 3 = SKIP（不是通过），\n" +
      "     ci-offline 会把它标成「跳过」而非「通过」，不再假绿。\n"
  );
  process.exit(3);
}
function parseXml(text) {
  const src = text.replace(/<!--[\s\S]*?-->/g, "");
  const tokenRe =
    /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*"[^"]*")*)\s*(\/?)\s*>/g;
  const decode = s =>
    s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"');
  const attrRe = /([\w.:-]+)\s*=\s*"([^"]*)"/g;
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let node = root;
  let m;
  while ((m = tokenRe.exec(src))) {
    const [, closing, tag, rawAttrs, selfClosed] = m;
    if (closing) {
      node = node.parent || root;
      continue;
    }
    const attrs = {};
    let a;
    attrRe.lastIndex = 0;
    while ((a = attrRe.exec(rawAttrs))) attrs[a[1]] = decode(a[2]);
    const el = { tag, attrs, children: [], parent: node };
    node.children.push(el);
    if (!selfClosed) node = el;
  }
  return root;
}
const xml = parseXml(fs.readFileSync(LEGACY_XML, "utf8"));
const DIAGRAM_CONTAINERS = new Set([
  "attibutes",
  "presspoints",
  "pumpRooms",
  "addChlorines",
  "pump",
  "addChlorine",
  "pressureStation",
  "jyz",
  "cell",
  "generalCell",
  "generalPressCell",
  "specialPressCell1",
  "specialPressCell2",
  "specialPressCell3",
  "pressPoint",
  "bigUser"
]);
const isFieldsNode = tag => /_Fields\d*$/.test(tag) || /^tab_/.test(tag);
const diagramRows = [];
const fieldsRows = [];
const containers = new Map();
function walk(node, trail) {
  const here = [...trail, node];
  if (node.tag === "attr") {
    const owner = node.parent;
    const work = here.find(n => n.tag === "work");
    const scope = work ? work.attrs.code : owner.attrs.code || owner.tag;
    const where = here
      .slice(1, -1)
      .filter(n => n.tag !== "attibutes" && n.tag !== "configs")
      .map(n => (n.attrs.code ? `${n.tag}@${n.attrs.code}` : n.tag))
      .join("/");
    const bucket = DIAGRAM_CONTAINERS.has(owner.tag) ? diagramRows : fieldsRows;
    (isFieldsNode(owner.tag) ? fieldsRows : bucket).push({
      scope,
      where,
      container: owner.tag,
      containerDesc: owner.attrs.desc || "",
      subCode: owner.attrs.code || "",
      attrs: node.attrs
    });
  }
  if (node.attrs.imgSrc) {
    const work = here.find(n => n.tag === "work");
    containers.set(node.tag + (work ? ":" + work.attrs.code : ""), {
      tag: node.tag,
      desc: node.attrs.desc || "",
      imgSrc: node.attrs.imgSrc,
      work: work ? work.attrs.code : null
    });
  }
  for (const c of node.children) walk(c, here);
}
for (const c of xml.children) walk(c, []);
const tsSource = fs.readFileSync(CONFIG_TS, "utf8");
const importRe =
  /^import\s+(\w+)\s+from\s+"@\/assets\/monitor\/([^"]+)"\s*;?\s*$/gm;
const flatSource = tsSource.replace(
  importRe,
  (_all, ident, file) => `const ${ident} = ${JSON.stringify(file)};`
);
const leftover = flatSource.match(/^import .*$/gm);
if (leftover) {
  throw new Error(
    `processLayouts.ts 里还有本脚本没认的 import，请同步：\n${leftover.join("\n")}`
  );
}
const tmpDir = path.join(WS, "l3-web", ".verify", "out");
fs.mkdirSync(tmpDir, { recursive: true });
const tmpFile = path.join(tmpDir, "processLayouts.flat.mjs");
fs.writeFileSync(tmpFile, transformSync(flatSource, { loader: "ts" }).code);
const { PLANT_LAYOUTS, CELL_LAYOUTS } = await import(pathToFileURL(tmpFile));
const panelSources = [];
(function collect(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collect(p);
    else if (/\.(vue|ts)$/.test(e.name))
      panelSources.push({
        file: path.relative(MODULE_DIR, p).replace(/\\/g, "/"),
        text: fs.readFileSync(p, "utf8")
      });
  }
})(MODULE_DIR);
const NODE_PAGE = {
  gy: "monAll.jsp",
  bf: "pumpRoom.jsp",
  jl: "addChlorine.jsp",
  jyz: "pressureStation.jsp",
  pressPoint: "pressPoint.jsp",
  bigUser: "bigUser.jsp",
  cell: "waterCell.jsp",
  generalCell: "waterCell.jsp",
  generalPressCell: "waterCell.jsp",
  specialPressCell1: "waterCell1.jsp",
  specialPressCell2: "waterCell2.jsp",
  specialPressCell3: "waterCell2.jsp"
};
function legacyImgBox(page) {
  const lines = fs
    .readFileSync(path.join(LEGACY_VIEWS, page), "utf8")
    .split("\n");
  const i = lines.findIndex(l => l.includes('id="deveiceImg"'));
  if (i < 0) throw new Error(`${page}: 找不到 id="deveiceImg" 底图`);
  const tag = lines[i];
  const attrNum = re => {
    const m = tag.match(re);
    return m ? Number(m[1]) : null;
  };
  const box = {
    page,
    w: attrNum(/width:\s*(\d+)px/) ?? attrNum(/width="(\d+)px/),
    h: attrNum(/height:\s*(\d+)px/) ?? attrNum(/height="(\d+)px/),
    margin: attrNum(/margin:\s*(\d+)px/) ?? 0,
    mx: 0,
    my: 0,
    line: i + 1
  };
  for (let k = i - 1; k >= 0 && k >= i - 3; k--) {
    const m = lines[k].match(/margin-left:\s*(\d+)px/);
    if (!m) continue;
    box.mx = Number(m[1]);
    const t = lines[k].match(/margin-top:\s*(\d+)px/);
    if (t) box.my = Number(t[1]);
    box.line = k + 1;
    break;
  }
  return box;
}
const IMG_BOX = Object.fromEntries(
  [...new Set(Object.values(NODE_PAGE))].map(p => [p, legacyImgBox(p)])
);
const num = v => (v === undefined || v === "" ? null : Number(v));
const clip = s =>
  String(s ?? "")
    .replace(/[\t\r\n ]+/g, " ")
    .trim();
const CELL_OFFSET = Object.fromEntries(
  [
    "cell",
    "generalCell",
    "generalPressCell",
    "specialPressCell1",
    "specialPressCell2",
    "specialPressCell3"
  ].map(tag => [tag, IMG_BOX[NODE_PAGE[tag]].mx])
);
const INLINE_BOX = IMG_BOX["pressPoint.jsp"];
const INLINE_X = INLINE_BOX.mx + INLINE_BOX.margin;
const INLINE_Y = INLINE_BOX.my + INLINE_BOX.margin;
const UNIT_MAP = {
  M: "m",
  " M": "m",
  Mpa: "MPa",
  " Mpa": "MPa",
  "M<sup>3</sup>/H": "m³/h",
  " M<sup>3</sup>/H": "m³/h",
  NTU: "NTU",
  " NTU": "NTU",
  "Mg/L": "mg/L",
  " mg/L": "mg/L",
  "L/H": "L/h",
  " L/H": "L/h",
  " W": "W"
};
const plant = scope => PLANT_LAYOUTS[scope];
function counterpart(row) {
  const a = row.attrs;
  const p = plant(row.scope);
  const key = row.container;
  if (p) {
    if (key === "attibutes")
      return {
        kind: "overview.readings",
        rec: (p.overview.readings || []).find(r => r.metric === a.name),
        xy: r => r && [r.x, r.y]
      };
    if (key === "pumpRooms")
      return {
        kind: "overview.pumpPoints",
        rec: (p.overview.pumpPoints || []).find(r => r.code === row.subCode),
        xy: r => r && [r.x, r.y]
      };
    if (key === "addChlorines")
      return {
        kind: "overview.chlorinePoints",
        rec: (p.overview.chlorinePoints || []).find(
          r => r.code === row.subCode
        ),
        xy: r => r && [r.x, r.y]
      };
    if (key === "presspoints")
      return {
        kind: "overview.pressPointPoints",
        rec: (p.overview.pressPointPoints || []).find(
          r => r.code === row.subCode
        ),
        xy: r => r && [r.x, r.y]
      };
    if (key === "pump") {
      const rec = (p.pumpRoom.pumps || []).find(r => r.code === row.subCode);
      const isPower = a.name === "electricPower";
      return {
        kind: `pumpRoom.pumps[${row.subCode}]${isPower ? ".power" : ".status"}`,
        rec:
          rec && isPower
            ? {
                x: rec.powerX,
                y: rec.powerY,
                label: "耗电量",
                width: null,
                unit: null
              }
            : rec && a.name === "pumpRunStatus"
              ? { x: rec.statusX, y: rec.statusY, label: rec.label }
              : undefined,
        xy: r => r && [r.x, r.y]
      };
    }
    if (key === "addChlorine") {
      const tank = (p.chlorine.tanks || []).find(r => r.code === row.subCode);
      const slot =
        a.name === "chlorineTankLevel"
          ? "level"
          : a.name === "dosage"
            ? "dosage"
            : a.name === "outChlorine"
              ? "outChlorine"
              : null;
      const rec = tank
        ? slot
          ? tank[slot]
          : { x: tank.statusX, y: tank.statusY, label: tank.label }
        : undefined;
      return {
        kind: `chlorine.tanks[${row.subCode}]${slot ? "." + slot : ".status"}`,
        rec,
        xy: r => r && [r.x, r.y]
      };
    }
    if (key === "jyz")
      return {
        kind: "station.readings",
        rec:
          p.station &&
          (p.station.readings || []).find(r => r.metric === a.name),
        xy: r => r && [r.x, r.y]
      };
    if (key === "pressureStation")
      return {
        kind: "station.pumps",
        rec:
          p.station &&
          (p.station.pumps || []).find(r => r.code === row.subCode),
        xy: r => r && [r.x, r.y]
      };
  }
  if (CELL_OFFSET[row.container] !== undefined) {
    const lay = CELL_LAYOUTS[row.container];
    if (a.name === "addPumpRunStatus1" || a.name === "addPumpRunStatus2") {
      const aux = a.name.endsWith("2") ? 2 : 1;
      return {
        kind: `${row.container}.statuses[aux=${aux}]`,
        rec: (lay.statuses || []).find(s => s.aux === aux),
        xy: r => r && [r.x, r.y],
        cell: true
      };
    }
    return {
      kind: `${row.container}.readings`,
      rec: (lay.readings || []).find(r => r.metric === a.name),
      xy: r => r && [r.x, r.y],
      cell: true
    };
  }
  if (key === "pressPoint" || key === "bigUser") {
    const file = key === "pressPoint" ? "PressPointPanel" : "BigUserPanel";
    const hit = panelSources.find(s => s.file.includes(file));
    const lit = hit && hit.text.match(/x:\s*(\d+),\s*\n\s*y:\s*(\d+)/);
    return {
      kind: `${file}.vue 内联坐标`,
      rec: lit ? { x: Number(lit[1]), y: Number(lit[2]) } : undefined,
      xy: r => r && [r.x, r.y],
      inline: true,
      offset: key === "pressPoint" || key === "bigUser" ? 800 : 0
    };
  }
  return { kind: "（无配对规则）", rec: undefined };
}
const ALLOW = [
  {
    id: "A1",
    why:
      "老配置漏写 markshowType，divMark 的 switch 没有 default，c1 加氯灌整页只画底图；" +
      "新侧按 c2 同页（monitorConfig.xml:277-280 的 c251，markshowType=4/0）补齐。",
    match: r => r.scope === "c1" && r.container === "addChlorine",
    verdict: "修正"
  },
  {
    id: "A2",
    why:
      "cell 是「缺 extendAttr 时的兜底」，老 `<cell>` 节点同样没有 markshowType（monitorConfig.xml:329-330），" +
      "新侧与 generalCell 同底图同标注。",
    match: r => r.container === "cell",
    verdict: "修正"
  },
  {
    id: "A3",
    why:
      "监测点/大用户页老配置按整页画布绝对坐标放（底图容器 margin-left:800），" +
      "新侧改成 250×250 底图内坐标并重新选位，见 PressPointPanel.vue:30 注释。",
    match: r => r.container === "pressPoint" || r.container === "bigUser",
    verdict: "修正"
  }
];
const FIELD_TREATMENT = {
  name: "继承：新侧按 metric / code 配对到同一字段",
  desc: "继承：新侧 label；差异见 8.1 的 label 列",
  top: "继承：新侧 y（老页面容器 margin-top 不再叠加，见 8.5）",
  left: "继承：新侧 x（补压井页另减底图容器 margin-left，见 CELL_OFFSET）",
  width: "修正：chip 宽度按新版式取值，与老值逐条列在 8.1",
  height:
    "丢弃：老侧只有 1 处写了 height，divMark（busOnlineMonitor.js:66-135）从不读它",
  unit: "修正：大小写与上下标归一（M→m、Mpa→MPa、M<sup>3</sup>/H→m³/h、L/H→L/h、W 去前导空格）",
  markshowType:
    "丢弃：新侧只有「读数 chip + 状态胶囊」两种形态，不再分 0-5；0/1/5 合并成 chip（label+value 同框），2 的 location.png 图标去掉，3/4 的状态 div 换成 STATE_FILL 胶囊（ProcessDiagram.vue:32-37）",
  isVisible:
    "继承为收录与否：老 isVisible=false 图上不画（divMark:69-71），新配置直接不写这条读数；明细表照旧出",
  isSplit: "丢弃：divMark:81 取了却从未引用，老侧本来就是死属性",
  bgColor:
    '丢弃：新侧统一白底 #ffffff + 描边 #65a7b5（ProcessDiagram.vue:71-73）；老值含制表符脏值 "\\tPurple"',
  isformat: "丢弃：新侧按 digits 固定小数位，不再按 isformat 开关",
  formatType:
    "丢弃：1 开/关、2 circleGreen/circleRed/circleGray、3 有/无、4 toLocaleString（monitor.js:170-221）分别由面板状态文案、STATE_FILL、showBool、collectedAtText 替代",
  formatFun: "丢弃：只有 valueDate 用 infoTimeFormatter，新侧统一时间格式化",
  top1: "丢弃：markshowType=1/2/3 的第二段坐标（标签与数值分体定位），新侧标签与数值同 chip",
  left1: "丢弃：同 top1",
  isTab:
    "继承：isTab=false 的列老页面表格也不出（tabFillData:193），脚本同样跳过",
  isHref:
    "修正：老的曲线链接改成 chip 的 history 入口（ProcessDiagram.vue:14）",
  code: "继承：subObj/pump/addChlorine/pressureStation 的 code 即新侧 code"
};
function classify(row, diffs) {
  if (diffs.length === 0) return { verdict: "继承", why: "逐字段相等" };
  const hit = ALLOW.find(rule => rule.match(row));
  if (hit) return { verdict: hit.verdict, why: `${hit.id}：${hit.why}` };
  const onlyStyle = diffs.every(d =>
    ["width", "unit", "label", "digits"].includes(d.field)
  );
  if (onlyStyle)
    return {
      verdict: "修正",
      why: "显示层归一：单位大小写/上下标写法、chip 宽度、标签措辞、新增小数位"
    };
  return { verdict: "待判", why: diffs.map(d => d.field).join("、") };
}
const results = [];
for (const row of diagramRows) {
  const a = row.attrs;
  const cp = counterpart(row);
  const diffs = [];
  const hidden = a.isVisible === "false";
  const noMark = a.markshowType === undefined;
  if (hidden || noMark) {
    if (cp.rec) {
      diffs.push({
        field: "存在性",
        legacy: `isVisible=${a.isVisible ?? ""} markshowType=${a.markshowType ?? "缺"}（老页面不画）`,
        fresh: "新侧有标注"
      });
    }
  } else if (!cp.rec) {
    diffs.push({
      field: "存在性",
      legacy: "老页面有标注",
      fresh: "新侧无对应"
    });
  } else {
    const [nx, ny] = cp.xy(cp.rec);
    const off = cp.cell ? CELL_OFFSET[row.container] : cp.inline ? INLINE_X : 0;
    if (num(a.left) - off !== nx)
      diffs.push({
        field: "x",
        legacy: `${a.left}−${off}`,
        fresh: `${nx}`
      });
    const yoff = cp.inline ? INLINE_Y : 0;
    if (num(a.top) - yoff !== ny)
      diffs.push({ field: "y", legacy: `${a.top}−${yoff}`, fresh: `${ny}` });
    const legacyUnit = a.unit === undefined ? null : a.unit;
    const wantUnit =
      legacyUnit === null || legacyUnit === ""
        ? null
        : (UNIT_MAP[legacyUnit] ?? clip(legacyUnit));
    if (wantUnit && cp.rec.unit && wantUnit !== cp.rec.unit)
      diffs.push({ field: "unit", legacy: legacyUnit, fresh: cp.rec.unit });
    if (clip(a.desc) && cp.rec.label && clip(a.desc) !== clip(cp.rec.label))
      diffs.push({
        field: "label",
        legacy: clip(a.desc),
        fresh: clip(cp.rec.label)
      });
    if (
      num(a.width) !== null &&
      cp.rec.width !== undefined &&
      cp.rec.width !== null &&
      num(a.width) !== cp.rec.width
    )
      diffs.push({ field: "width", legacy: a.width, fresh: `${cp.rec.width}` });
  }
  const c = classify(row, diffs);
  results.push({ row, cp, diffs, ...c });
}
const MAP_PAGE_ONLY = new Set([
  "yunying_Fields",
  "tab_waterWork_Fields",
  "tab_jyz_Fields",
  "tab_jcd_Fields",
  "tab_dyh_Fields",
  "waterCell_Fields"
]);
const fieldsReport = [];
for (const row of fieldsRows) {
  const a = row.attrs;
  if (a.isTab === "false") continue;
  const token = a.name;
  const files = panelSources
    .filter(
      s =>
        s.file !== "config/processLayouts.ts" &&
        new RegExp(`\\b${token}\\b`).test(s.text)
    )
    .map(s => s.file);
  fieldsReport.push({
    scope: row.scope,
    node: row.container,
    name: token,
    desc: clip(a.desc),
    formatType: a.formatType || "",
    isHref: a.isHref || "",
    files,
    verdict: MAP_PAGE_ONLY.has(row.container)
      ? "M4 挂起"
      : files.length
        ? "新侧已出该字段"
        : "待判"
  });
}
const LEGACY_DISPLAY = IMG_BOX;
function imageSize(file) {
  const b = fs.readFileSync(file);
  if (b.subarray(1, 4).toString() === "PNG")
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    )
      return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error("无法解析图片尺寸：" + file);
}
const imageRows = [];
for (const [key, node] of containers) {
  const file = node.imgSrc.replace(/^\/images\/monitor\//, "");
  const legacyFile = path.join(LEGACY_IMAGES, file);
  const newFile = path.join(ASSETS_DIR, file);
  const page = NODE_PAGE[node.tag];
  const disp = LEGACY_DISPLAY[page];
  const nat =
    fs.existsSync(legacyFile) && fs.existsSync(newFile)
      ? imageSize(newFile)
      : null;
  const canvas =
    node.tag === "cell" ||
    node.tag.startsWith("general") ||
    node.tag.startsWith("special")
      ? CELL_LAYOUTS[node.tag]
      : node.work
        ? (() => {
            const p = plant(node.work);
            if (!p) return null;
            return (
              [p.overview, p.pumpRoom, p.chlorine, p.station].find(
                x => x && x.image === file
              ) || null
            );
          })()
        : null;
  imageRows.push({
    key,
    tag: node.tag,
    work: node.work || "—",
    desc: clip(node.desc),
    file,
    bytes:
      fs.existsSync(legacyFile) && fs.existsSync(newFile)
        ? fs.readFileSync(legacyFile).equals(fs.readFileSync(newFile))
          ? "一致"
          : "不一致"
        : "缺文件",
    nat: nat ? `${nat.w}×${nat.h}` : "?",
    disp: disp ? `${disp.w}×${disp.h ?? "auto"}` : "?",
    canvas: canvas ? `${canvas.width}×${canvas.height}` : "面板内硬编码",
    display:
      canvas && canvas.displayHeight !== undefined
        ? disp && disp.h !== null
          ? canvas.displayHeight === disp.h
            ? `一致（${canvas.displayHeight}）`
            : `不一致：配置 ${canvas.displayHeight} vs jsp:${disp.line} ${disp.h}`
          : "老页面未定高"
        : "—",
    scale:
      nat && disp
        ? `x${((disp.w / nat.w) * 100).toFixed(0)}% y${disp.h ? ((disp.h / nat.h) * 100).toFixed(0) + "%" : "—"}（jsp:${disp.line}）`
        : "?"
  });
}
const esc = s => String(s ?? "").replace(/\|/g, "\\|");
const overflow = [];
const CHIP_H = 44;
const CHIP_TEXT_H = 20;
const statusWidth = label => Math.max(34, String(label ?? "").length * 12 + 18);
function checkCanvas(name, lay) {
  if (!lay || typeof lay.width !== "number") return;
  const boxes = [
    ...(lay.readings || []).map(r => ({
      what: `readings.${r.metric ?? r.id}`,
      x: r.x,
      y: r.y,
      w: r.width,
      h: CHIP_H
    })),
    ...(lay.statuses || []).map(s => ({
      what: `statuses.aux${s.aux ?? s.id}`,
      x: s.x,
      y: s.y,
      w: statusWidth(s.label),
      h: CHIP_TEXT_H
    }))
  ];
  for (const b of boxes) {
    const bad = [];
    if (typeof b.w !== "number") bad.push("缺 width");
    if (typeof b.x !== "number" || typeof b.y !== "number") bad.push("缺坐标");
    else {
      if (b.x < 0) bad.push(`x=${b.x}<0`);
      if (b.y < 0) bad.push(`y=${b.y}<0`);
      if (typeof b.w === "number" && b.x + b.w > lay.width)
        bad.push(`右边 ${b.x}+${b.w}>${lay.width}`);
      if (b.y + b.h > lay.height) bad.push(`下边 ${b.y}+${b.h}>${lay.height}`);
    }
    if (bad.length) overflow.push(`${name}.${b.what}：${bad.join("、")}`);
  }
}
for (const [scope, panels] of Object.entries(PLANT_LAYOUTS))
  for (const [panel, lay] of Object.entries(panels))
    checkCanvas(`${scope}.${panel}`, lay);
for (const [tag, lay] of Object.entries(CELL_LAYOUTS)) checkCanvas(tag, lay);
const L = [];
L.push(
  `> 由 \`node scripts/process-fidelity-scan.mjs\` 生成，老侧 = ${path.relative(WS, LEGACY_XML).replace(/\\/g, "/")}（${fs.readFileSync(LEGACY_XML, "utf8").split("\n").length} 行，逐节点解析，不抽样）`
);
L.push("");
L.push(
  `- 老侧图面标注 attr：**${diagramRows.length} 条**；明细表字段 attr：**${fieldsRows.length} 条**（其中 isTab=false 老页面也不出的 ${fieldsRows.filter(r => r.attrs.isTab === "false").length} 条已排除）`
);
const tally = {};
for (const r of results) tally[r.verdict] = (tally[r.verdict] || 0) + 1;
L.push(
  `- 图面对照判定分布：${Object.entries(tally)
    .map(([k, v]) => `${k} ${v}`)
    .join("｜")}`
);
const pending = results.filter(r => r.verdict === "待判");
const fieldsPending = fieldsReport.filter(r => r.verdict === "待判");
L.push(
  `- 待判：图面 ${pending.length} 条、明细表 ${fieldsPending.length} 条；标注越界 ${overflow.length} 条`
);
L.push("");
L.push("### 8.1 图面标注逐字段对照");
L.push("");
L.push(
  "| # | 位置 | name | 老 left/top(−偏移) | 新 x/y | 老 width | 新 width | 老 unit | 新 unit | 老 label | 新 label | mst/分体/bg/fmt | 判定 | 差异/理由 |"
);
L.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
results.forEach((r, i) => {
  const a = r.row.attrs;
  const rec = r.cp.rec || {};
  const off = r.cp.cell
    ? CELL_OFFSET[r.row.container]
    : r.cp.inline
      ? INLINE_X
      : 0;
  L.push(
    [
      "",
      i + 1,
      esc(r.row.where),
      esc(a.name),
      `${a.left ?? "—"},${a.top ?? "—"}${off ? ` (−${off})` : ""}`,
      rec.x !== undefined ? `${rec.x},${rec.y}` : "—",
      a.width ?? "—",
      rec.width ?? "—",
      a.unit === undefined ? "—" : JSON.stringify(a.unit),
      rec.unit ?? "—",
      esc(clip(a.desc)) || "—",
      esc(clip(rec.label)) || "—",
      `${a.markshowType ?? "—"}/${a.top1 !== undefined ? "分体" : "单点"}/${a.bgColor === undefined ? "—" : JSON.stringify(a.bgColor)}/${a.formatType || "—"}`,
      r.verdict,
      esc(
        r.diffs
          .map(d => `${d.field}: ${d.legacy ?? ""}→${d.fresh ?? ""}`)
          .join(" ") || r.why
      )
    ].join(" | ")
  );
});
L.push("");
L.push("### 8.2 明细表字段（老 `*_Fields` → 新侧手写表）覆盖");
L.push("");
L.push("| 节点 | name | 老 desc | formatType | 新侧出现处 | 判定 |");
L.push("|---|---|---|---|---|---|");
for (const f of fieldsReport)
  L.push(
    `| ${esc(f.scope || "—")}/${esc(f.node)} | ${esc(f.name)} | ${esc(f.desc) || "—"} | ${esc(f.formatType) || "—"} | ${esc(f.files.join(", ") || "—")} | ${f.verdict} |`
  );
L.push("");
L.push("### 8.3 底图对照");
L.push("");
L.push(
  "| 节点 | work | desc | 文件 | 字节 | 天然尺寸 | 老 CSS 显示 | 新画布 | displayHeight | 老显示缩放 |"
);
L.push("|---|---|---|---|---|---|---|---|---|---|");
for (const r of imageRows)
  L.push(
    `| ${r.tag} | ${r.work} | ${esc(r.desc)} | ${r.file} | ${r.bytes} | ${r.nat} | ${r.disp} | ${r.canvas} | ${r.display} | ${r.scale} |`
  );
L.push("");
const census = new Map();
for (const row of [...diagramRows, ...fieldsRows])
  for (const [k, v] of Object.entries(row.attrs)) {
    if (!census.has(k)) census.set(k, new Map());
    census.get(k).set(v, (census.get(k).get(v) || 0) + 1);
  }
L.push("### 8.4 属性字典（老配置出现过的每个属性名，逐个交代去向）");
L.push("");
L.push("| 属性 | 出现次数 | 取值分布（前 6） | 新侧处置 |");
L.push("|---|---|---|---|");
for (const k of [...census.keys()].sort()) {
  const vals = [...census.get(k).entries()]
    .sort((x, y) => y[1] - x[1])
    .slice(0, 6)
    .map(([v, n]) => `${JSON.stringify(v)}×${n}`)
    .join(" ");
  L.push(
    `| ${k} | ${[...census.get(k).values()].reduce((s, n) => s + n, 0)} | ${esc(vals)} | ${FIELD_TREATMENT[k] ?? "待判"} |`
  );
}
L.push("");
const stray = [];
(function scanStray(node) {
  if (
    node.tag !== "attr" &&
    node.tag !== "configs" &&
    !["monitorTimer", "jspointUrl", "gxmapService"].includes(node.tag)
  ) {
    const extra = Object.keys(node.attrs).filter(
      k => !["desc", "code", "imgSrc", "name"].includes(k)
    );
    if (extra.length)
      stray.push(
        `${node.tag}${node.attrs.code ? "@" + node.attrs.code : ""}：${extra.map(k => `${k}=${JSON.stringify(node.attrs[k])}`).join(" ")}`
      );
  }
  for (const c of node.children) scanStray(c);
})(xml);
L.push(
  "### 8.5 容器级多余属性（divMark 只读 `<attr>` 自己的属性，这些老侧本就不生效）"
);
L.push("");
L.push(stray.length ? stray.map(s => `- ${esc(s)}`).join("\n") : "- 无");
L.push("");
const globals = [];
(function scanGlobal(node) {
  if (["monitorTimer", "jspointUrl", "gxmapService"].includes(node.tag))
    globals.push({ tag: node.tag, attrs: node.attrs });
  for (const c of node.children) scanGlobal(c);
})(xml);
L.push("### 8.6 全局节点");
L.push("");
L.push("| 节点 | 老属性 | 新侧处置 |");
L.push("|---|---|---|");
const GLOBAL_TREATMENT = {
  monitorTimer:
    "老 busTimer.js:13-16 把 isEnabled/interval 读进变量后 `if(true)` 丢掉，实际写死 125000ms；" +
    "新侧 isEnabled 对应面板头的「自动刷新」开关，interval 做成 30秒/1分/2分/5分档位" +
    "（默认 120000，即老配置里那个从未生效的值，见 src/modules/monitor/config/refresh.ts），" +
    "并在开关关闭、停在历史页签、路由 keep-alive 切走、浏览器标签页后台四种情况下暂停",
  jspointUrl: "ArcGIS 图层地址，属 M4 地图聚合页挂起项，本批不动",
  gxmapService: "同上（M4）"
};
for (const g of globals)
  L.push(
    `| ${g.tag} | ${esc(
      Object.entries(g.attrs)
        .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
        .join(" ")
    )} | ${GLOBAL_TREATMENT[g.tag]} |`
  );
L.push("");
L.push("### 8.7 标注越界自检（新侧画布 = 底图原始像素，逐条量框）");
L.push("");
L.push(
  overflow.length
    ? overflow.map(o => `- ${esc(o)}`).join("\n")
    : "- 无：每个读数框/状态胶囊的 right、bottom 都落在所属画布内"
);
L.push("");
const out = L.join("\n");
process.stdout.write(out + "\n");
if (MD) {
  fs.mkdirSync(path.dirname(MD), { recursive: true });
  fs.writeFileSync(MD, out + "\n");
  process.stdout.write(`[写出] ${MD}\n`);
}
const displayBads = imageRows.filter(r => r.display.startsWith("不一致"));
if (
  pending.length ||
  fieldsPending.length ||
  overflow.length ||
  displayBads.length
) {
  process.stdout.write(
    `\n[FAIL] 图面待判 ${pending.length} 条、明细表待判 ${fieldsPending.length} 条、越界标注 ${overflow.length} 条、` +
      `displayHeight 不符 ${displayBads.length} 条（${displayBads.map(r => r.tag).join("、") || "—"}）—— 需要逐条判定后补进规则表或改代码。\n`
  );
  process.exit(1);
}
process.stdout.write(
  "\n[OK] 全部差异都能落进规则表（继承/修正/丢弃/M4 挂起），标注无越界，displayHeight 与 JSP 现读一致。\n"
);
