import type { AlarmSettingRecord } from "@/api/system";
export interface AlarmFormValues {
  alarmCode: string;
  alarmName: string;
  alarmItem: string;
  upperLimit: string;
  lowerLimit: string;
}
export const ALARM_FIELDS: Array<{
  key: keyof AlarmFormValues;
  label: string;
}> = [
  { key: "alarmCode", label: "报警对象编码" },
  { key: "alarmName", label: "报警对象名称" },
  { key: "alarmItem", label: "报警项" },
  { key: "upperLimit", label: "报警上限制" },
  { key: "lowerLimit", label: "报警下限制" }
];
export const EMPTY_ALARM_FORM: AlarmFormValues = {
  alarmCode: "",
  alarmName: "",
  alarmItem: "",
  upperLimit: "",
  lowerLimit: ""
};
export function validateAlarmForm(values: AlarmFormValues): string | null {
  const missing = ALARM_FIELDS.filter(field => !values[field.key].trim()).map(
    field => field.label
  );
  if (missing.length > 0) return `${missing.join("、")}不能为空`;
  const upper = Number(values.upperLimit);
  const lower = Number(values.lowerLimit);
  if (!Number.isFinite(upper) || !Number.isFinite(lower))
    return "报警上限制、下限制必须是数字";
  if (upper < lower) return "上限不能低于下限";
  return null;
}
export function buildAlarmSaveForm(
  values: AlarmFormValues,
  settingId: number | null
): Record<string, string> {
  const form: Record<string, string> = {
    upperLimit: values.upperLimit.trim(),
    lowerLimit: values.lowerLimit.trim()
  };
  if (settingId === null) {
    form.alarmCode = values.alarmCode.trim();
    form.alarmName = values.alarmName.trim();
    form.alarmItem = values.alarmItem.trim();
  } else {
    form.settingId = String(settingId);
  }
  return form;
}
export function formFromRecord(record: AlarmSettingRecord): AlarmFormValues {
  return {
    alarmCode: record.alarmCode ?? "",
    alarmName: record.alarmName ?? "",
    alarmItem: record.alarmItem ?? "",
    upperLimit: record.upperLimit == null ? "" : String(record.upperLimit),
    lowerLimit: record.lowerLimit == null ? "" : String(record.lowerLimit)
  };
}
export function idsParam(ids: Array<number | string>): string {
  return ids.join(",");
}
