import { callApi } from "@/api/adapters/client";
import {
  downloadFile,
  uploadFile,
  type DownloadedFile,
  type TransferProgress
} from "@/api/adapters/binary";
import type { Outcome } from "@/api/adapters/envelope";
export interface AttachmentRecord {
  id?: number;
  objectid?: number;
  layerName?: string;
  fname?: string;
  types?: string | null;
  stortPath?: string;
  extension?: string | null;
  uploaddate?: number;
}
export interface TransferOptions {
  signal?: AbortSignal;
  onProgress?: (progress: TransferProgress) => void;
}
export function attachmentList(
  objectid: number,
  layerName: string,
  signal?: AbortSignal
): Promise<Outcome<AttachmentRecord[]>> {
  return callApi<AttachmentRecord[]>(
    {
      opId: "file.attachment.select",
      method: "get",
      path: "/attachment/selectByObjectidAndLayerName",
      query: { objectid, layerName },
      signal
    },
    "array"
  );
}
export function normalizeAttachmentPath(
  path: string,
  fileName?: string
): string {
  const raw = String(path ?? "")
    .trim()
    .replace(/\\/g, "/");
  if (!raw) return raw;
  const stripped = raw.replace(/^\/+/, "");
  const prefixed = stripped.startsWith("fileUpload/")
    ? `/${stripped}`
    : `/fileUpload/${stripped}`;
  if (!prefixed.endsWith("/")) return prefixed;
  const name = String(fileName ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");
  return name ? `${prefixed}${name}` : prefixed;
}
export function attachmentDownload(
  stortPath: string,
  options: TransferOptions & {
    fallbackFilename?: string;
  } = {}
): Promise<Outcome<DownloadedFile>> {
  return downloadFile({
    opId: "file.attachment.download",
    path: "/attachment/download",
    query: {
      path: normalizeAttachmentPath(stortPath, options.fallbackFilename)
    },
    fallbackFilename: options.fallbackFilename,
    signal: options.signal,
    onProgress: options.onProgress
  });
}
export function attachmentExists(
  paths: string[],
  signal?: AbortSignal
): Promise<Outcome<Record<string, boolean>>> {
  const uniq = [
    ...new Set(
      paths.map(p => normalizeAttachmentPath(p)).filter(p => p.length > 0)
    )
  ];
  if (uniq.length === 0) {
    return Promise.resolve({
      ok: true,
      data: {},
      shape: "empty",
      noData: true
    });
  }
  return callApi<Record<string, boolean>>(
    {
      opId: "file.attachment.exists",
      method: "get",
      path: "/attachment/exists",
      query: { paths: uniq.join("|") },
      signal
    },
    "any"
  );
}
export function attachmentUploadToFeatures(
  input: {
    file: Blob;
    fid: string;
    layerName: string;
    filename?: string;
  } & TransferOptions
): Promise<Outcome<unknown>> {
  return uploadFile({
    opId: "file.attachment.baiduUpload",
    path: "/attachment/baiduUpload",
    file: input.file,
    fieldName: "file",
    filename: input.filename,
    form: { FID: input.fid, layerName: input.layerName },
    signal: input.signal,
    onProgress: input.onProgress
  });
}
export function attachmentUploadBatch(
  input: {
    file: Blob;
    fid: number;
    batchNum: string;
    filename?: string;
  } & TransferOptions
): Promise<Outcome<unknown>> {
  return uploadFile({
    opId: "file.attachment.upload",
    path: "/attachment/upload",
    file: input.file,
    fieldName: "excelFile",
    filename: input.filename,
    form: { FID: String(input.fid), batchNum: input.batchNum },
    signal: input.signal,
    onProgress: input.onProgress
  });
}
export function attachmentDelete(id: number): Promise<Outcome<unknown>> {
  return callApi<unknown>(
    {
      opId: "file.attachment.delete",
      method: "post",
      path: "/attachment/deleteByPrimaryKey",
      query: { id }
    },
    "any"
  );
}
