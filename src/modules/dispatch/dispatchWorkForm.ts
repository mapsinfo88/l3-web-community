import type { WorkDomainKey } from "@/api/workQuery";
export type DispatchFieldKind =
  | "text"
  | "systemCode"
  | "number"
  | "select"
  | "textarea"
  | "operator"
  | "address"
  | "datetime"
  | "datetimerange";
export interface DispatchFieldOption {
  value: string;
  label: string;
}
export interface DispatchField {
  key: string;
  label: string;
  kind: DispatchFieldKind;
  params: string[];
  required?: boolean;
  placeholder?: string;
  unit?: string;
  options?: DispatchFieldOption[];
  fromEvent?: string;
  readonly?: boolean;
}
export interface DispatchFormConfig {
  title: string;
  fields: DispatchField[];
}
const LEVEL_OPTIONS: DispatchFieldOption[] = [
  { value: "1", label: "普通" },
  { value: "2", label: "急" },
  { value: "3", label: "紧急" }
];
const codeField: DispatchField = {
  key: "code",
  label: "单号",
  kind: "systemCode",
  params: ["code"],
  readonly: true,
  placeholder: "派单时由系统自动生成"
};
export function makeDispatchCode(now: Date = new Date()): string {
  const p = (n: number, len = 2) => String(n).padStart(len, "0");
  return (
    `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}` +
    `${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
  );
}
const operatorField: DispatchField = {
  key: "operator",
  label: "接单人",
  kind: "operator",
  params: ["operator"],
  required: true,
  placeholder: "先选接单班组，再选接单人"
};
export const dispatchFormConfigs: Record<WorkDomainKey, DispatchFormConfig> = {
  leak: {
    title: "测漏任务单",
    fields: [
      codeField,
      operatorField,
      {
        key: "leakAddr",
        label: "测漏位置",
        kind: "address",
        params: ["leakAddr", "LeakAddrX", "LeakAddrY"],
        placeholder: "输入作业位置，或点开下方位置卡地图选点"
      },
      {
        key: "eventLevel",
        label: "紧急程度",
        kind: "select",
        params: ["eventLevel"],
        options: LEVEL_OPTIONS,
        fromEvent: "eventLevel"
      },
      {
        key: "leakLimitTime",
        label: "时限",
        kind: "number",
        params: ["leakLimitTime"],
        unit: "小时",
        placeholder: "1"
      },
      {
        key: "eventdesc",
        label: "事件概况",
        kind: "textarea",
        params: ["eventdesc"],
        fromEvent: "eventDes"
      }
    ]
  },
  equip: {
    title: "设施维护单",
    fields: [
      codeField,
      operatorField,
      {
        key: "addr",
        label: "作业位置",
        kind: "address",
        params: ["addr", "addrX", "addrY"],
        placeholder: "输入作业位置，或点开下方位置卡地图选点"
      },
      {
        key: "eventLevel",
        label: "紧急程度",
        kind: "select",
        params: ["eventLevel"],
        options: LEVEL_OPTIONS,
        fromEvent: "eventLevel"
      },
      {
        key: "repairedLimit",
        label: "时限",
        kind: "number",
        params: ["repairedLimit"],
        unit: "小时",
        placeholder: "1"
      },
      {
        key: "accidDesc",
        label: "事件概况",
        kind: "textarea",
        params: ["accidDesc"],
        fromEvent: "eventDes"
      }
    ]
  },
  repair: {
    title: "抢修维护单",
    fields: [
      codeField,
      operatorField,
      {
        key: "addr",
        label: "抢修位置",
        kind: "address",
        params: ["addr", "addrX", "addrY"],
        placeholder: "输入作业位置，或点开下方位置卡地图选点"
      },
      {
        key: "repairLimittime",
        label: "时限",
        kind: "number",
        params: ["repairLimittime"],
        unit: "天",
        placeholder: "1"
      },
      {
        key: "eventLevel",
        label: "紧急程度",
        kind: "select",
        params: ["eventLevel"],
        options: LEVEL_OPTIONS,
        fromEvent: "eventLevel"
      },
      {
        key: "accDesc",
        label: "事件概况",
        kind: "textarea",
        params: ["accDesc"],
        fromEvent: "eventDes"
      }
    ]
  },
  illRunWater: {
    title: "违章跑水任务单",
    fields: [
      codeField,
      operatorField,
      {
        key: "addr",
        label: "跑水位置",
        kind: "address",
        params: ["addr", "addrX", "addrY"],
        placeholder: "输入作业位置，或点开下方位置卡地图选点"
      },
      {
        key: "eventLevel",
        label: "紧急程度",
        kind: "select",
        params: ["eventLevel"],
        options: LEVEL_OPTIONS,
        fromEvent: "eventLevel"
      },
      {
        key: "limittime",
        label: "时限",
        kind: "number",
        params: ["limittime"],
        unit: "小时",
        placeholder: "1"
      },
      {
        key: "accDesc",
        label: "事件概况",
        kind: "textarea",
        params: ["accDesc"],
        fromEvent: "eventDes"
      }
    ]
  },
  location: {
    title: "漏点定位任务单",
    fields: [
      codeField,
      operatorField,
      {
        key: "locationAddr",
        label: "定位地址",
        kind: "address",
        params: ["locationAddr", "locationAddrX", "locationAddrY"],
        placeholder: "输入定位地址，或点开下方位置卡地图选点"
      },
      {
        key: "limitHour",
        label: "时限",
        kind: "number",
        params: ["limitHour"],
        unit: "小时",
        placeholder: "1"
      }
    ]
  },
  waterSupply: {
    title: "停/通水维护单",
    fields: [
      codeField,
      operatorField,
      {
        key: "addr",
        label: "停水地点",
        kind: "address",
        params: ["addr", "addrX", "addrY"],
        placeholder: "输入作业位置，或点开下方位置卡地图选点"
      },
      {
        key: "valve",
        label: "阀门信息",
        kind: "text",
        params: ["valve"]
      },
      {
        key: "eventLevel",
        label: "紧急程度",
        kind: "select",
        params: ["eventLevel"],
        options: LEVEL_OPTIONS,
        fromEvent: "eventLevel"
      },
      {
        key: "cutwaterReason",
        label: "停水原因",
        kind: "text",
        params: ["cutwaterReason"]
      },
      {
        key: "planTime",
        label: "预约停水时间",
        kind: "datetimerange",
        params: ["planCutwateRtime", "planEndTime"]
      }
    ]
  }
};
export function dispatchForm(domain: WorkDomainKey): DispatchFormConfig {
  return dispatchFormConfigs[domain];
}
export function buildDispatchFormParams(
  domain: WorkDomainKey,
  values: Record<string, unknown>
): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (k: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return;
    const s = String(v);
    if (s) out[k] = s;
  };
  for (const field of dispatchForm(domain).fields) {
    const v = values[field.key];
    switch (field.kind) {
      case "address": {
        const [addrKey, xKey, yKey] = field.params;
        put(
          addrKey,
          (
            v as {
              addr?: string;
            }
          )?.addr ?? v
        );
        const coord =
          (v as {
            x?: number;
            y?: number;
          }) ?? {};
        put(xKey, coord.x);
        put(yKey, coord.y);
        break;
      }
      case "datetimerange": {
        const [startKey, endKey] = field.params;
        const range = Array.isArray(v) ? v : [];
        put(startKey, range[0]);
        put(endKey, range[1]);
        break;
      }
      case "operator":
        put(field.params[0], v);
        break;
      default:
        put(field.params[0], v);
    }
  }
  return out;
}
