import { describe, expect, it } from "vitest";
import {
  buildCsv,
  csvCell,
  csvFileName,
  stampOf,
  type CsvColumn
} from "../csv";
const BOM = "\uFEFF";
const columns: CsvColumn[] = [
  { key: "station", label: "里程(m)" },
  { key: "point", label: "ID" }
];
describe("csvCell", () => {
  it("普通值原样输出", () => {
    expect(csvCell("节点A")).toBe("节点A");
    expect(csvCell(300)).toBe("300");
  });
  it("null 与 undefined 出空格子，不出字符串 null", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
  it("含逗号/引号/换行的按 RFC 4180 加引号，内部引号翻倍", () => {
    expect(csvCell("东,西")).toBe('"东,西"');
    expect(csvCell('说"DN300"')).toBe('"说""DN300"""');
    expect(csvCell("两\r\n行")).toBe('"两\r\n行"');
  });
});
describe("buildCsv", () => {
  it("带 BOM、用 CRLF、按列序取格子", () => {
    const csv = buildCsv(columns, [
      { station: "0.00", point: "S1" },
      { station: "12.50", point: "E1" }
    ]);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.split("\r\n")).toEqual([
      `${BOM}里程(m),ID`,
      "0.00,S1",
      "12.50,E1"
    ]);
  });
  it("缺列当空格子，多余的键忽略——表格列改了不会漏进文件", () => {
    const csv = buildCsv(columns, [{ station: "1.00", extra: "别管我" }]);
    expect(csv.split("\r\n")[1]).toBe("1.00,");
    expect(csv).not.toContain("别管我");
  });
  it("数字格子也收得下（分析结果表的行混着 number）", () => {
    const csv = buildCsv(columns, [{ station: 12.5, point: 7 }]);
    expect(csv.split("\r\n")[1]).toBe("12.5,7");
  });
  it("零行只剩表头", () => {
    expect(buildCsv(columns, [])).toBe(`${BOM}里程(m),ID`);
  });
});
describe("文件名", () => {
  it("时间戳是年月日时分，不带任何分隔符", () => {
    expect(stampOf(new Date(2026, 10, 12, 3, 5))).toBe("202611120305");
  });
  it("名字带得出是哪一次断面", () => {
    expect(csvFileName("纵断面-串链35段", new Date(2026, 10, 12, 3, 5))).toBe(
      "纵断面-串链35段-202611120305.csv"
    );
  });
});
