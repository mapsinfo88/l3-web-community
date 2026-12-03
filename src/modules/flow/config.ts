import {
  equipGroupMembers,
  equipJudgment,
  equipPlanDetail,
  equipPlanUpdate,
  equipState,
  equipUsersByDept,
  leakGroupMembers,
  leakJudgment,
  leakPlanDetail,
  leakPlanUpdate,
  leakState,
  leakUsersByDept,
  routingGroupMembers,
  routingInspectors,
  routingJudgment,
  routingPlanDetail,
  routingPlanUpdate,
  routingUsersByDept,
  type RawList,
  type RawRecord
} from "@/api/flow";
import type { Outcome } from "@/api/adapters/envelope";
export type DomainKey = "leak" | "equip" | "routing";
export interface Column {
  key: string;
  label: string;
}
export interface FlowAction {
  opId: string;
  path: string;
  label: string;
  params: string[];
  jsonKeys?: string[];
  liveWrite: boolean;
}
export interface FlowDomain {
  key: DomainKey;
  title: string;
  caveat: string;
  list: {
    label: string;
    columns: Column[];
    params?: {
      name: string;
      label: string;
      initial?: string;
    }[];
    load: (query: Record<string, string>) => Promise<Outcome<RawList>>;
    needNote?: string;
    uppercaseColumns: boolean;
    emptyNote: string;
  };
  planIdParam: string;
  planIdLabel: string;
  detail: (id: string) => Promise<Outcome<RawRecord>>;
  save: (form: Record<string, string>) => Promise<Outcome<string>>;
  fields: Column[];
  judgment: (taskId: string) => Promise<Outcome<string>>;
  people: {
    columns: Column[];
    sources: {
      id: string;
      label: string;
      param?: string;
      paramLabel: string;
      load: (value: string) => Promise<Outcome<RawList>>;
      note?: string;
    }[];
  };
  actions: FlowAction[];
}
function flowActions(n: {
  prefix: DomainKey;
  tail: string;
  taskVerb: "TaskAllot" | "TaskAssign";
  planId: string;
  planJson: string;
  allotJson: string;
  manParam: string;
}): FlowAction[] {
  const planJsonKeys = [n.planId, "taskId"];
  const allotJsonKeys = [n.planId, `${n.prefix}TaskId`, "taskId"];
  const op = (segment: string) => ({
    opId: `${n.prefix}.${segment}`,
    path: `/${n.prefix}/${segment}.mvc`
  });
  return [
    {
      ...op(`go2Submit${n.tail}Plan`),
      label: "提交进入审批",
      params: [n.planJson],
      jsonKeys: planJsonKeys,
      liveWrite: true
    },
    {
      ...op(`go2delete${n.tail}Plan`),
      label: "删除计划",
      params: [n.planJson],
      jsonKeys: planJsonKeys,
      liveWrite: true
    },
    {
      ...op(`go2generate${n.tail}Task`),
      label: "由计划生成任务单",
      params: [n.planId, "taskId"],
      liveWrite: true
    },
    {
      ...op(`go2Approval${n.tail}Plan`),
      label: "审批（同意/退回）",
      params: [n.planJson, "isSubmit", "approveReason"],
      jsonKeys: planJsonKeys,
      liveWrite: true
    },
    {
      ...op(`go2${n.tail}${n.taskVerb}`),
      label: "派工到人",
      params: [n.allotJson, n.manParam],
      jsonKeys: allotJsonKeys,
      liveWrite: true
    }
  ];
}
const thisMonth = new Date().toISOString().slice(0, 7);
const stateColumns = (timeKey: string): Column[] => [
  { key: "TaskId", label: "任务号" },
  { key: "LineObjID", label: "管线对象" },
  { key: "LineStatus", label: "状态" },
  { key: "LineColor", label: "线色" },
  { key: "LineWidth", label: "线宽" },
  { key: timeKey, label: "时间" }
];
const memberColumns: Column[] = [
  { key: "id", label: "账号 ID" },
  { key: "realName", label: "姓名" },
  { key: "userName", label: "登录名" }
];
export const FLOW_DOMAINS: Record<DomainKey, FlowDomain> = {
  leak: {
    key: "leak",
    title: "测漏计划",
    caveat: "本页按计划号查详情，暂不提供列表查询。",
    list: {
      label: "管线漏损状态点",
      columns: stateColumns("LeakTime"),
      params: [
        { name: "leaktime", label: "测漏月份", initial: thisMonth },
        { name: "username", label: "测漏人登录名" }
      ],
      load: q => leakState(q.leaktime, q.username),
      needNote: "测漏月份与测漏人登录名均为必填，登录名可直接输入后查询。",
      uppercaseColumns: true,
      emptyNote: "该月份该测漏人没有点位"
    },
    planIdParam: "leakPlanId",
    planIdLabel: "测漏计划号",
    detail: leakPlanDetail,
    save: leakPlanUpdate,
    fields: [
      { key: "planMan", label: "计划安排人员" },
      { key: "planMonth", label: "计划月份" },
      { key: "planBeginTimeString", label: "计划开始时间" },
      { key: "planEndTimeString", label: "计划结束时间" },
      { key: "leakArea", label: "位置" },
      { key: "leakLine", label: "管线" },
      { key: "mapScope", label: "地图范围" },
      { key: "leakTarget", label: "测漏对象" },
      { key: "leakContent", label: "测漏内容" }
    ],
    judgment: leakJudgment,
    people: {
      columns: memberColumns,
      sources: [
        {
          id: "group",
          label: "按班组",
          param: "groupId",
          paramLabel: "班组 ID",
          load: leakGroupMembers
        },
        {
          id: "dept",
          label: "按部门",
          param: "deptId",
          paramLabel: "部门 ID",
          load: leakUsersByDept
        }
      ]
    },
    actions: flowActions({
      prefix: "leak",
      tail: "Leak",
      taskVerb: "TaskAllot",
      planId: "leakPlanId",
      planJson: "leakPlanIdTaskIdJson",
      allotJson: "leakPlanIdleakTaskIdGzlTaskIdJson",
      manParam: "leakManId"
    })
  },
  equip: {
    key: "equip",
    title: "设施维护计划",
    caveat: "设备状态点当前没有数据；计划按计划号查详情，暂不提供列表查询。",
    list: {
      label: "设备管线状态点",
      columns: stateColumns("EquipTime"),
      params: [
        { name: "equiptime", label: "维护月份", initial: thisMonth },
        { name: "username", label: "设施维护人登录名" }
      ],
      load: q => equipState(q.equiptime, q.username),
      needNote:
        "equiptime/username 都是必填 query（contracts/equip.openapi.yaml）。" +
        "暂无 JSON 名册接口，手填登录名后再查。",
      uppercaseColumns: true,
      emptyNote: "当前没有状态点数据"
    },
    planIdParam: "equipPlanId",
    planIdLabel: "设备计划号",
    detail: equipPlanDetail,
    save: equipPlanUpdate,
    fields: [
      { key: "planMan", label: "计划安排人员" },
      { key: "planMonth", label: "计划月份" },
      { key: "planBeginTimeString", label: "计划开始时间" },
      { key: "planEndTimeString", label: "计划结束时间" },
      { key: "equipContent", label: "维护内容" },
      { key: "equipArea", label: "位置" },
      { key: "equipLine", label: "管线" },
      { key: "mapScope", label: "地图范围" },
      { key: "equipCount", label: "数量" }
    ],
    judgment: equipJudgment,
    people: {
      columns: memberColumns,
      sources: [
        {
          id: "group",
          label: "按班组",
          param: "groupId",
          paramLabel: "班组 ID",
          load: equipGroupMembers
        },
        {
          id: "dept",
          label: "按部门",
          param: "deptId",
          paramLabel: "部门 ID",
          load: equipUsersByDept
        }
      ]
    },
    actions: flowActions({
      prefix: "equip",
      tail: "Equip",
      taskVerb: "TaskAllot",
      planId: "equipPlanId",
      planJson: "equipPlanIdTaskIdJson",
      allotJson: "equipPlanIdEquipTaskIdGzlTaskIdJson",
      manParam: "equipManId"
    })
  },
  routing: {
    key: "routing",
    title: "巡检计划",
    caveat:
      "巡检域没有状态表（leak 有 clstatus、equip 有 eqstatus，巡检没有对应表），" +
      "列表位换成稽查班巡检员名单；计划列表仍缺 JSON 接口。",
    list: {
      label: "巡检员名单（getRoutingMans：稽查班第一组，无入参）",
      columns: memberColumns,
      load: () => routingInspectors(),
      uppercaseColumns: false,
      emptyNote: "稽查班第一组没有成员"
    },
    planIdParam: "routingPlanId",
    planIdLabel: "巡检计划号",
    detail: routingPlanDetail,
    save: routingPlanUpdate,
    fields: [
      { key: "routingMan", label: "巡检人" },
      { key: "routingType", label: "巡检类型" },
      { key: "planBeginTimeString", label: "计划开始时间" },
      { key: "planEndTimeString", label: "计划结束时间" },
      { key: "planCreateTimeString", label: "计划创建时间" },
      { key: "routingArea", label: "位置" },
      { key: "routingLine", label: "巡检线" },
      { key: "mapScope", label: "地图范围" }
    ],
    judgment: routingJudgment,
    people: {
      columns: memberColumns,
      sources: [
        {
          id: "all",
          label: "稽查班巡检员",
          paramLabel: "无需入参",
          load: () => routingInspectors(),
          note:
            "老派工下拉是 JSP 服务端渲染（routingTask.jsp:159 取 ${routingUsers}），" +
            "这条接口是巡检域唯一能拿到人的 JSON 来源"
        },
        {
          id: "group",
          label: "按班组",
          param: "groupId",
          paramLabel: "班组 ID",
          load: routingGroupMembers
        },
        {
          id: "dept",
          label: "按部门",
          param: "deptId",
          paramLabel: "部门 ID",
          load: routingUsersByDept
        }
      ]
    },
    actions: flowActions({
      prefix: "routing",
      tail: "Routing",
      taskVerb: "TaskAssign",
      planId: "routingPlanId",
      planJson: "routingPlanIdTaskIdJson",
      allotJson: "routingTaskIdAssignJson",
      manParam: "routingMan"
    })
  }
};
export const DOMAIN_ROUTES: Record<DomainKey, string> = {
  leak: "/leak/plan",
  equip: "/equip/plan",
  routing: "/routing/plan"
};
