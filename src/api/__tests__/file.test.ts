import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  callApi: vi.fn(),
  uploadFile: vi.fn(),
  downloadFile: vi.fn()
}));
vi.mock("@/api/adapters/client", () => ({ callApi: mocks.callApi }));
vi.mock("@/api/adapters/binary", () => ({
  uploadFile: mocks.uploadFile,
  downloadFile: mocks.downloadFile
}));
import {
  attachmentDelete,
  attachmentDownload,
  attachmentExists,
  attachmentList,
  attachmentUploadBatch,
  attachmentUploadToFeatures,
  normalizeAttachmentPath
} from "../file";
const FILE = new Blob(["attachment"], { type: "image/png" });
beforeEach(() => {
  mocks.callApi.mockReset().mockResolvedValue({ ok: true, data: [] });
  mocks.uploadFile.mockReset().mockResolvedValue({ ok: true, data: null });
  mocks.downloadFile.mockReset().mockResolvedValue({ ok: true, data: {} });
});
describe("附件查询与删除", () => {
  it("查询按要素 + 图层走 GET，返回数组", async () => {
    const controller = new AbortController();
    await attachmentList(7727, "JSPOINT", controller.signal);
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: "file.attachment.select",
        method: "get",
        path: "/attachment/selectByObjectidAndLayerName",
        query: { objectid: 7727, layerName: "JSPOINT" },
        signal: controller.signal
      },
      "array"
    );
  });
  it("删除只发 id，不信任客户端文件路径", async () => {
    await attachmentDelete(22);
    expect(mocks.callApi).toHaveBeenLastCalledWith(
      {
        opId: "file.attachment.delete",
        method: "post",
        path: "/attachment/deleteByPrimaryKey",
        query: { id: 22 }
      },
      "any"
    );
  });
});
describe("附件下载：走 Bearer 字节通道，不拼静态路径", () => {
  it("path 进 query，原始文件名做兜底落盘名", async () => {
    const onProgress = vi.fn();
    const controller = new AbortController();
    await attachmentDownload("/fileUpload/a1b2c3.png", {
      fallbackFilename: "现场照片.png",
      onProgress,
      signal: controller.signal
    });
    expect(mocks.downloadFile).toHaveBeenCalledWith({
      opId: "file.attachment.download",
      path: "/attachment/download",
      query: { path: "/fileUpload/a1b2c3.png" },
      fallbackFilename: "现场照片.png",
      signal: controller.signal,
      onProgress
    });
  });
  it("sjspipe.attachment 的目录型 Path 补前缀与文件名（否则服务端 400 非法文件路径）", async () => {
    await attachmentDownload("2026/11/22/R1795342172355/", {
      fallbackFilename: "P1795342172330.jpg"
    });
    expect(mocks.downloadFile).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: {
          path: "/fileUpload/2026/11/22/R1795342172355/P1795342172330.jpg"
        }
      })
    );
  });
  it("补齐是幂等的：完整路径不重复拼，重复斜杠归一", async () => {
    expect(normalizeAttachmentPath("/fileUpload/a/b.jpg", "b.jpg")).toBe(
      "/fileUpload/a/b.jpg"
    );
    expect(normalizeAttachmentPath("//fileUpload/a/b.jpg")).toBe(
      "/fileUpload/a/b.jpg"
    );
    expect(normalizeAttachmentPath("2026/11/22/R1/", "/p.jpg")).toBe(
      "/fileUpload/2026/11/22/R1/p.jpg"
    );
    expect(normalizeAttachmentPath("2026\\11\\22\\R1\\", "p.jpg")).toBe(
      "/fileUpload/2026/11/22/R1/p.jpg"
    );
    expect(normalizeAttachmentPath("", "p.jpg")).toBe("");
  });
});
describe("附件存在性探测：只给前端判据，不下载字节", () => {
  it("多个完整路径用 | 拼一个 query 参数（qs 数组会变成 path[0]，Spring 绑不上）", async () => {
    const controller = new AbortController();
    await attachmentExists(
      [
        "/fileUpload/2026/11/22/R1/a.jpg",
        "2026/11/22/R1/",
        "/fileUpload/2026/11/22/R1/a.jpg",
        ""
      ],
      controller.signal
    );
    expect(mocks.callApi).toHaveBeenCalledWith(
      {
        opId: "file.attachment.exists",
        method: "get",
        path: "/attachment/exists",
        query: {
          paths: "/fileUpload/2026/11/22/R1/a.jpg|/fileUpload/2026/11/22/R1/"
        },
        signal: controller.signal
      },
      "any"
    );
  });
  it("全部为空时不发请求，直接回空 map", async () => {
    const outcome = await attachmentExists([]);
    expect(mocks.callApi).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ ok: true, data: {}, noData: true });
  });
});
describe("附件上传：multipart 字段名照老", () => {
  it("多要素用 baiduUpload 的 file 字段，FID 逗号分隔原样提交", async () => {
    const onProgress = vi.fn();
    await attachmentUploadToFeatures({
      file: FILE,
      fid: "7727,7728",
      layerName: "JSPOINT",
      filename: "现场照片.png",
      onProgress
    });
    expect(mocks.uploadFile).toHaveBeenCalledWith({
      opId: "file.attachment.baiduUpload",
      path: "/attachment/baiduUpload",
      file: FILE,
      fieldName: "file",
      filename: "现场照片.png",
      form: { FID: "7727,7728", layerName: "JSPOINT" },
      signal: undefined,
      onProgress
    });
  });
  it("按批次用 upload 的 excelFile 字段，FID 转字符串、batchNum 原样", async () => {
    await attachmentUploadBatch({
      file: FILE,
      fid: 7727,
      batchNum: "B20261031",
      filename: "台账.xlsx"
    });
    expect(mocks.uploadFile).toHaveBeenCalledWith({
      opId: "file.attachment.upload",
      path: "/attachment/upload",
      file: FILE,
      fieldName: "excelFile",
      filename: "台账.xlsx",
      form: { FID: "7727", batchNum: "B20261031" },
      signal: undefined,
      onProgress: undefined
    });
  });
});
