<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ElMessage, type UploadRequestOptions } from "element-plus";
import L3State from "@/components/L3State";
import { isFailure } from "@/api/adapters/envelope";
import {
  loadingView,
  toStateView,
  type StateView
} from "@/api/adapters/uiState";
import { saveBlob } from "@/api/adapters/binary";
import { attachmentDownload, attachmentUploadBatch } from "@/api/file";
import { useUserStoreHook } from "@/store/modules/user";
import { apiPrefix } from "@/utils/http";
import {
  addEventAttachments,
  deleteEventAttachment,
  eventAttachments,
  type EventAttachmentRow
} from "@/api/dispatchEvent";
import { showValue } from "@/shared/workbench/display";
const props = defineProps<{
  batchNum: string;
  eventId?: string;
}>();
const emit = defineEmits<{
  (e: "batch-updated", batchNum: string): void;
}>();
const activeBatch = ref(props.batchNum?.trim() ?? "");
const records = ref<EventAttachmentRow[]>([]);
const view = ref<StateView>(loadingView());
const loading = ref(false);
let ctl: AbortController | null = null;
const uploading = ref(false);
const uploadPercent = ref(0);
const mediaUrls = new Set<string>();
const viewerUrl = ref("");
const videoUrl = ref("");
const videoRow = ref<EventAttachmentRow | null>(null);
function field(row: EventAttachmentRow, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}
function text(row: EventAttachmentRow, ...keys: string[]): string {
  return showValue(field(row, ...keys));
}
const IMAGE_EXT = ["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg"];
const VIDEO_EXT = ["mp4", "webm", "ogg", "ogv", "mov", "m4v"];
function suffixOf(row: EventAttachmentRow): string {
  let ext = String(
    field(row, "File_Suffixes", "fileSuffixes", "types", "extension") ?? ""
  )
    .trim()
    .toLowerCase();
  if (!ext) {
    const name = String(field(row, "File_Name", "fileName", "fname") ?? "");
    const dot = name.lastIndexOf(".");
    ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
  }
  return ext.replace(/^\./, "");
}
type MediaKind = "image" | "video" | "file";
function mediaKind(row: EventAttachmentRow): MediaKind {
  const ext = suffixOf(row);
  if (IMAGE_EXT.includes(ext)) return "image";
  if (VIDEO_EXT.includes(ext)) return "video";
  return "file";
}
function downloadUrlOf(row: EventAttachmentRow): string {
  const path = String(field(row, "Path", "path", "stortPath") ?? "");
  return `${apiPrefix}/attachment/download?path=${encodeURIComponent(path)}`;
}
async function blobUrlOf(row: EventAttachmentRow): Promise<string | null> {
  const path = String(field(row, "Path", "path", "stortPath") ?? "");
  if (!path) {
    ElMessage.warning("该附件没有存储路径，无法预览");
    return null;
  }
  const name = String(field(row, "File_Name", "fileName", "fname") ?? "");
  const outcome = await attachmentDownload(path, { fallbackFilename: name });
  if (isFailure(outcome)) {
    ElMessage.error(
      outcome.status === 404
        ? "该附件文件已丢失：数据库有记录，但服务器上没有这个文件"
        : `预览失败：${outcome.message}`
    );
    return null;
  }
  const url = URL.createObjectURL(outcome.data.blob);
  mediaUrls.add(url);
  return url;
}
async function previewImage(row: EventAttachmentRow): Promise<void> {
  const url = await blobUrlOf(row);
  if (url) viewerUrl.value = url;
}
async function playVideo(row: EventAttachmentRow): Promise<void> {
  const url = await blobUrlOf(row);
  if (!url) return;
  closeVideo();
  videoUrl.value = url;
  videoRow.value = row;
}
function closeViewer(): void {
  if (viewerUrl.value) {
    URL.revokeObjectURL(viewerUrl.value);
    mediaUrls.delete(viewerUrl.value);
  }
  viewerUrl.value = "";
}
function closeVideo(): void {
  if (videoUrl.value) {
    URL.revokeObjectURL(videoUrl.value);
    mediaUrls.delete(videoUrl.value);
  }
  videoUrl.value = "";
  videoRow.value = null;
}
async function download(row: EventAttachmentRow): Promise<void> {
  const path = String(field(row, "Path", "path", "stortPath") ?? "");
  if (!path) {
    ElMessage.warning("该附件没有存储路径，无法下载");
    return;
  }
  const name = String(field(row, "File_Name", "fileName", "fname") ?? "");
  const outcome = await attachmentDownload(path, { fallbackFilename: name });
  if (isFailure(outcome)) {
    ElMessage.error(`下载失败：${outcome.message}`);
    return;
  }
  saveBlob(outcome.data.blob, outcome.data.filename);
}
async function remove(row: EventAttachmentRow): Promise<void> {
  const id = String(field(row, "Id", "id", "objectid") ?? "").trim();
  if (!id) {
    ElMessage.warning("该附件缺少编号，无法删除");
    return;
  }
  const outcome = await deleteEventAttachment(id);
  if (isFailure(outcome)) {
    ElMessage.error(`删除失败：${outcome.message}`);
    return;
  }
  const result = outcome.data?.result;
  if (result !== undefined && result !== "success") {
    ElMessage.error(
      `删除失败：${outcome.data?.message || `服务返回 ${result}`}`
    );
    return;
  }
  ElMessage.success("已删除");
  void load();
}
async function load(): Promise<void> {
  ctl?.abort();
  ctl = new AbortController();
  const batch = activeBatch.value;
  if (!batch) {
    records.value = [];
    view.value = { state: "ready", message: "", retryable: false };
    return;
  }
  loading.value = true;
  view.value = loadingView();
  const outcome = await eventAttachments(batch, ctl.signal);
  loading.value = false;
  if (isFailure(outcome)) {
    records.value = [];
    view.value = toStateView(outcome);
    return;
  }
  records.value = outcome.data ?? [];
  view.value = toStateView(outcome, records.value.length === 0);
}
function fidOf(): number {
  const n = Number(props.eventId);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function uploadedFileName(data: unknown, fallback: string): string {
  if (typeof data === "string" && data.trim()) return data.trim();
  if (data && typeof data === "object") {
    const bag = data as Record<string, unknown>;
    for (const key of ["fileName", "fname", "fileNames", "name"]) {
      const value = bag[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return fallback;
}
async function customUpload(options: UploadRequestOptions): Promise<void> {
  uploading.value = true;
  uploadPercent.value = 0;
  const filename = options.filename || options.file.name;
  const uploaded = await attachmentUploadBatch({
    file: options.file,
    fid: fidOf(),
    batchNum: activeBatch.value,
    filename,
    onProgress: progress => {
      uploadPercent.value = progress.percent ?? 0;
    }
  });
  if (isFailure(uploaded)) {
    uploading.value = false;
    const message = `上传失败：${uploaded.message}`;
    ElMessage.error(message);
    options.onError(new Error(message) as never);
    return;
  }
  const fileNames = uploadedFileName(uploaded.data, filename);
  const outcome = await addEventAttachments({
    batchNum: activeBatch.value,
    fileNames,
    userId: useUserStoreHook().username || ""
  });
  uploading.value = false;
  uploadPercent.value = 100;
  if (isFailure(outcome)) {
    ElMessage.error(`上传失败：${outcome.message}`);
    options.onError(new Error(outcome.message) as never);
    return;
  }
  const result = outcome.data?.result;
  if (result !== undefined && result !== "success") {
    const message = outcome.data?.message || `服务返回 ${result}`;
    ElMessage.error(`上传失败：${message}`);
    options.onError(new Error(message) as never);
    return;
  }
  const returned = String(outcome.data?.batchNum ?? "").trim();
  if (returned && returned !== activeBatch.value) {
    activeBatch.value = returned;
    emit("batch-updated", returned);
  }
  options.onSuccess(outcome.data);
  ElMessage.success("上传成功");
  void load();
}
watch(
  () => props.batchNum,
  value => {
    activeBatch.value = value?.trim() ?? "";
    closeViewer();
    closeVideo();
    void load();
  }
);
onMounted(load);
onBeforeUnmount(() => {
  ctl?.abort();
  closeViewer();
  closeVideo();
  for (const url of mediaUrls) URL.revokeObjectURL(url);
  mediaUrls.clear();
});
</script>

<template>
  <div class="att-panel">
    <div class="wb-actions" style="margin-bottom: 10px">
      <el-upload
        :disabled="uploading"
        :http-request="customUpload"
        :show-file-list="false"
      >
        <el-button :loading="uploading" size="small" type="primary"
          >上传附件</el-button
        >
      </el-upload>
      <el-button :loading="loading" size="small" @click="load">刷新</el-button>
      <span class="wb-muted">批次：{{ showValue(activeBatch) }}</span>
    </div>
    <el-progress
      v-if="uploading || uploadPercent > 0"
      :percentage="uploadPercent"
      :stroke-width="6"
      style="margin-bottom: 10px"
    />

    <p v-if="!activeBatch" class="wb-note">
      该事件暂无附件，选择文件上传后即可在这里查看。
    </p>
    <L3State :view="view" min-height="120px" show-slot-on-empty @retry="load">
      <el-table :data="records" border class="wb-table" size="small">
        <el-table-column label="文件名" min-width="180">
          <template #default="{ row }">
            {{ text(row, "File_Name", "fileName", "fname") }}
          </template>
        </el-table-column>
        <el-table-column label="类型" width="90">
          <template #default="{ row }">
            {{ showValue(suffixOf(row)) }}
          </template>
        </el-table-column>
        <el-table-column label="上传人" width="100">
          <template #default="{ row }">
            {{ text(row, "From_User", "fromUser") }}
          </template>
        </el-table-column>
        <el-table-column label="上传时间" min-width="150">
          <template #default="{ row }">
            {{ text(row, "Create_Time", "createTime", "uploaddate") }}
          </template>
        </el-table-column>
        <el-table-column align="right" label="操作" width="220">
          <template #default="{ row }">
            <el-button
              v-if="mediaKind(row) === 'image'"
              link
              type="primary"
              @click="previewImage(row)"
              >预览</el-button
            >
            <el-button
              v-if="mediaKind(row) === 'video'"
              link
              type="primary"
              @click="playVideo(row)"
              >播放</el-button
            >
            <el-button link @click="download(row)">下载</el-button>
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </L3State>

    <div v-if="videoUrl" style="margin-top: 12px">
      <video
        :src="videoUrl"
        controls
        preload="metadata"
        style="width: 100%; max-height: 320px; background: #000"
      />
      <el-button link size="small" @click="closeVideo">收起播放器</el-button>
    </div>

    <ElImageViewer
      v-if="viewerUrl"
      :url-list="[viewerUrl]"
      @close="closeViewer"
    />
  </div>
</template>
