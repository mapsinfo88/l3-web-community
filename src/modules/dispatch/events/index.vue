<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import IconRefreshLeft from "~icons/ep/refresh-left";
import IconSearch from "~icons/ep/search";
import IconVideoCamera from "~icons/ep/video-camera";
import IconPicture from "~icons/ep/picture";
import IconLocationFilled from "~icons/ep/location-filled";
import IconEditPen from "~icons/ep/edit-pen";
import { ElImageViewer, ElMessage } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import {
  eventListPage,
  eventPrimaryKey,
  eventText,
  eventAudit,
  eventAttachments,
  regEvent,
  type EventRow,
  type EventAuditRow,
  type EventAttachmentRow
} from "@/api/dispatchEvent";
import {
  attachmentDownload,
  attachmentExists,
  normalizeAttachmentPath
} from "@/api/file";
import {
  alarmListPage,
  alarmPrimaryKey,
  doFile,
  makeEvent,
  type AlarmRow
} from "@/api/dispatchAlarm";
import {
  dispatchWorkAction,
  isWorkActionOk,
  workActionMessage
} from "@/api/dispatchWork";
import {
  systemGroupList,
  systemGroupMembers,
  type GroupMember,
  type GroupNode
} from "@/api/system";
import { workDomainKeys, type WorkDomainKey } from "@/api/workQuery";
import { workDomainView, DISPATCH_ISREG_DOMAIN } from "../config";
import {
  dispatchForm,
  buildDispatchFormParams,
  makeDispatchCode,
  type DispatchField
} from "../dispatchWorkForm";
import FilterBar from "@/shared/workbench/FilterBar.vue";
import PagerBar from "@/shared/workbench/PagerBar.vue";
import StatusTag from "@/shared/workbench/StatusTag.vue";
import WorkbenchHead from "@/shared/workbench/WorkbenchHead.vue";
import DetailDrawer from "@/shared/workbench/DetailDrawer.vue";
import AttachmentPanel from "./AttachmentPanel.vue";
import CoordPickDialog from "../CoordPickDialog.vue";
import DispatchLocationDialog, {
  type DispatchLocationValue
} from "../DispatchLocationDialog.vue";
import { showValue } from "@/shared/workbench/display";
import { useDictStoreHook } from "@/store/modules/dict";
defineOptions({ name: "DispatchEvents" });
const rows = ref<EventRow[]>([]);
const total = ref(0);
const view = ref<StateView>(loadingView());
const loading = ref(false);
const filters = reactive({ keyword: "", sourceId: "" });
const page = reactive({ pageNo: 1, pageSize: 20 });
let ctl: AbortController | null = null;
interface RowMedia {
  images: EventAttachmentRow[];
  videos: EventAttachmentRow[];
  lost: number;
}
const rowMedia = reactive<Record<string, RowMedia>>({});
let mediaCtl: AbortController | null = null;
const IMAGE_EXT = ["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg"];
const VIDEO_EXT = ["mp4", "webm", "ogg", "ogv", "mov", "m4v"];
function suffixOf(pathOrName: string): string {
  const clean = String(pathOrName ?? "").split(/[?#]/)[0];
  const dot = clean.lastIndexOf(".");
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : "";
}
function attField(row: EventAttachmentRow, ...keys: string[]): unknown {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}
function attText(row: EventAttachmentRow, ...keys: string[]): string {
  return showValue(attField(row, ...keys));
}
function mediaKindOf(row: EventAttachmentRow): "image" | "video" | "file" {
  const ext =
    attText(row, "File_Suffixes", "fileSuffixes", "types", "extension") ||
    suffixOf(
      attText(row, "Path", "path", "stortPath", "File_Name", "fileName")
    );
  const e = ext.replace(/^\./, "").toLowerCase();
  if (IMAGE_EXT.includes(e)) return "image";
  if (VIDEO_EXT.includes(e)) return "video";
  return "file";
}
function mediaPathOf(att: EventAttachmentRow): string {
  return normalizeAttachmentPath(
    attText(att, "Path", "path", "stortPath"),
    attText(att, "File_Name", "fileName")
  );
}
function rowHasMedia(row: EventRow, kind: "image" | "video"): boolean {
  const id = eventPrimaryKey(row);
  const media = id ? rowMedia[id] : undefined;
  return !!media && media[kind === "image" ? "images" : "videos"].length > 0;
}
function mediaIconTitle(row: EventRow, kind: "image" | "video"): string {
  const id = eventPrimaryKey(row);
  const lost = (id ? rowMedia[id]?.lost : 0) || 0;
  const noun = kind === "image" ? "照片" : "视频";
  return lost > 0
    ? `无${noun}可看：${lost} 个附件记录在，服务器上文件已丢失`
    : `无${noun}`;
}
async function loadRowMedia(list: EventRow[]): Promise<void> {
  mediaCtl?.abort();
  const ctl = new AbortController();
  mediaCtl = ctl;
  for (const k of Object.keys(rowMedia)) delete rowMedia[k];
  const targets = list.filter(r => !!eventPrimaryKey(r));
  if (targets.length === 0) return;
  const byRow = new Map<string, EventAttachmentRow[]>();
  await Promise.all(
    targets.map(async row => {
      const id = eventPrimaryKey(row);
      const batch = String(eventText(row, "batchNum", "")).trim();
      if (!id || !batch) return;
      const outcome = await eventAttachments(batch, ctl.signal);
      if (isFailure(outcome)) return;
      byRow.set(id, outcome.data ?? []);
    })
  );
  if (ctl.signal.aborted) return;
  const paths = new Set<string>();
  const addPath = (p: string) => {
    if (p) paths.add(p);
  };
  for (const atts of byRow.values()) {
    for (const att of atts) {
      if (mediaKindOf(att) === "file") continue;
      addPath(mediaPathOf(att));
    }
  }
  const fieldPaths = new Map<string, string>();
  for (const row of targets) {
    const id = eventPrimaryKey(row);
    if (!id) continue;
    for (const kind of ["image", "video"] as const) {
      const raw = String(eventText(row, kind, "")).trim();
      if (!raw) continue;
      const p = normalizeAttachmentPath(raw);
      if (!p) continue;
      addPath(p);
      fieldPaths.set(`${id}|${kind}`, p);
    }
  }
  let existsMap: Record<string, boolean> | null = null;
  if (paths.size > 0) {
    const outcome = await attachmentExists([...paths], ctl.signal);
    if (isFailure(outcome)) {
      if (ctl.signal.aborted) return;
    } else {
      existsMap = outcome.data ?? {};
    }
  }
  const fileOk = (p: string) => (existsMap ? existsMap[p] !== false : true);
  for (const row of targets) {
    const id = eventPrimaryKey(row);
    if (!id) continue;
    const images: EventAttachmentRow[] = [];
    const videos: EventAttachmentRow[] = [];
    let lost = 0;
    for (const att of byRow.get(id) ?? []) {
      const kind = mediaKindOf(att);
      if (kind === "file") continue;
      if (!fileOk(mediaPathOf(att))) {
        lost++;
        continue;
      }
      (kind === "image" ? images : videos).push(att);
    }
    for (const kind of ["image", "video"] as const) {
      const p = fieldPaths.get(`${id}|${kind}`);
      if (!p) continue;
      if (!fileOk(p)) {
        lost++;
        continue;
      }
      const synthetic = { Path: p, File_Name: "" } as EventAttachmentRow;
      (kind === "image" ? images : videos).push(synthetic);
    }
    rowMedia[id] = { images, videos, lost };
  }
}
const mediaPreviewVisible = ref(false);
const mediaPreviewKind = ref<"image" | "video">("image");
const mediaViewerUrls = ref<string[]>([]);
const mediaViewerIndex = ref(0);
const imageViewerVisible = ref(false);
const mediaVideoUrl = ref("");
const mediaPreviewTitle = ref("");
const previewMediaUrls = new Set<string>();
function closeMediaPreview(): void {
  for (const u of mediaViewerUrls.value) {
    URL.revokeObjectURL(u);
    previewMediaUrls.delete(u);
  }
  mediaViewerUrls.value = [];
  imageViewerVisible.value = false;
  if (mediaVideoUrl.value) {
    URL.revokeObjectURL(mediaVideoUrl.value);
    previewMediaUrls.delete(mediaVideoUrl.value);
  }
  mediaVideoUrl.value = "";
  mediaPreviewVisible.value = false;
}
function markMediaLost(row: EventRow, atts: EventAttachmentRow[]): void {
  const id = eventPrimaryKey(row);
  const media = id ? rowMedia[id] : undefined;
  if (!media || atts.length === 0) return;
  const gone = new Set(atts.map(mediaPathOf));
  media.images = media.images.filter(a => !gone.has(mediaPathOf(a)));
  media.videos = media.videos.filter(a => !gone.has(mediaPathOf(a)));
  media.lost += atts.length;
}
async function blobUrlOfPath(
  path: string,
  name: string
): Promise<{
  url: string | null;
  missing: boolean;
}> {
  const p = String(path ?? "").trim();
  if (!p) {
    ElMessage.warning("该媒体没有存储路径，无法预览");
    return { url: null, missing: false };
  }
  const outcome = await attachmentDownload(p, { fallbackFilename: name });
  if (isFailure(outcome)) {
    if (outcome.status === 404) {
      ElMessage.error(
        "该媒体文件已丢失：数据库有附件记录，但服务器上没有这个文件"
      );
      return { url: null, missing: true };
    }
    ElMessage.error(`预览失败：${outcome.message}`);
    return { url: null, missing: false };
  }
  const url = URL.createObjectURL(outcome.data.blob);
  previewMediaUrls.add(url);
  return { url, missing: false };
}
async function openMediaPreview(
  row: EventRow,
  kind: "image" | "video"
): Promise<void> {
  const id = eventPrimaryKey(row);
  const media = id ? rowMedia[id] : undefined;
  const atts = kind === "image" ? (media?.images ?? []) : (media?.videos ?? []);
  mediaPreviewKind.value = kind;
  mediaPreviewTitle.value = `${eventText(row, "eventAddr", "") || id || "事件"} · ${kind === "image" ? "照片" : "视频"}`;
  mediaViewerIndex.value = 0;
  if (kind === "video") {
    closeMediaPreview();
    mediaPreviewVisible.value = true;
    const first = atts[0];
    const path = first
      ? mediaPathOf(first)
      : String(eventText(row, "video", ""));
    const name = first ? attText(first, "File_Name", "fileName") : "";
    const got = await blobUrlOfPath(path, name);
    if (got.url) mediaVideoUrl.value = got.url;
    if (got.missing && first) markMediaLost(row, [first]);
    return;
  }
  closeMediaPreview();
  mediaPreviewVisible.value = true;
  const urls: string[] = [];
  const missing: EventAttachmentRow[] = [];
  for (const att of atts) {
    const got = await blobUrlOfPath(
      mediaPathOf(att),
      attText(att, "File_Name", "fileName")
    );
    if (got.url) urls.push(got.url);
    else if (got.missing) missing.push(att);
  }
  if (missing.length > 0) {
    markMediaLost(row, missing);
  }
  if (urls.length === 0) {
    const fieldPath = String(eventText(row, "image", "")).trim();
    if (fieldPath) {
      const got = await blobUrlOfPath(fieldPath, "");
      if (got.url) urls.push(got.url);
    }
  }
  mediaViewerUrls.value = urls;
  if (urls.length === 0) {
    ElMessage.warning("没有可预览的照片");
  }
}
type ViewKey = number | "" | "alarm";
const viewOptions: {
  value: ViewKey;
  label: string;
}[] = [
  { value: "alarm", label: "报警受理" },
  { value: 0, label: "待立案" },
  { value: 1, label: "已立案" },
  { value: 2, label: "已派单" },
  { value: -1, label: "已不予立案" },
  { value: "", label: "已受理全部" }
];
const dictStore = useDictStoreHook();
const SOURCE_OPTIONS = computed(() => dictStore.optionsArray("EVENTSOURCE"));
const EVENT_LEVEL_OPTIONS = computed(() =>
  dictStore.optionsArray("EVENTLEVEL")
);
const activeView = ref<ViewKey>(1);
const isAlarmView = computed(() => activeView.value === "alarm");
const isPendingColumns = computed(
  () => activeView.value === 0 || activeView.value === -1
);
const alarmRows = ref<AlarmRow[]>([]);
const alarmTotal = ref(0);
const alarmViewState = ref<StateView>(loadingView());
const alarmLoading = ref(false);
const alarmFilters = reactive({
  keyword: "",
  status: "",
  alarmTimeStart: "",
  alarmTimeEnd: ""
});
const alarmPage = reactive({ pageNo: 1, pageSize: 20 });
const alarmChecked = ref<AlarmRow[]>([]);
const alarmTableRef = ref();
let alarmCtl: AbortController | null = null;
const ALARM_REFRESH_MS = 60000;
const alarmAutoRefresh = ref(true);
const lastAlarmRefresh = ref<string>("—");
let alarmRefreshTimer: ReturnType<typeof setInterval> | null = null;
function startAlarmAutoRefresh() {
  stopAlarmAutoRefresh();
  alarmRefreshTimer = setInterval(() => {
    if (alarmAutoRefresh.value && isAlarmView.value) void loadAlarms();
  }, ALARM_REFRESH_MS);
}
function stopAlarmAutoRefresh() {
  if (alarmRefreshTimer != null) {
    clearInterval(alarmRefreshTimer);
    alarmRefreshTimer = null;
  }
}
const alarmColumns = computed(() => {
  const keys = new Set<string>();
  for (const row of alarmRows.value) {
    if (!row || typeof row !== "object") continue;
    for (const key of Object.keys(row)) if (key) keys.add(key);
  }
  return [...keys];
});
const headCounts = computed(() =>
  isAlarmView.value
    ? `报警受理 · 最近 60 秒实时 · 当前 ${alarmTotal.value} 条 · 勾选后可生成事件或归档`
    : `当前视图 ${total.value} 条 · 派工后由手机端接单执行，调度中心最终完工`
);
const checkedRows = ref<EventRow[]>([]);
const tableRef = ref();
const batchRegEnabled = computed(
  () =>
    checkedRows.value.length > 0 &&
    checkedRows.value.every(row => stateOf(row) === "0")
);
const helpVisible = ref(false);
const dispatchVisible = ref(false);
const dispatching = ref(false);
const dispatchDomain = ref<WorkDomainKey>("leak");
const dispatchRow = ref<EventRow | null>(null);
const dispatchValues = reactive<Record<string, unknown>>({});
const dispatchGroups = ref<GroupNode[]>([]);
const dispatchGroupId = ref("");
const dispatchGroupMembers = ref<GroupMember[]>([]);
const dispatchGroupsLoading = ref(false);
const dispatchGroupMembersLoading = ref(false);
const dispatchFields = computed<DispatchField[]>(
  () => dispatchForm(dispatchDomain.value).fields
);
const dispatchTitle = computed(
  () => `${dispatchForm(dispatchDomain.value).title}派工确认`
);
const dispatchOperatorField = computed<DispatchField | undefined>(() =>
  dispatchFields.value.find(f => f.kind === "operator")
);
const dispatchAddressField = computed<DispatchField | undefined>(() =>
  dispatchFields.value.find(f => f.kind === "address")
);
const dispatchDetailFields = computed<DispatchField[]>(() =>
  dispatchFields.value.filter(
    f => f.kind !== "operator" && f.kind !== "address"
  )
);
const dispatchUserOptions = computed(() => {
  if (!dispatchGroupId.value) return [];
  return dispatchGroupMembers.value
    .filter(m => (m.memberType ?? "U") === "U" && m.memberId)
    .map(m => ({
      value: m.memberId ?? "",
      label: `${m.memberName ?? "?"}（${m.postName ?? (m.memberId ?? "").slice(0, 8)}）`
    }));
});
const dispatchGroupOptions = computed(() =>
  dispatchGroups.value
    .filter(g => !g.disabled && (g.memberCount ?? 0) > 0)
    .map(g => ({
      value: g.groupId ?? "",
      label: `${g.groupName ?? g.alias ?? g.groupId}（${g.memberCount ?? 0}人）`
    }))
);
const locationEditVisible = ref(false);
const locationEditKey = ref("");
const locationEditValue = ref<DispatchLocationValue>({ addr: "" });
const coordPickVisible = ref(false);
const coordPickEventId = ref("");
const coordPickInitial = ref<[number, number] | null>(null);
const detailVisible = ref(false);
const detailRow = ref<EventRow | null>(null);
const activeTab = ref("basic");
const auditRows = ref<EventAuditRow[]>([]);
const auditView = ref<StateView>(loadingView());
let auditCtl: AbortController | null = null;
const detailTitle = computed(
  () => `事件详情｜${detailRow.value ? eventPrimaryKey(detailRow.value) : ""}`
);
const detailBatchNum = computed(() => String(detailRow.value?.batchNum ?? ""));
const detailEventId = computed(() =>
  detailRow.value ? eventPrimaryKey(detailRow.value) : ""
);
function stateOf(row: EventRow): string {
  return String(row.isReg ?? "");
}
function sourceLabel(value: unknown): string {
  const key = String(value ?? "");
  return key ? dictStore.label("EVENTSOURCE", key) : showValue(value);
}
function levelLabel(value: unknown): string {
  const key = String(value ?? "");
  return key ? dictStore.label("EVENTLEVEL", key) : showValue(value);
}
function coordText(row: EventRow): string {
  const x = Number(row.eventAddrX);
  const y = Number(row.eventAddrY);
  const valid =
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x !== 0 &&
    y !== 0 &&
    Math.abs(x) <= 180 &&
    Math.abs(y) <= 90;
  return valid ? `${x}, ${y}` : "坐标异常，请重新选点";
}
function hasCoord(row: EventRow): boolean {
  const x = Number(row.eventAddrX);
  const y = Number(row.eventAddrY);
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x !== 0 &&
    y !== 0 &&
    Math.abs(x) <= 180 &&
    Math.abs(y) <= 90
  );
}
async function load() {
  ctl?.abort();
  ctl = new AbortController();
  loading.value = true;
  view.value = loadingView();
  const outcome = await eventListPage(
    {
      page: page.pageNo,
      pageSize: page.pageSize,
      keyword: filters.keyword,
      isReg: activeView.value === "" ? undefined : Number(activeView.value),
      sourceId: filters.sourceId || undefined
    },
    ctl.signal
  );
  loading.value = false;
  if (isFailure(outcome)) {
    rows.value = [];
    total.value = 0;
    view.value = toStateView(outcome);
    return;
  }
  const list = Array.isArray(outcome.data?.dataList)
    ? outcome.data.dataList
    : [];
  rows.value = list;
  total.value = Number(outcome.data?.total) || 0;
  view.value = toStateView(outcome, list.length === 0);
  if (isPendingColumns.value) void loadRowMedia(list);
}
async function loadAlarms() {
  alarmCtl?.abort();
  alarmCtl = new AbortController();
  alarmLoading.value = true;
  alarmViewState.value = loadingView();
  const outcome = await alarmListPage(
    {
      page: alarmPage.pageNo,
      pageSize: alarmPage.pageSize,
      keyword: alarmFilters.keyword,
      status: alarmFilters.status,
      alarmTimeStart: alarmFilters.alarmTimeStart || undefined,
      alarmTimeEnd: alarmFilters.alarmTimeEnd || undefined
    },
    alarmCtl.signal
  );
  alarmLoading.value = false;
  if (isFailure(outcome)) {
    alarmRows.value = [];
    alarmTotal.value = 0;
    lastAlarmRefresh.value = new Date().toLocaleTimeString();
    alarmViewState.value = toStateView(outcome);
    return;
  }
  const list = Array.isArray(outcome.data?.dataList)
    ? outcome.data.dataList
    : [];
  alarmRows.value = list;
  alarmTotal.value = Number(outcome.data?.total) || 0;
  lastAlarmRefresh.value = new Date().toLocaleTimeString();
  alarmViewState.value = toStateView(outcome, list.length === 0);
}
function loadActiveView() {
  page.pageNo = 1;
  alarmPage.pageNo = 1;
  if (isAlarmView.value) void loadAlarms();
  else void load();
}
function onViewChange(value: ViewKey) {
  activeView.value = value;
  loadActiveView();
}
function search() {
  page.pageNo = 1;
  void load();
}
function searchAlarms() {
  alarmPage.pageNo = 1;
  void loadAlarms();
}
function refreshAlarmsNow() {
  void loadAlarms();
}
function resetFilters() {
  filters.keyword = "";
  filters.sourceId = "";
  page.pageNo = 1;
  void load();
}
function resetAlarmFilters() {
  alarmFilters.keyword = "";
  alarmFilters.status = "";
  searchAlarms();
}
function onPageChange(value: number) {
  page.pageNo = value;
  void load();
}
function onAlarmPageChange(value: number) {
  alarmPage.pageNo = value;
  void loadAlarms();
}
function onAlarmSelectionChange(selection: AlarmRow[]) {
  alarmChecked.value = selection;
}
function clearAlarmChecked() {
  alarmTableRef.value?.clearSelection?.();
  alarmChecked.value = [];
}
async function runAlarmAction(kind: "makeEvent" | "doFile") {
  const ids = alarmChecked.value
    .map(row => alarmPrimaryKey(row))
    .filter(id => id !== "");
  if (!ids.length) {
    ElMessage.warning("未选择报警记录（或所选行缺少主键）");
    return;
  }
  const outcome =
    kind === "makeEvent" ? await makeEvent(ids) : await doFile(ids);
  if (isFailure(outcome)) {
    ElMessage.error(`操作失败：${outcome.message}`);
    return;
  }
  const result = outcome.data?.result;
  if (result !== undefined && result !== "success") {
    ElMessage.error(
      `操作失败：${outcome.data?.message || `服务返回 ${result}`}`
    );
    return;
  }
  if (kind === "makeEvent") {
    ElMessage.success(`已生成 ${ids.length} 条事件，事件落在「待立案」`);
    clearAlarmChecked();
    activeView.value = 0;
    loadActiveView();
  } else {
    ElMessage.success(`已归档 ${ids.length} 条报警`);
    clearAlarmChecked();
    void loadAlarms();
  }
}
function onSelectionChange(selection: EventRow[]) {
  checkedRows.value = selection;
}
function checkedIds(): string[] {
  return checkedRows.value
    .map(row => eventPrimaryKey(row))
    .filter(id => id !== "");
}
function clearChecked() {
  tableRef.value?.clearSelection?.();
  checkedRows.value = [];
}
const regDlg = reactive({
  visible: false,
  ids: [] as string[],
  eventLevel: "1",
  eventReason: "",
  limitTime: null as number | null
});
const regSubmitting = ref(false);
function openRegDialog(ids: string[]) {
  if (!ids.length) {
    ElMessage.warning("未选择事件");
    return;
  }
  regDlg.ids = [...ids];
  regDlg.eventLevel = "1";
  regDlg.eventReason = "";
  regDlg.limitTime = null;
  regDlg.visible = true;
}
async function submitReg(kind: "reg" | "notReg") {
  if (!regDlg.ids.length) return;
  if (kind === "notReg" && !regDlg.eventReason.trim()) {
    ElMessage.warning("不予立案需填写事件意见");
    return;
  }
  const extra: Record<string, string | number> = {
    eventLevel: regDlg.eventLevel
  };
  if (regDlg.eventReason.trim()) extra.eventReason = regDlg.eventReason.trim();
  if (regDlg.limitTime != null && regDlg.limitTime > 0)
    extra.limitTime = Math.trunc(regDlg.limitTime);
  regSubmitting.value = true;
  const result = await regEvent(kind, regDlg.ids, extra);
  regSubmitting.value = false;
  if (!result.ok) {
    ElMessage.error(`操作失败：${result.message || result.raw}`);
    return;
  }
  ElMessage.success(
    kind === "reg"
      ? `已立案 ${regDlg.ids.length} 条`
      : `已不予立案 ${regDlg.ids.length} 条`
  );
  regDlg.visible = false;
  void load();
}
function openReg(row: EventRow) {
  const id = eventPrimaryKey(row);
  if (!id) {
    ElMessage.warning("该事件没有主键，无法操作");
    return;
  }
  openRegDialog([id]);
}
function batchReg() {
  if (!batchRegEnabled.value) {
    ElMessage.warning("仅「待立案(0)」事件可批量提交");
    return;
  }
  openRegDialog(checkedIds());
}
function openCoordPick(row: EventRow) {
  const id = eventPrimaryKey(row);
  if (!id) {
    ElMessage.warning("该事件没有主键，无法匹配坐标");
    return;
  }
  coordPickEventId.value = id;
  coordPickInitial.value = hasCoord(row)
    ? [Number(row.eventAddrX), Number(row.eventAddrY)]
    : null;
  coordPickVisible.value = true;
}
function onCoordPickDone() {
  void load();
}
function initDispatchValues(row: EventRow, keepSelection = false) {
  const prevOperator = keepSelection ? dispatchValues.operator : undefined;
  const prevCode = keepSelection ? dispatchValues.code : undefined;
  const addrField = keepSelection
    ? dispatchForm(dispatchDomain.value).fields.find(f => f.kind === "address")
    : undefined;
  const prevAddress = addrField
    ? (dispatchValues[addrField.key] as DispatchLocationValue | undefined)
    : undefined;
  for (const k of Object.keys(dispatchValues)) delete dispatchValues[k];
  for (const field of dispatchForm(dispatchDomain.value).fields) {
    if (field.kind === "systemCode") {
      dispatchValues[field.key] = prevCode || makeDispatchCode();
    } else if (field.kind === "address") {
      dispatchValues[field.key] = {
        addr: prevAddress?.addr ?? "",
        x: prevAddress?.x,
        y: prevAddress?.y
      };
    } else if (field.kind === "datetimerange") {
      dispatchValues[field.key] = [];
    } else if (field.kind === "operator") {
      dispatchValues[field.key] = prevOperator ?? "";
    } else if (field.fromEvent) {
      dispatchValues[field.key] = eventText(row, field.fromEvent, "");
    } else {
      dispatchValues[field.key] = "";
    }
  }
}
async function loadDispatchGroups() {
  if (dispatchGroups.value.length > 0) return;
  dispatchGroupsLoading.value = true;
  const outcome = await systemGroupList();
  dispatchGroupsLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || "接单班组加载失败，无法派工");
    return;
  }
  dispatchGroups.value = outcome.data ?? [];
}
async function onDispatchGroupChange(groupId: string) {
  dispatchGroupId.value = groupId ?? "";
  dispatchValues.operator = "";
  dispatchGroupMembers.value = [];
  if (!groupId) return;
  dispatchGroupMembersLoading.value = true;
  const outcome = await systemGroupMembers(groupId);
  dispatchGroupMembersLoading.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || "该组组员加载失败");
    return;
  }
  dispatchGroupMembers.value = outcome.data ?? [];
}
function onDispatchDomainChange() {
  if (dispatchRow.value) initDispatchValues(dispatchRow.value, true);
}
function dispatchAddrText(field: DispatchField): string {
  const v = dispatchValues[field.key] as
    | {
        addr?: string;
      }
    | undefined;
  return String(v?.addr ?? "");
}
function dispatchCoordValid(field: DispatchField): boolean {
  const v = dispatchValues[field.key] as
    | {
        x?: number;
        y?: number;
      }
    | undefined;
  const x = Number(v?.x);
  const y = Number(v?.y);
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x !== 0 &&
    y !== 0 &&
    Math.abs(x) <= 180 &&
    Math.abs(y) <= 90
  );
}
function dispatchCoordText(field: DispatchField): string {
  const v = dispatchValues[field.key] as
    | {
        x?: number;
        y?: number;
      }
    | undefined;
  return dispatchCoordValid(field)
    ? `${v?.x}, ${v?.y}`
    : "未选点 · 点开可在地图上选点";
}
function openLocationEdit(field: DispatchField) {
  const v = (dispatchValues[field.key] ?? {}) as Partial<DispatchLocationValue>;
  locationEditKey.value = field.key;
  locationEditValue.value = {
    addr: String(v.addr ?? ""),
    x: typeof v.x === "number" ? v.x : undefined,
    y: typeof v.y === "number" ? v.y : undefined
  };
  locationEditVisible.value = true;
}
function onLocationConfirm(value: DispatchLocationValue) {
  if (!locationEditKey.value) return;
  dispatchValues[locationEditKey.value] = {
    addr: value.addr,
    x: value.x,
    y: value.y
  };
  locationEditVisible.value = false;
}
function openDispatch(row?: EventRow) {
  if (!row) {
    ElMessage.warning("未选择报警记录");
    return;
  }
  dispatchRow.value = row;
  dispatchGroupId.value = "";
  dispatchGroupMembers.value = [];
  dispatchValues.operator = "";
  initDispatchValues(row);
  dispatchVisible.value = true;
  void loadDispatchGroups();
}
function validateDispatchForm(): string | null {
  if (!dispatchGroupId.value) return "请先选择接单班组";
  if (dispatchGroupMembersLoading.value) return "正在加载该班组组员，请稍候";
  for (const field of dispatchForm(dispatchDomain.value).fields) {
    if (!field.required) continue;
    const v = dispatchValues[field.key];
    const empty =
      v === null ||
      v === undefined ||
      v === "" ||
      (Array.isArray(v) && v.length === 0);
    if (empty) return `请填写「${field.label}」`;
  }
  return null;
}
async function confirmDispatch() {
  const row = dispatchRow.value;
  if (!row) {
    ElMessage.warning("未选择报警记录");
    return;
  }
  const eventId = eventPrimaryKey(row);
  if (!eventId) {
    ElMessage.warning("该事件没有主键，无法派工");
    return;
  }
  const invalid = validateDispatchForm();
  if (invalid) {
    ElMessage.warning(invalid);
    return;
  }
  const form = buildDispatchFormParams(dispatchDomain.value, dispatchValues);
  dispatching.value = true;
  const outcome = await dispatchWorkAction(dispatchDomain.value, "make", {
    eventId,
    form
  });
  dispatching.value = false;
  if (isFailure(outcome)) {
    ElMessage.error(outcome.message || "派工请求未能完成");
    return;
  }
  if (!isWorkActionOk(outcome.data)) {
    ElMessage.error(workActionMessage(outcome.data, "派工失败"));
    return;
  }
  ElMessage.success(
    workActionMessage(
      outcome.data,
      `${workDomainView(dispatchDomain.value).tab}派工成功`
    )
  );
  dispatchVisible.value = false;
  dispatchRow.value = null;
  void load();
}
function openDetail(row: EventRow) {
  detailRow.value = row;
  activeTab.value = "basic";
  detailVisible.value = true;
  void loadAudit(row);
}
async function loadAudit(row: EventRow) {
  const id = eventPrimaryKey(row);
  auditCtl?.abort();
  auditRows.value = [];
  if (!id) {
    auditView.value = { state: "ready", message: "", retryable: false };
    return;
  }
  auditCtl = new AbortController();
  auditView.value = loadingView();
  const outcome = await eventAudit(id, auditCtl.signal);
  if (isFailure(outcome)) {
    auditView.value = toStateView(outcome);
    return;
  }
  auditRows.value = outcome.data ?? [];
  auditView.value = { state: "ready", message: "", retryable: false };
}
function retryAudit() {
  if (detailRow.value) void loadAudit(detailRow.value);
}
function onAttachmentBatchUpdated(batch: string) {
  if (detailRow.value)
    detailRow.value = { ...detailRow.value, batchNum: batch };
}
onMounted(() => {
  void dictStore.ensureLoaded();
  void load();
  startAlarmAutoRefresh();
});
onBeforeUnmount(() => {
  ctl?.abort();
  auditCtl?.abort();
  alarmCtl?.abort();
  mediaCtl?.abort();
  closeMediaPreview();
  for (const u of previewMediaUrls) URL.revokeObjectURL(u);
  previewMediaUrls.clear();
  stopAlarmAutoRefresh();
});
</script>

<template>
  <div class="wb-page">
    <WorkbenchHead title="事件工作台" :counts="headCounts">
      <template #ops>
        <el-button @click="helpVisible = true">帮助</el-button>
      </template>
    </WorkbenchHead>

    <div style="margin-bottom: 12px">
      <el-radio-group v-model="activeView" @change="onViewChange">
        <el-radio-button
          v-for="opt in viewOptions"
          :key="String(opt.value)"
          :value="opt.value"
        >
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>
      <span class="wb-muted" style="margin-left: 12px">
        当前视图 {{ isAlarmView ? alarmTotal : total }} 条
      </span>
    </div>

    <template v-if="isAlarmView">
      <section class="wb-filters wb-filters--single">
        <label class="wb-filters__field wb-filters__field--inline">
          <span>报警关键字</span>
          <el-input
            v-model="alarmFilters.keyword"
            clearable
            placeholder="模糊匹配单号或地址"
            style="width: 200px"
            @keyup.enter="searchAlarms"
          />
        </label>
        <label class="wb-filters__field wb-filters__field--inline">
          <span>状态</span>
          <el-select
            v-model="alarmFilters.status"
            clearable
            placeholder="全部"
            style="width: 140px"
            @change="searchAlarms"
          >
            <el-option value="" label="全部" />
            <el-option value="0" label="未处理" />
            <el-option value="1" label="已归档" />
            <el-option value="2" label="已生成事件" />
          </el-select>
        </label>
        <span class="wb-filters__inline-group">
          <el-button
            :icon="IconSearch"
            :loading="alarmLoading"
            type="primary"
            @click="searchAlarms"
          >
            查询
          </el-button>
          <el-button :icon="IconRefreshLeft" @click="resetAlarmFilters"
            >重置</el-button
          >
          <span class="wb-muted">自动刷新</span>
          <el-switch
            v-model="alarmAutoRefresh"
            inline-prompt
            active-text="开"
            inactive-text="关"
          />
          <span class="wb-muted">最后刷新 {{ lastAlarmRefresh }}</span>
          <el-button
            :icon="IconRefreshLeft"
            :loading="alarmLoading"
            @click="refreshAlarmsNow"
            >立即刷新</el-button
          >
        </span>
      </section>

      <section v-if="alarmChecked.length > 0" class="wb-actions">
        <span class="wb-muted">已选 {{ alarmChecked.length }} 条报警</span>
        <el-button
          size="small"
          type="primary"
          @click="runAlarmAction('makeEvent')"
          >生成事件</el-button
        >
        <el-button size="small" type="warning" @click="runAlarmAction('doFile')"
          >归档</el-button
        >
        <el-button link size="small" @click="clearAlarmChecked"
          >清空勾选</el-button
        >
      </section>

      <L3State
        :view="alarmViewState"
        min-height="220px"
        show-slot-on-empty
        @retry="loadAlarms"
      >
        <el-empty v-if="!alarmRows.length" description="暂无报警记录" />
        <el-table
          v-else
          ref="alarmTableRef"
          :data="alarmRows"
          border
          class="wb-table"
          size="small"
          @selection-change="onAlarmSelectionChange"
        >
          <el-table-column type="selection" width="48" />
          <el-table-column
            v-for="col in alarmColumns"
            :key="col"
            :label="col"
            :prop="col"
            min-width="150"
            show-overflow-tooltip
          >
            <template #default="{ row }">
              {{ showValue(row[col]) }}
            </template>
          </el-table-column>
        </el-table>
        <PagerBar
          :page-no="alarmPage.pageNo"
          :page-size="alarmPage.pageSize"
          :total="alarmTotal"
          @current-change="onAlarmPageChange"
        />
      </L3State>
      <p class="wb-note" style="margin-top: 10px">
        勾选报警后可生成事件或归档；生成成功后自动切到「待立案」视图。
      </p>
    </template>
    <template v-else>
      <FilterBar>
        <label class="wb-filters__field wb-filters__field--grow">
          <span>模糊查询</span>
          <el-input
            v-model="filters.keyword"
            clearable
            placeholder="模糊匹配事件编号 / 描述"
            @keyup.enter="search"
          />
        </label>
        <label class="wb-filters__field">
          <span>事件来源</span>
          <el-select
            v-model="filters.sourceId"
            clearable
            placeholder="全部"
            style="width: 160px"
            @change="search"
          >
            <el-option
              v-for="o in SOURCE_OPTIONS"
              :key="o.value"
              :value="o.value"
              :label="o.label"
            />
          </el-select>
        </label>
        <template #ops>
          <el-button
            :icon="IconSearch"
            :loading="loading"
            type="primary"
            @click="search"
          >
            查询
          </el-button>
          <el-button :icon="IconRefreshLeft" @click="resetFilters"
            >重置</el-button
          >
        </template>
      </FilterBar>

      <section v-if="checkedRows.length > 0" class="wb-actions">
        <span class="wb-muted">已选 {{ checkedRows.length }} 条</span>
        <el-button
          :disabled="!batchRegEnabled"
          size="small"
          type="primary"
          @click="batchReg"
          >批量立案 / 不立案</el-button
        >
        <span v-if="!batchRegEnabled" class="wb-muted">
          仅「待立案(0)」可批量提交，勾选行状态不一致
        </span>
        <el-button link size="small" @click="clearChecked">清空勾选</el-button>
      </section>

      <L3State :view="view" min-height="220px" show-slot-on-empty @retry="load">
        <el-table
          :key="isPendingColumns ? 'pending-cols' : 'filed-cols'"
          ref="tableRef"
          :data="rows"
          border
          class="wb-table"
          row-key="eventId"
          size="small"
          @selection-change="onSelectionChange"
        >
          <el-table-column type="selection" width="48" />

          <template v-if="isPendingColumns">
            <el-table-column label="事件来源" width="105">
              <template #default="{ row }">{{
                sourceLabel(row.sourceId)
              }}</template>
            </el-table-column>
            <el-table-column label="报案人" width="95">
              <template #default="{ row }">{{
                row.reporter ? showValue(row.reporter) : "—"
              }}</template>
            </el-table-column>
            <el-table-column label="联系电话" width="125">
              <template #default="{ row }">{{
                showValue(eventText(row, "userTelphone", ""))
              }}</template>
            </el-table-column>
            <el-table-column
              label="上报时间"
              min-width="155"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "createTime", ""))
              }}</template>
            </el-table-column>
            <el-table-column
              label="事件描述"
              min-width="180"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "eventDes", ""))
              }}</template>
            </el-table-column>
            <el-table-column
              label="事件地址"
              min-width="150"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "eventAddr", ""))
              }}</template>
            </el-table-column>
            <el-table-column label="地址匹配" width="105">
              <template #default="{ row }">
                <span v-if="hasCoord(row)" class="wb-ok">已匹配</span>
                <el-button
                  v-else
                  link
                  type="primary"
                  @click="openCoordPick(row)"
                  >匹配</el-button
                >
              </template>
            </el-table-column>
            <el-table-column label="视频" width="72" align="center">
              <template #default="{ row }">
                <button
                  v-if="rowHasMedia(row, 'video')"
                  type="button"
                  class="media-icon media-icon--on"
                  title="播放视频"
                  @click="openMediaPreview(row, 'video')"
                >
                  <IconVideoCamera />
                </button>
                <span
                  v-else
                  class="media-icon media-icon--off"
                  :title="mediaIconTitle(row, 'video')"
                >
                  <IconVideoCamera />
                </span>
              </template>
            </el-table-column>
            <el-table-column label="照片" width="72" align="center">
              <template #default="{ row }">
                <button
                  v-if="rowHasMedia(row, 'image')"
                  type="button"
                  class="media-icon media-icon--on"
                  title="浏览照片"
                  @click="openMediaPreview(row, 'image')"
                >
                  <IconPicture />
                </button>
                <span
                  v-else
                  class="media-icon media-icon--off"
                  :title="mediaIconTitle(row, 'image')"
                >
                  <IconPicture />
                </span>
              </template>
            </el-table-column>
          </template>

          <template v-else>
            <el-table-column label="事件来源" width="105">
              <template #default="{ row }">{{
                sourceLabel(row.sourceId)
              }}</template>
            </el-table-column>
            <el-table-column
              :label="activeView === 2 ? '派单时间' : '立案时间'"
              min-width="155"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(
                  eventText(row, activeView === 2 ? "sendTime" : "regTime", "")
                )
              }}</template>
            </el-table-column>
            <el-table-column label="事件等级" width="92">
              <template #default="{ row }">{{
                levelLabel(row.eventLevel)
              }}</template>
            </el-table-column>
            <el-table-column
              label="事件意见"
              min-width="150"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "eventReason", ""))
              }}</template>
            </el-table-column>
            <el-table-column label="督办时限" width="92" align="center">
              <template #default="{ row }">
                {{
                  eventText(row, "limitTime", "")
                    ? `${eventText(row, "limitTime", "")} 天`
                    : "—"
                }}
              </template>
            </el-table-column>
            <el-table-column label="联系人" width="95">
              <template #default="{ row }">{{
                row.reporter ? showValue(row.reporter) : "—"
              }}</template>
            </el-table-column>
            <el-table-column label="联系电话" width="125">
              <template #default="{ row }">{{
                showValue(eventText(row, "userTelphone", ""))
              }}</template>
            </el-table-column>
            <el-table-column
              label="上传时间"
              min-width="155"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "createTime", ""))
              }}</template>
            </el-table-column>
            <el-table-column
              label="事件描述"
              min-width="180"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "eventDes", ""))
              }}</template>
            </el-table-column>
            <el-table-column
              label="事件地址"
              min-width="150"
              show-overflow-tooltip
            >
              <template #default="{ row }">{{
                showValue(eventText(row, "eventAddr", ""))
              }}</template>
            </el-table-column>
            <el-table-column label="位置信息" width="110" align="center">
              <template #default="{ row }">
                <span v-if="hasCoord(row)" class="wb-ok">已定位</span>
                <span v-else class="wb-muted">未定位</span>
              </template>
            </el-table-column>
          </template>
          <el-table-column
            align="right"
            label="操作"
            width="150"
            fixed="right"
            class-name="wb-op-col"
          >
            <template #default="{ row }">
              <template v-if="stateOf(row) === '0'">
                <el-button link type="primary" @click="openReg(row)"
                  >立案</el-button
                >
                <el-button link @click="openDetail(row)">详情</el-button>
              </template>
              <template v-else-if="stateOf(row) === '1'">
                <el-button link type="primary" @click="openDispatch(row)"
                  >派工</el-button
                >
                <el-button link @click="openDetail(row)">详情</el-button>
              </template>
              <template v-else>
                <el-button link @click="openDetail(row)">详情</el-button>
              </template>
            </template>
          </el-table-column>
        </el-table>
        <PagerBar
          :page-no="page.pageNo"
          :page-size="page.pageSize"
          :total="total"
          @current-change="onPageChange"
        />
      </L3State>
    </template>

    <DetailDrawer v-model="detailVisible" :title="detailTitle" size="640px">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="基本信息" name="basic" />
        <el-tab-pane label="流程轨迹" name="timeline" />
        <el-tab-pane label="附件" name="attachments" />
        <el-tab-pane label="追溯" name="audit" />
        <el-tab-pane label="子单" name="subs" />
      </el-tabs>

      <div v-show="activeTab === 'basic'">
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item label="事件编号">
            <code>{{ showValue(detailEventId) }}</code>
          </el-descriptions-item>
          <el-descriptions-item label="事件描述">
            {{ showValue(detailRow && eventText(detailRow, "eventDes", "")) }}
          </el-descriptions-item>
          <el-descriptions-item label="地址">
            {{ showValue(detailRow && eventText(detailRow, "eventAddr", "")) }}
          </el-descriptions-item>
          <el-descriptions-item label="来源">
            {{ detailRow ? sourceLabel(detailRow.sourceId) : "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="等级">
            {{ showValue(detailRow?.eventLevel) }}
          </el-descriptions-item>
          <el-descriptions-item label="受理时间">
            {{ showValue(detailRow && eventText(detailRow, "regTime", "")) }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <StatusTag
              :domain="DISPATCH_ISREG_DOMAIN"
              :value="detailRow?.isReg"
            />
          </el-descriptions-item>
          <el-descriptions-item label="坐标">
            {{ detailRow ? coordText(detailRow) : "—" }}
          </el-descriptions-item>
          <el-descriptions-item label="附件批次">
            {{ showValue(detailBatchNum) }}
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <div v-show="activeTab === 'timeline'">
        <el-alert :closable="false" title="暂无轨迹" type="info">
          该事件还没有流程轨迹记录。
        </el-alert>
      </div>

      <div v-show="activeTab === 'attachments'">
        <AttachmentPanel
          :batch-num="detailBatchNum"
          :event-id="detailEventId"
          @batch-updated="onAttachmentBatchUpdated"
        />
      </div>

      <div v-show="activeTab === 'audit'">
        <p class="wb-note">
          这里显示该事件的办理记录；记录功能上线前的历史事件可能没有记录。
        </p>
        <L3State :view="auditView" min-height="120px" @retry="retryAudit">
          <el-table
            v-if="auditRows.length"
            :data="auditRows"
            border
            class="wb-table"
            size="small"
          >
            <el-table-column label="操作时间" min-width="150">
              <template #default="{ row }">
                {{ showValue(row.oper_time) }}
              </template>
            </el-table-column>
            <el-table-column label="动作" width="110">
              <template #default="{ row }">
                {{ showValue(row.action) }}
              </template>
            </el-table-column>
            <el-table-column label="状态变化" width="130">
              <template #default="{ row }">
                {{ showValue(row.from_state) }} → {{ showValue(row.to_state) }}
              </template>
            </el-table-column>
            <el-table-column label="操作人" width="120">
              <template #default="{ row }">
                {{ showValue(row.operator_name) }}
              </template>
            </el-table-column>
            <el-table-column label="原因" min-width="160">
              <template #default="{ row }">
                {{ showValue(row.reason) }}
              </template>
            </el-table-column>
          </el-table>
          <el-alert
            v-else
            :closable="false"
            title="历史数据无操作人记录"
            type="info"
          >
            较早的事件可能没有办理记录。
          </el-alert>
        </L3State>
      </div>

      <div v-show="activeTab === 'subs'">
        <el-alert :closable="false" title="暂无子单" type="info">
          该事件还没有子单记录。
        </el-alert>
      </div>
    </DetailDrawer>

    <el-dialog
      v-model="regDlg.visible"
      title="立案"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px">
        <el-form-item label="事件等级">
          <el-select v-model="regDlg.eventLevel" style="width: 100%">
            <el-option
              v-for="o in EVENT_LEVEL_OPTIONS"
              :key="o.value"
              :value="o.value"
              :label="o.label"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="事件意见">
          <el-input
            v-model="regDlg.eventReason"
            type="textarea"
            :rows="2"
            placeholder="选填；不予立案时必填"
          />
        </el-form-item>
        <el-form-item label="督办时限">
          <el-input-number
            v-model="regDlg.limitTime"
            :min="1"
            :max="999"
            :step="1"
            controls-position="right"
            style="width: 160px"
          />
          <span class="wb-muted" style="margin-left: 8px">天</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="regDlg.visible = false">取消</el-button>
        <el-button
          :loading="regSubmitting"
          type="warning"
          @click="submitReg('notReg')"
          >不立案</el-button
        >
        <el-button
          :loading="regSubmitting"
          type="primary"
          @click="submitReg('reg')"
          >立案</el-button
        >
      </template>
    </el-dialog>

    <CoordPickDialog
      v-model:visible="coordPickVisible"
      :event-id="coordPickEventId"
      :initial="coordPickInitial"
      @done="onCoordPickDone"
    />

    <el-dialog
      v-model="dispatchVisible"
      :title="dispatchTitle"
      width="580px"
      class="wb-dispatch-dialog"
      align-center
      :close-on-click-modal="false"
    >
      <div class="wb-dispatch-summary">
        <div class="wb-dispatch-summary__head">
          <span class="wb-dispatch-summary__tag">立案事件</span>
          <code>{{ eventPrimaryKey(dispatchRow ?? {}) || "—" }}</code>
        </div>
        <p class="wb-dispatch-summary__des">
          {{
            showValue(eventText(dispatchRow ?? {}, "eventDes", "")) ||
            "（无事件描述）"
          }}
        </p>
      </div>

      <section class="wb-dispatch-sec">
        <h4 class="wb-dispatch-sec__title">
          <span class="wb-dispatch-sec__no">1</span> 派工指派
        </h4>
        <el-form label-width="96px">
          <el-form-item label="任务域">
            <el-select
              v-model="dispatchDomain"
              style="width: 100%"
              @change="onDispatchDomainChange"
            >
              <el-option
                v-for="key in workDomainKeys"
                :key="key"
                :label="workDomainView(key).tab"
                :value="key"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="接单组" required>
            <el-select
              v-model="dispatchGroupId"
              filterable
              :loading="dispatchGroupsLoading"
              placeholder="请选择接单班组（必选）"
              style="width: 100%"
              @change="onDispatchGroupChange"
            >
              <el-option
                v-for="opt in dispatchGroupOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
          </el-form-item>

          <el-form-item
            v-if="dispatchOperatorField"
            :label="dispatchOperatorField.label"
            required
          >
            <el-select
              v-model="dispatchValues[dispatchOperatorField.key] as string"
              filterable
              :disabled="!dispatchGroupId"
              :loading="dispatchGroupMembersLoading"
              :placeholder="
                !dispatchGroupId
                  ? '请先选择接单班组'
                  : dispatchUserOptions.length
                    ? '从该班组成员中选接单人'
                    : '该班组暂无可选成员'
              "
              style="width: 100%"
            >
              <el-option
                v-for="opt in dispatchUserOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
          </el-form-item>
        </el-form>
      </section>

      <section v-if="dispatchAddressField" class="wb-dispatch-sec">
        <h4 class="wb-dispatch-sec__title">
          <span class="wb-dispatch-sec__no">2</span>
          {{ dispatchAddressField.label }}
        </h4>
        <button
          type="button"
          class="wb-dispatch-location-card"
          :title="dispatchAddressField.placeholder ?? '点开填写作业位置'"
          @click="openLocationEdit(dispatchAddressField)"
        >
          <span class="wb-dispatch-location-card__pin"
            ><IconLocationFilled
          /></span>
          <span class="wb-dispatch-location-card__main">
            <span class="wb-dispatch-location-card__label"
              >派工作业位置 · 点击填写地址 / 地图选点</span
            >
            <span class="wb-dispatch-location-card__addr">
              {{
                dispatchAddrText(dispatchAddressField) ||
                "（未填写，点开右侧填写）"
              }}
            </span>
            <span
              class="wb-dispatch-location-card__coord"
              :class="{ 'is-off': !dispatchCoordValid(dispatchAddressField) }"
            >
              {{ dispatchCoordText(dispatchAddressField) }}
            </span>
          </span>
          <span class="wb-dispatch-location-card__edit">
            <IconEditPen /> 修改
          </span>
        </button>
      </section>

      <section class="wb-dispatch-sec">
        <h4 class="wb-dispatch-sec__title">
          <span class="wb-dispatch-sec__no">3</span> 工单信息
        </h4>
        <el-form label-width="96px">
          <template v-for="field in dispatchDetailFields" :key="field.key">
            <el-form-item
              v-if="field.kind === 'systemCode'"
              :label="field.label"
            >
              <el-input
                :model-value="String(dispatchValues[field.key] ?? '')"
                class="wb-dispatch-code"
                disabled
              />
            </el-form-item>

            <el-form-item
              v-else-if="field.kind === 'select'"
              :label="field.label"
            >
              <el-select
                v-model="dispatchValues[field.key] as string"
                :placeholder="field.placeholder ?? '请选择'"
                style="width: 100%"
              >
                <el-option
                  v-for="opt in field.options ?? []"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
            </el-form-item>

            <el-form-item
              v-else-if="field.kind === 'number'"
              :label="field.label"
            >
              <el-input-number
                v-model="dispatchValues[field.key] as number"
                :min="1"
                :precision="0"
                controls-position="right"
                style="width: 140px"
              />
              <span
                v-if="field.unit"
                class="wb-unit"
                style="margin-left: 8px"
                >{{ field.unit }}</span
              >
            </el-form-item>

            <el-form-item
              v-else-if="field.kind === 'textarea'"
              :label="field.label"
            >
              <el-input
                v-model="dispatchValues[field.key] as string"
                type="textarea"
                :rows="3"
                :placeholder="field.placeholder ?? ''"
              />
            </el-form-item>

            <el-form-item
              v-else-if="field.kind === 'datetimerange'"
              :label="field.label"
            >
              <el-date-picker
                v-model="dispatchValues[field.key] as any"
                type="datetimerange"
                range-separator="至"
                start-placeholder="开始时间"
                end-placeholder="结束时间"
                value-format="YYYY-MM-DD HH:mm:ss"
                style="width: 100%"
              />
            </el-form-item>

            <el-form-item v-else :label="field.label">
              <el-input
                v-model="dispatchValues[field.key] as string"
                :readonly="field.readonly"
                :placeholder="field.placeholder ?? ''"
                clearable
              />
            </el-form-item>
          </template>
        </el-form>
      </section>

      <p class="wb-note wb-dispatch-tip">
        确认后生成任务单并推进流程，<strong>接单人即工单承办人</strong>；写操作不自动重试，
        结果未知请先到任务工作台查状态。
      </p>
      <template #footer>
        <el-button @click="dispatchVisible = false">取消</el-button>
        <el-button
          :loading="dispatching"
          type="primary"
          @click="confirmDispatch"
        >
          确认派工
        </el-button>
      </template>
    </el-dialog>

    <DispatchLocationDialog
      v-model:visible="locationEditVisible"
      :title="`${dispatchForm(dispatchDomain).title} · 填写作业位置`"
      :model-value="locationEditValue"
      @confirm="onLocationConfirm"
    />

    <el-dialog
      v-model="mediaPreviewVisible"
      :title="mediaPreviewTitle"
      width="720px"
      @closed="closeMediaPreview"
    >
      <div v-if="mediaPreviewKind === 'video'">
        <video
          v-if="mediaVideoUrl"
          :src="mediaVideoUrl"
          controls
          preload="metadata"
          style="width: 100%; max-height: 420px; background: #000"
        />
        <p v-else class="wb-muted">视频加载中或无法预览…</p>
      </div>
      <div v-else>
        <p v-if="mediaViewerUrls.length > 1" class="wb-note">
          共 {{ mediaViewerUrls.length }} 张照片，点图可放大、左右切换。
        </p>
        <div v-if="mediaViewerUrls.length" class="media-thumbs">
          <img
            v-for="(u, i) in mediaViewerUrls"
            :key="u"
            :src="u"
            class="media-thumb"
            :alt="`照片 ${i + 1}`"
            @click="
              mediaViewerIndex = i;
              imageViewerVisible = true;
            "
          />
        </div>
        <p v-else class="wb-muted">照片加载中或无法预览…</p>
        <ElImageViewer
          v-if="imageViewerVisible && mediaViewerUrls.length"
          :url-list="mediaViewerUrls"
          :initial-index="mediaViewerIndex"
          teleported
          @close="imageViewerVisible = false"
        />
      </div>
    </el-dialog>

    <el-drawer v-model="helpVisible" size="520px" title="事件工作台说明">
      <p class="wb-note">
        五个视图按处理进度划分：待立案、可派工、已派单、已不予立案，以及「已受理」全部。
        计数条显示当前视图的条数。
      </p>
      <p class="wb-note">派工在表格操作列逐条发起，避免误派。</p>
      <p class="wb-note">
        「报警受理」是独立的报警来源：勾选后可生成事件（进入待立案）或归档，
        列表每 60 秒自动刷新。
      </p>
      <p class="wb-note">
        坐标异常的数据会提示重新选点；「坐标回填」跳到地图点选后写回。
        写操作不会自动重试，结果不明时请先查看事件状态。
      </p>
    </el-drawer>
  </div>
</template>

<style lang="scss" scoped>
.wb-filters--single {
  flex-wrap: nowrap;
  overflow-x: auto;
  align-items: center;

  .wb-filters__field--inline {
    flex-direction: row;
    align-items: center;
    gap: 6px;
    flex: 0 0 auto;

    > span {
      white-space: nowrap;
    }
  }

  .wb-filters__inline-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
    white-space: nowrap;
  }
}

.media-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 17px;
  line-height: 1;
  vertical-align: middle;

  &--on {
    color: var(--el-color-primary);
    cursor: pointer;

    &:hover {
      color: var(--el-color-primary-light-3);
      transform: scale(1.12);
    }
  }

  &--off {
    color: var(--el-text-color-placeholder);
    cursor: not-allowed;
    opacity: 0.55;
  }
}

.media-thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  .media-thumb {
    width: 110px;
    height: 82px;
    object-fit: cover;
    border: 1px solid var(--el-border-color);
    border-radius: 4px;
    cursor: zoom-in;

    &:hover {
      border-color: var(--el-color-primary);
    }
  }
}

.wb-dispatch-code {
  :deep(.el-input__wrapper) {
    background-color: var(--el-fill-color-light);
    box-shadow: 0 0 0 1px var(--el-border-color-lighter) inset;
  }
  :deep(.el-input__inner) {
    color: var(--el-text-color-placeholder);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.5px;
  }
}

.wb-dispatch-summary {
  padding: 10px 12px;
  margin-bottom: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-left: 3px solid var(--el-color-primary);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;

    code {
      font-size: 13px;
      color: var(--el-text-color-primary);
    }
  }

  &__tag {
    padding: 1px 7px;
    border-radius: 3px;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    font-size: 11px;
    font-weight: 600;
  }

  &__des {
    margin: 6px 0 0;
    color: var(--el-text-color-regular);
    font-size: 13px;
    line-height: 1.5;
  }
}

.wb-dispatch-sec {
  & + & {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px dashed var(--el-border-color-lighter);
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0 0 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  &__no {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--el-color-primary);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
  }
}

.wb-unit {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.wb-dispatch-location-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: #fff;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;

  &:hover {
    border-color: var(--el-color-primary);
    box-shadow: 0 0 0 2px var(--el-color-primary-light-9);
  }

  &__pin {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 6px;
    background: var(--el-color-danger-light-9);
    color: var(--el-color-danger);
    font-size: 17px;
  }

  &__main {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    flex-direction: column;
    gap: 2px;
  }

  &__label {
    color: var(--el-text-color-secondary);
    font-size: 11px;
  }

  &__addr {
    color: var(--el-text-color-primary);
    font-size: 13px;
    font-weight: 500;
    line-height: 1.45;
    word-break: break-all;
  }

  &__coord {
    color: var(--el-color-success);
    font-size: 12px;
    font-variant-numeric: tabular-nums;

    &.is-off {
      color: var(--el-text-color-placeholder);
    }
  }

  &__edit {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding-top: 6px;
    color: var(--el-color-primary);
    font-size: 12px;
  }
}

.wb-dispatch-tip {
  margin-top: 14px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}
</style>
