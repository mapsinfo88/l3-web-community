import { describe, expect, it } from "vitest";
import {
  EMPTY_ALARM_FORM,
  buildAlarmSaveForm,
  formFromRecord,
  idsParam,
  validateAlarmForm
} from "../alarmSetting/form";
const valid = {
  alarmCode: "ALM001",
  alarmName: "压力上限",
  alarmItem: "press",
  upperLimit: "100",
  lowerLimit: "10"
};
describe("报警设置校验：照老 checkData()", () => {
  it("五项全必填，缺哪项就点名哪项", () => {
    expect(validateAlarmForm({ ...EMPTY_ALARM_FORM })).toContain(
      "报警对象编码"
    );
    expect(validateAlarmForm({ ...valid, alarmItem: "  " })).toBe(
      "报警项不能为空"
    );
  });
  it("上限低于下限拒绝，等于或高于放行", () => {
    expect(
      validateAlarmForm({ ...valid, upperLimit: "5", lowerLimit: "10" })
    ).toBe("上限不能低于下限");
    expect(
      validateAlarmForm({ ...valid, upperLimit: "10", lowerLimit: "10" })
    ).toBeNull();
    expect(validateAlarmForm(valid)).toBeNull();
  });
  it("上下限必须能解析成数字（不做字符串比大小）", () => {
    expect(validateAlarmForm({ ...valid, upperLimit: "abc" })).toBe(
      "报警上限制、下限制必须是数字"
    );
  });
});
describe("报警设置 wire 表单：照老表单 serialize", () => {
  it("新增发五项、不带 settingId（后端缺省走 insert）", () => {
    expect(buildAlarmSaveForm(valid, null)).toEqual({
      upperLimit: "100",
      lowerLimit: "10",
      alarmCode: "ALM001",
      alarmName: "压力上限",
      alarmItem: "press"
    });
  });
  it("更新只发主键 + 上下限，编码/名称/报警项不重发", () => {
    expect(buildAlarmSaveForm(valid, 7)).toEqual({
      settingId: "7",
      upperLimit: "100",
      lowerLimit: "10"
    });
  });
  it("回显把数字转成输入框字符串，缺字段留空", () => {
    expect(
      formFromRecord({
        settingId: 7,
        alarmCode: "ALM001",
        alarmName: "压力上限",
        alarmItem: "press",
        upperLimit: 100,
        lowerLimit: 10
      })
    ).toEqual(valid);
    expect(formFromRecord({})).toEqual(EMPTY_ALARM_FORM);
  });
  it("批量删除的 settingIdString 逗号分隔", () => {
    expect(idsParam([1, 2, 3])).toBe("1,2,3");
    expect(idsParam([])).toBe("");
  });
});
