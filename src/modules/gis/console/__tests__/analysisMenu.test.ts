import { describe, expect, it } from "vitest";
import {
  ANALYSIS_MENU,
  PLANNED_ANALYSIS_ITEMS,
  PREREQ_OWNER_LABEL
} from "../analysisMenu";
describe("空间分析能力清单", () => {
  it("10 项一项不少、编号连续", () => {
    expect(ANALYSIS_MENU).toHaveLength(10);
    expect(ANALYSIS_MENU.map(item => item.code)).toEqual([
      "4.1.6.1",
      "4.1.6.2",
      "4.1.6.3",
      "4.1.6.4",
      "4.1.6.5",
      "4.1.6.6",
      "4.1.6.7",
      "4.1.6.8",
      "4.1.6.9",
      "4.1.6.10"
    ]);
  });
  it("9 项就绪 + 1 项待接入", () => {
    expect(ANALYSIS_MENU.filter(item => item.status === "ready")).toHaveLength(
      9
    );
    expect(PLANNED_ANALYSIS_ITEMS).toHaveLength(1);
    expect(PLANNED_ANALYSIS_ITEMS.map(item => item.code)).toEqual(["4.1.6.4"]);
  });
  it("范围拆迁为就绪项，基础地理页签的缺口明示", () => {
    const item = ANALYSIS_MENU.find(row => row.code === "4.1.6.10");
    expect(item?.status).toBe("ready");
    expect(item?.design ?? "").toMatch(/管线数据/);
    expect(item?.impl ?? "").toMatch(/仍欠后端/);
    expect(item?.dataNeed ?? "").toMatch(/gis_resl500/);
  });
  it("每项都有口径与数据现状；已实现写落点，未实现写阻塞点", () => {
    for (const item of ANALYSIS_MENU) {
      expect(item.title, `${item.code} 缺标题`).toBeTruthy();
      expect(item.design, `${item.code} 缺算法要点`).toBeTruthy();
      expect(item.dataNeed, `${item.code} 缺数据现状`).toBeTruthy();
      if (item.status === "ready") {
        expect(item.impl, `${item.code} 缺实现落点`).toBeTruthy();
        expect(item.blocker).toBeUndefined();
      } else {
        expect(item.blocker, `${item.code} 缺阻塞点`).toBeTruthy();
        expect(item.impl).toBeUndefined();
      }
    }
  });
  it("待接入项拆出了带责任方的前置条件，且写清前端能先做的那段", () => {
    for (const item of PLANNED_ANALYSIS_ITEMS) {
      const rows = item.prereq ?? [];
      expect(rows.length, `${item.code} 前置条件没拆`).toBeGreaterThanOrEqual(
        3
      );
      for (const row of rows) {
        expect(
          PREREQ_OWNER_LABEL[row.owner],
          `${item.code} 责任方非法`
        ).toBeTruthy();
        expect(row.text, `${item.code} 前置条件空文案`).toBeTruthy();
      }
      expect(
        rows.some(row => row.owner === "frontend"),
        `${item.code} 没写前端能先做什么`
      ).toBe(true);
    }
  });
  it("数据现状落到具体库对象，不再笼统写「数据没交付」", () => {
    for (const item of PLANNED_ANALYSIS_ITEMS) {
      expect(item.dataNeed, `${item.code} 数据现状没指名库对象`).toMatch(
        /sde\.|jsline|jspoint|gis_[a-z0-9_]+|SUR_DATE|stats\//
      );
      expect(item.blocker, `${item.code} 阻塞点仍在说数据没交付`).not.toMatch(
        /前置数据没交付|数据未交付|缺消防栓|缺.{0,4}点位数据/
      );
    }
  });
  it("已实现项写明分析口径", () => {
    for (const code of ["4.1.6.2", "4.1.6.7", "4.1.6.10"]) {
      const item = ANALYSIS_MENU.find(row => row.code === code);
      expect(item?.design, `${code} 缺口径描述`).toMatch(/口径/);
    }
    for (const item of ANALYSIS_MENU) {
      const texts = [
        item.design,
        item.dataNeed,
        item.impl ?? "",
        item.blocker ?? "",
        ...(item.prereq ?? []).map(row => row.text)
      ];
      for (const text of texts) {
        expect(text, `${item.code} 文案含占位断言`).not.toMatch(
          /无口径可抄|该项未实现/
        );
      }
    }
  });
  it("阻塞点是一句话（选择屏行内直出），且文案里不残留 markdown 记号", () => {
    for (const item of PLANNED_ANALYSIS_ITEMS) {
      expect(
        [...(item.blocker ?? "")].length,
        `${item.code} 阻塞点太长`
      ).toBeLessThanOrEqual(64);
      const texts = [
        item.design,
        item.dataNeed,
        item.blocker ?? "",
        ...(item.prereq ?? []).map(row => row.text)
      ];
      for (const text of texts) {
        expect(
          text,
          `${item.code} 文案里有 markdown 粗体，会原样显示`
        ).not.toMatch(/\*\*[^*]+\*\*/);
      }
    }
  });
});
