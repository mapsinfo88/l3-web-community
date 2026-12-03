import { describe, expect, it } from "vitest";
import { foldOpenInitially, foldOpenOnCountChange } from "../fold";
describe("查询结果折叠区的开合规则", () => {
  it("从没查过 → 有结果：自动展开", () => {
    expect(foldOpenOnCountChange(false, null, 5)).toBe(true);
    expect(foldOpenOnCountChange(false, 0, 1)).toBe(true);
  });
  it("查过 0 条 → 再查有结果：仍然自动展开", () => {
    expect(foldOpenOnCountChange(false, 0, 12)).toBe(true);
  });
  it("结果清零：收起（空结果不占半屏）", () => {
    expect(foldOpenOnCountChange(true, 5, 0)).toBe(false);
    expect(foldOpenOnCountChange(true, 5, null)).toBe(false);
    expect(foldOpenOnCountChange(false, null, null)).toBe(false);
  });
  it("用户收起后换过滤档（条数变了但仍有结果）：保持收起", () => {
    expect(foldOpenOnCountChange(false, 10, 3)).toBe(false);
    expect(foldOpenOnCountChange(false, 10, 10)).toBe(false);
  });
  it("展开状态下换过滤档：保持展开", () => {
    expect(foldOpenOnCountChange(true, 10, 3)).toBe(true);
  });
  it("首次挂载：有结果就展开，没查过则折叠", () => {
    expect(foldOpenInitially(null)).toBe(false);
    expect(foldOpenInitially(0)).toBe(false);
    expect(foldOpenInitially(7)).toBe(true);
  });
});
