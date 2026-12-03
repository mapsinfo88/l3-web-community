import { systemGroupList } from "@/api/system";
import {
  equipGroupMembers,
  equipState,
  leakGroupMembers,
  leakState,
  type RawList
} from "@/api/flow";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
export type StateDomain = "leak" | "equip";
export interface StateDomainMeta {
  title: string;
  opId: string;
  path: string;
  service: string;
  personLabel: string;
  monthLabel: string;
  dateLabel: string;
  timeLabel: string;
  doneLabel: string;
  groupType: string;
  groupLabel: string;
  table: string;
  emptyNote: string;
}
export const stateDomainMeta: Record<StateDomain, StateDomainMeta> = {
  leak: {
    title: "测漏查询",
    opId: "leak.leakstate",
    path: "/leak/leakstate.mvc",
    service: "leak-service",
    personLabel: "测漏人",
    monthLabel: "测漏月份",
    dateLabel: "测漏日期",
    timeLabel: "测漏时间",
    doneLabel: "已测",
    groupType: "jishuban",
    groupLabel: "技术班组",
    table: "clstatus",
    emptyNote: "该月份该测漏人没有点位"
  },
  equip: {
    title: "设施维护状态",
    opId: "equip.equipstate",
    path: "/equip/equipstate.mvc",
    service: "equip-service",
    personLabel: "设施维护人",
    monthLabel: "设施维护月份",
    dateLabel: "设施维护日期",
    timeLabel: "设施维护时间",
    doneLabel: "已维护",
    groupType: "zhamenban",
    groupLabel: "闸门班",
    table: "eqstatus",
    emptyNote: "当前没有状态点数据"
  }
};
export interface StateRosterUser {
  id: string;
  userName: string;
  realName: string;
}
export interface StatePoint {
  lineObjId: string;
  lineStatus: string;
  lineColor: string;
  lineWidth: number;
  time: string;
  taskId: string;
}
const flatten = (raw: RawList): Record<string, unknown>[] =>
  (Array.isArray(raw) ? raw : [])
    .flatMap(item => (Array.isArray(item) ? item : [item]))
    .map(item => (item ?? {}) as Record<string, unknown>);
function pick(
  record: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") {
      return String(value);
    }
  }
  return undefined;
}
function toNumber(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
export function normalizeRoster(raw: RawList): StateRosterUser[] {
  const seen = new Set<string>();
  const users: StateRosterUser[] = [];
  for (const record of flatten(raw)) {
    const userName = pick(record, [
      "userName",
      "USERNAME",
      "user_name",
      "username",
      "account",
      "ACCOUNT"
    ]);
    if (!userName || seen.has(userName)) continue;
    seen.add(userName);
    users.push({
      id: pick(record, ["id", "ID"]) ?? userName,
      userName,
      realName:
        pick(record, ["realName", "REALNAME", "real_name", "name", "NAME"]) ??
        userName
    });
  }
  return users.sort(
    (left, right) =>
      left.realName.localeCompare(right.realName, "zh-Hans-CN") ||
      left.userName.localeCompare(right.userName)
  );
}
export function formatStateTime(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const text = String(value);
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(text);
  return match ? `${match[1]} ${match[2]}` : text;
}
export function normalizeStatePoints(raw: RawList): StatePoint[] {
  const points: StatePoint[] = [];
  for (const record of flatten(raw)) {
    const lineObjId = pick(record, [
      "LineObjID",
      "lineobjid",
      "lineObjId",
      "line_obj_id",
      "ObjectID",
      "objectid"
    ]);
    if (!lineObjId) continue;
    const lineStatus =
      pick(record, ["LineStatus", "linestatus", "lineStatus", "status"]) ?? "";
    points.push({
      lineObjId,
      lineStatus,
      lineColor:
        pick(record, ["LineColor", "linecolor", "lineColor", "color"]) ?? "",
      lineWidth:
        toNumber(
          pick(record, ["LineWidth", "linewidth", "lineWidth", "width"])
        ) ?? 3,
      time: formatStateTime(
        pick(record, [
          "LeakTime",
          "leaktime",
          "leakTime",
          "EquipTime",
          "equiptime",
          "equipTime",
          "time",
          "TIME"
        ])
      ),
      taskId: pick(record, ["TaskId", "taskId", "taskid", "TASK_ID"]) ?? ""
    });
  }
  return points.sort((left, right) => right.time.localeCompare(left.time));
}
export const isDoneStatus = (status: string): boolean => status === "1";
const CHINESE_COLOR_NAMES: Record<string, string> = {
  红色: "red",
  绿色: "green",
  蓝色: "blue",
  黄色: "yellow",
  橙色: "orange",
  黑色: "black",
  白色: "white",
  灰色: "gray",
  紫色: "purple"
};
const NAMED_COLORS = new Set([
  "red",
  "green",
  "blue",
  "orange",
  "yellow",
  "black",
  "white",
  "gray",
  "grey",
  "purple",
  "cyan",
  "magenta",
  "lime",
  "navy",
  "teal",
  "maroon",
  "olive",
  "silver"
]);
export function safeLineColor(value: string, done: boolean): string {
  const raw = value.trim();
  const text = CHINESE_COLOR_NAMES[raw] ?? raw;
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text)) return text;
  if (
    /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(
      text
    )
  )
    return text;
  const lower = text.toLowerCase();
  if (NAMED_COLORS.has(lower)) return lower;
  return done ? "#1f9d6b" : "#c0c4cc";
}
export function safeLineWidth(value: number): number {
  if (!Number.isFinite(value)) return 3;
  return Math.min(10, Math.max(1, Math.round(value)));
}
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
export function matchStateGroup(
  domain: StateDomain,
  group: {
    groupType?: string | null;
    groupName?: string;
  }
): boolean {
  const meta = stateDomainMeta[domain];
  const type = String(group.groupType ?? "")
    .trim()
    .toLowerCase();
  const name = String(group.groupName ?? "");
  if (type === meta.groupType) return true;
  return domain === "leak" ? name.includes("技术班") : name.includes("闸门");
}
export async function loadStateRoster(
  domain: StateDomain,
  signal?: AbortSignal
): Promise<{
  users: StateRosterUser[];
  error?: string;
  groupsFound: boolean;
}> {
  const groupsOutcome = await systemGroupList({}, signal);
  if (isFailure(groupsOutcome)) {
    return { users: [], error: groupsOutcome.message, groupsFound: false };
  }
  const groups = groupsOutcome.data.filter(
    group => group.groupId && matchStateGroup(domain, group)
  );
  if (groups.length === 0) return { users: [], groupsFound: false };
  const loader = domain === "leak" ? leakGroupMembers : equipGroupMembers;
  const results = await Promise.all(
    groups.map(group => loader(String(group.groupId)))
  );
  let firstError = "";
  const merged: Record<string, unknown>[] = [];
  for (const result of results) {
    if (isFailure(result)) {
      firstError ||= result.message;
      continue;
    }
    const raw = Array.isArray(result.data) ? result.data : [];
    for (const item of raw) {
      if (Array.isArray(item)) merged.push(...item);
      else if (item) merged.push(item as Record<string, unknown>);
    }
  }
  const users = normalizeRoster(merged);
  return users.length > 0
    ? { users, groupsFound: true }
    : { users, error: firstError || undefined, groupsFound: true };
}
export async function loadStatePoints(
  domain: StateDomain,
  month: string,
  userName: string,
  signal?: AbortSignal
): Promise<Outcome<StatePoint[]>> {
  const outcome =
    domain === "leak"
      ? await leakState(month, userName, signal)
      : await equipState(month, userName, signal);
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalizeStatePoints(outcome.data) };
}
