import { beforeEach, describe, expect, it, vi } from "vitest";
import { isFailure } from "../envelope";
const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  post: vi.fn(),
  getToken: vi.fn(() => "test-token"),
  notifyAuthExpired: vi.fn()
}));
vi.mock("@/utils/http", () => ({
  apiPrefix: "/vdms",
  sessionAxios: { request: mocks.request, post: mocks.post }
}));
vi.mock("@/utils/token", () => ({ getToken: mocks.getToken }));
vi.mock("../authEvents", () => ({
  notifyAuthExpired: mocks.notifyAuthExpired
}));
import {
  downloadFile,
  filenameFromDisposition,
  sanitizeFilename,
  uploadFile
} from "../binary";
const XLS_TYPE = "application/vnd.ms-excel";
const xlsBytes = () =>
  new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1])], {
    type: XLS_TYPE
  });
const response = (patch: Record<string, unknown> = {}) => ({
  status: 200,
  headers: { "content-type": XLS_TYPE },
  data: xlsBytes(),
  ...patch
});
const DOWNLOAD_REQ = {
  opId: "dispatch.report.repairDownload",
  path: "/dispatchReport/report/repair/download"
};
const UPLOAD_REQ = {
  opId: "dispatch.event.reportEvent",
  path: "/event/reportEvent",
  file: new Blob(["attachment"], { type: "application/octet-stream" }),
  filename: "现场照片.jpg"
};
beforeEach(() => {
  mocks.request.mockReset();
  mocks.post.mockReset();
  mocks.getToken.mockReset().mockReturnValue("test-token");
  mocks.notifyAuthExpired.mockReset();
});
describe("文件名解析：RFC 5987 优先，回退普通 filename", () => {
  it("filename*=UTF-8'' 编码名能还原中文", () => {
    expect(
      filenameFromDisposition(
        "attachment; filename*=UTF-8''%E6%8A%A2%E4%BF%AE%E6%9C%88%E6%8A%A5.xls"
      )
    ).toBe("抢修月报.xls");
  });
  it("filename* 带语言标记与引号也能解析", () => {
    expect(
      filenameFromDisposition(
        "attachment; filename*=UTF-8'en'%E6%8A%A5%E8%A1%A8.xls"
      )
    ).toBe("报表.xls");
    expect(filenameFromDisposition('attachment; filename="report.xls"')).toBe(
      "report.xls"
    );
  });
  it("没有 Content-Disposition 时用调用方兜底名", () => {
    expect(filenameFromDisposition(undefined, "停水月报.xls")).toBe(
      "停水月报.xls"
    );
    expect(filenameFromDisposition(undefined)).toBe("download.bin");
  });
  it("清洗目录穿越与 Windows 禁用字符", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename("a<b>:c|d?.xls")).toBe("a_b__c_d_.xls");
    expect(sanitizeFilename("...")).toBe("download.bin");
    expect(sanitizeFilename("月报.xls")).toBe("月报.xls");
  });
});
describe("downloadFile：成功判据是文件流，不是 200", () => {
  it("200 + OLE2 + Content-Disposition → 拿到 blob 与文件名", async () => {
    mocks.request.mockResolvedValue(
      response({
        headers: {
          "content-type": XLS_TYPE,
          "content-disposition":
            "attachment; filename*=UTF-8''%E6%8A%A2%E4%BF%AE%E6%9C%88%E6%8A%A5.xls"
        }
      })
    );
    const outcome = await downloadFile(DOWNLOAD_REQ);
    expect(isFailure(outcome)).toBe(false);
    if (isFailure(outcome)) return;
    expect(outcome.data.filename).toBe("抢修月报.xls");
    expect(outcome.data.contentType).toBe(XLS_TYPE);
    expect(outcome.data.size).toBeGreaterThan(0);
    const config = mocks.request.mock.calls[0][0];
    expect(config.responseType).toBe("blob");
    expect(config.headers.Authorization).toBe("Bearer test-token");
    expect(config.headers.Accept).toContain("application/vnd.ms-excel");
  });
  it("200 + xlsx（MIME 含 spreadsheetml）+ PK 头 → 按二进制落盘，不当文本解析", async () => {
    const xlsxType =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    mocks.request.mockResolvedValue({
      status: 200,
      headers: {
        "content-type": xlsxType,
        "content-disposition":
          "attachment; filename=\"leak-report.xlsx\"; filename*=UTF-8''%E6%B5%8B%E6%BC%8F%E6%8A%A5%E8%A1%A8%E7%BB%9F%E8%AE%A1.xlsx"
      },
      data: new Blob(
        [new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00])],
        { type: xlsxType }
      )
    });
    const outcome = await downloadFile({
      opId: "leak.reportExport",
      path: "/leak/report/export",
      fallbackFilename: "测漏报表_全部月份.xlsx"
    });
    expect(isFailure(outcome)).toBe(false);
    if (isFailure(outcome)) return;
    expect(outcome.data.filename).toBe("测漏报表统计.xlsx");
    expect(outcome.data.contentType).toBe(xlsxType);
    expect(outcome.data.size).toBe(8);
  });
  it("服务端把 xlsx 的 Content-Type 写成 application/json 时，仍按 PK 魔数判成二进制", async () => {
    mocks.request.mockResolvedValue({
      status: 200,
      headers: { "content-type": "application/json" },
      data: new Blob([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], {
        type: "application/json"
      })
    });
    const outcome = await downloadFile({
      opId: "leak.reportExport",
      path: "/leak/report/export",
      fallbackFilename: "导出.xlsx"
    });
    expect(isFailure(outcome)).toBe(false);
    if (isFailure(outcome)) return;
    expect(outcome.data.size).toBe(4);
  });
  it("没有 Content-Disposition 时取路径最后一段", async () => {
    mocks.request.mockResolvedValue(response());
    const outcome = await downloadFile(DOWNLOAD_REQ);
    if (isFailure(outcome)) throw new Error(outcome.message);
    expect(outcome.data.filename).toBe("download");
  });
  it("200 空体 → 空态失败，不当成功文件", async () => {
    mocks.request.mockResolvedValue(
      response({ data: new Blob([], { type: XLS_TYPE }), headers: {} })
    );
    const outcome = await downloadFile(DOWNLOAD_REQ);
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("empty");
      expect(outcome.message).toContain("空文件");
    }
  });
  it("200 回 HTML 登录页 → 不保存为文件", async () => {
    mocks.request.mockResolvedValue(
      response({
        headers: { "content-type": "text/html;charset=UTF-8" },
        data: new Blob(["<html><body>请登录</body></html>"], {
          type: "text/html"
        })
      })
    );
    const outcome = await downloadFile(DOWNLOAD_REQ);
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("parse");
      expect(outcome.shape).toBe("html");
      expect(outcome.message).toContain("未保存为文件");
    }
  });
  it("200 + JSON 业务失败包络 → 透出服务给的文案", async () => {
    mocks.request.mockResolvedValue(
      response({
        headers: { "content-type": "application/json" },
        data: new Blob(['{"code":1,"msg":"月报生成失败","data":null}'], {
          type: "application/json"
        })
      })
    );
    const outcome = await downloadFile(DOWNLOAD_REQ);
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) {
      expect(outcome.kind).toBe("business");
      expect(outcome.message).toBe("月报生成失败");
    }
  });
  it("401 → 凭证失效并广播一次", async () => {
    mocks.request.mockResolvedValue(
      response({
        status: 401,
        headers: { "content-type": "application/json" },
        data: new Blob(['{"code":1,"msg":"未登录或会话已过期"}'], {
          type: "application/json"
        })
      })
    );
    const outcome = await downloadFile(DOWNLOAD_REQ);
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) expect(outcome.kind).toBe("auth");
    expect(mocks.notifyAuthExpired).toHaveBeenCalledTimes(1);
    expect(mocks.notifyAuthExpired).toHaveBeenCalledWith({
      reason: "http_401",
      url: "/vdms/dispatchReport/report/repair/download"
    });
  });
  it("取消与超时各自归类，不混成业务失败", async () => {
    mocks.request.mockRejectedValueOnce(
      Object.assign(new Error("canceled"), { name: "CanceledError" })
    );
    const canceled = await downloadFile(DOWNLOAD_REQ);
    if (isFailure(canceled)) expect(canceled.kind).toBe("canceled");
    mocks.request.mockRejectedValueOnce(
      Object.assign(new Error("timeout of 30000ms exceeded"), {
        code: "ECONNABORTED"
      })
    );
    const timedOut = await downloadFile(DOWNLOAD_REQ);
    expect(isFailure(timedOut)).toBe(true);
    if (isFailure(timedOut)) {
      expect(timedOut.kind).toBe("network");
      expect(timedOut.message).toContain("超时");
    }
  });
  it("下载进度按 loaded/total 折算百分比", async () => {
    mocks.request.mockImplementation(async (config: any) => {
      config.onDownloadProgress({ loaded: 512, total: 2048 });
      return response();
    });
    const seen: Array<number | null> = [];
    await downloadFile({
      ...DOWNLOAD_REQ,
      onProgress: progress => seen.push(progress.percent)
    });
    expect(seen).toEqual([25]);
  });
});
describe("uploadFile：multipart + 包络解释", () => {
  it("POST 带上 file 字段与 Bearer，成功走 legacy result 包络", async () => {
    mocks.post.mockResolvedValue({
      status: 200,
      headers: { "content-type": "application/json" },
      data: '{"result":"success","message":"上报成功"}'
    });
    const outcome = await uploadFile(UPLOAD_REQ);
    expect(isFailure(outcome)).toBe(false);
    const [path, formData, config] = mocks.post.mock.calls[0];
    expect(path).toBe("/event/reportEvent");
    expect(formData).toBeInstanceOf(FormData);
    const uploaded = formData.get("file") as File;
    expect(uploaded.name).toBe("现场照片.jpg");
    expect(config.headers.Authorization).toBe("Bearer test-token");
  });
  it("form 其它字段一并提交，字段名可覆盖", async () => {
    mocks.post.mockResolvedValue({
      status: 200,
      headers: { "content-type": "text/plain" },
      data: "success"
    });
    await uploadFile({
      ...UPLOAD_REQ,
      fieldName: "attachment",
      form: { batchNum: "B-1" }
    });
    const formData = mocks.post.mock.calls[0][1] as FormData;
    expect(formData.get("batchNum")).toBe("B-1");
    expect(formData.get("attachment")).toBeInstanceOf(File);
    expect(formData.get("file")).toBeNull();
  });
  it("200 回 HTML 登录页 → 上传未生效", async () => {
    mocks.post.mockResolvedValue({
      status: 200,
      headers: { "content-type": "text/html" },
      data: "<html>login</html>"
    });
    const outcome = await uploadFile(UPLOAD_REQ);
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) {
      expect(outcome.shape).toBe("html");
      expect(outcome.message).toContain("上传未生效");
    }
  });
  it("401 → 凭证失效并广播", async () => {
    mocks.post.mockResolvedValue({
      status: 401,
      headers: { "content-type": "application/json" },
      data: '{"code":1,"msg":"未登录或会话已过期"}'
    });
    const outcome = await uploadFile(UPLOAD_REQ);
    if (isFailure(outcome)) expect(outcome.kind).toBe("auth");
    expect(mocks.notifyAuthExpired).toHaveBeenCalledWith({
      reason: "http_401",
      url: "/vdms/event/reportEvent"
    });
  });
  it("上传进度回调可用", async () => {
    mocks.post.mockImplementation(
      async (_path: string, _data: any, config: any) => {
        config.onUploadProgress({ loaded: 3, total: 4 });
        return {
          status: 200,
          headers: { "content-type": "text/plain" },
          data: "success"
        };
      }
    );
    const seen: Array<number | null> = [];
    await uploadFile({
      ...UPLOAD_REQ,
      onProgress: progress => seen.push(progress.percent)
    });
    expect(seen).toEqual([75]);
  });
  it("网络中断 → network，不当成业务失败", async () => {
    mocks.post.mockRejectedValue(new Error("Network Error"));
    const outcome = await uploadFile(UPLOAD_REQ);
    expect(isFailure(outcome)).toBe(true);
    if (isFailure(outcome)) expect(outcome.kind).toBe("network");
  });
});
