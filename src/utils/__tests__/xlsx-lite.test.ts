import { describe, expect, it } from "vitest";
import { buildXlsx, XLSX_MIME, buildXlsxBlob } from "../xlsx-lite";
interface Entry {
  name: string;
  data: Uint8Array;
  crc: number;
}
function readEntries(bytes: Uint8Array): Entry[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries: Entry[] = [];
  let pos = 0;
  while (pos + 30 <= bytes.length && dv.getUint32(pos, true) === 0x04034b50) {
    const crc = dv.getUint32(pos + 14, true);
    const size = dv.getUint32(pos + 18, true);
    const nameLen = dv.getUint16(pos + 26, true);
    const extraLen = dv.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const start = pos + 30 + nameLen + extraLen;
    entries.push({ name, data: bytes.subarray(start, start + size), crc });
    pos = start + size;
  }
  return entries;
}
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
describe("xlsx-lite", () => {
  const bytes = buildXlsx(
    "测漏报表",
    ["序号", "员工姓名", "完成率"],
    [
      [1, "张三", "100%"],
      [2, "李<四> & 王五", "0%"]
    ]
  );
  const entries = readEntries(bytes);
  const byName = new Map(entries.map(e => [e.name, e]));
  it("是合法 ZIP 头且含 5 个 OOXML 部件", () => {
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    expect([...byName.keys()].sort()).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/_rels/workbook.xml.rels",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml"
      ].sort()
    );
  });
  it("结尾有中央目录结束记录，条目数与实际一致", () => {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const eocd = bytes.length - 22;
    expect(dv.getUint32(eocd, true)).toBe(0x06054b50);
    expect(dv.getUint16(eocd + 10, true)).toBe(entries.length);
    expect(dv.getUint16(eocd + 20, true)).toBe(0);
  });
  it("表头与数据按行列写入，中文不丢", () => {
    const sheet = text(byName.get("xl/worksheets/sheet1.xml")!.data);
    expect(sheet).toContain(">序号<");
    expect(sheet).toContain(">员工姓名<");
    expect(sheet).toContain(">张三<");
    expect(sheet).toContain(">100%<");
  });
  it("XML 特殊字符被转义（否则 Excel 判损坏）", () => {
    const sheet = text(byName.get("xl/worksheets/sheet1.xml")!.data);
    expect(sheet).toContain("李&lt;四&gt; &amp; 王五");
    expect(sheet).not.toContain("李<四>");
  });
  it("数字写成数值单元格，文本写 inlineStr", () => {
    const sheet = text(byName.get("xl/worksheets/sheet1.xml")!.data);
    expect(sheet).toContain('<c r="A2"><v>1</v></c>');
    expect(sheet).toContain('<c r="B2" t="inlineStr"><is><t>张三</t></is></c>');
  });
  it("工作表名替换非法字符并截断到 31 字符", () => {
    const long = buildXlsx(`a/b:c*d?e[f]g\\h${"x".repeat(40)}`, ["h"], []);
    const workbook = text(
      readEntries(long).find(e => e.name === "xl/workbook.xml")!.data
    );
    const name = /<sheet name="([^"]*)"/.exec(workbook)![1];
    expect(name.length).toBe(31);
    expect(name.startsWith("a_b_c_d_e_f_g_h")).toBe(true);
  });
  it("空单元格跳过、空行不报错", () => {
    const sheet = text(
      readEntries(buildXlsx("s", ["a", "b"], [[null, "x"], []])).find(
        e => e.name === "xl/worksheets/sheet1.xml"
      )!.data
    );
    expect(sheet).toContain('<row r="2"><c r="B2"');
    expect(sheet).toContain('<row r="3"></row>');
  });
  it("buildXlsxBlob 用标准 xlsx MIME", () => {
    const blob = buildXlsxBlob("t", ["h"], [["v"]]);
    expect(blob.type).toBe(XLSX_MIME);
    expect(blob.size).toBeGreaterThan(0);
  });
});
