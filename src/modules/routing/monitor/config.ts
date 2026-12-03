import {
  routingInspectorPositions,
  routingInspectors,
  type RawList
} from "@/api/flow";
import { isFailure, type Outcome } from "@/api/adapters/envelope";
import { formatWireTime } from "@/modules/routing/track/config";
import { placeProjectedPoint } from "@/shared/gis/transform/localGrid";
const flatten = (raw: RawList): Record<string, unknown>[] =>
  (Array.isArray(raw) ? raw : [])
    .flatMap(item => (Array.isArray(item) ? item : [item]))
    .map(item => (item ?? {}) as Record<string, unknown>);
function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}
function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
export interface MonitorInspector {
  id: string;
  realName: string;
  userName: string;
}
export function normalizeInspectors(raw: RawList): MonitorInspector[] {
  return flatten(raw)
    .map(record => {
      const id = pick(record, ["id", "ID"]);
      const userName = pick(record, [
        "userName",
        "USERNAME",
        "user_name",
        "account",
        "ACCOUNT"
      ]);
      const realName = pick(record, [
        "realName",
        "REALNAME",
        "real_name",
        "name",
        "NAME"
      ]);
      const key = id ?? userName ?? realName;
      if (key === undefined) return null;
      return {
        id: String(id ?? key),
        userName: userName === undefined ? "" : String(userName),
        realName: realName === undefined ? "" : String(realName)
      };
    })
    .filter((item): item is MonitorInspector => item !== null);
}
export interface InspectorPosition {
  account: string;
  name: string;
  x: number;
  y: number;
  time: string;
  taskId: string;
}
export function normalizeInspectorPositions(raw: RawList): InspectorPosition[] {
  const points: InspectorPosition[] = [];
  flatten(raw).forEach(record => {
    const x = toNumber(pick(record, ["X", "x"]));
    const y = toNumber(pick(record, ["Y", "y"]));
    if (x === null || y === null) return;
    const account = pick(record, [
      "ACCOUNT",
      "account",
      "USERNAME",
      "userName"
    ]);
    const name = pick(record, ["NAME", "name", "REALNAME", "realName"]);
    const time = pick(record, ["TIME", "time", "timeString", "TIME_STRING"]);
    const taskId = pick(record, ["TASK_ID", "taskId"]);
    points.push({
      account: account === undefined ? "" : String(account),
      name: name === undefined ? "" : String(name),
      x,
      y,
      time: formatWireTime(time),
      taskId: taskId === undefined ? "" : String(taskId)
    });
  });
  return points;
}
export function positionKey(position: InspectorPosition): string {
  return position.account || `${position.x},${position.y}`;
}
export interface InspectorAnchor extends InspectorPosition {
  lng: number;
  lat: number;
  swapped: boolean;
  placeable: boolean;
}
export function toAnchors(positions: InspectorPosition[]): InspectorAnchor[] {
  return positions.map(position => ({
    ...position,
    ...placeProjectedPoint({ x: position.x, y: position.y })
  }));
}
export async function loadMonitorInspectors(): Promise<{
  inspectors: MonitorInspector[];
  error?: string;
}> {
  const outcome = await routingInspectors();
  if (isFailure(outcome)) return { inspectors: [], error: outcome.message };
  return { inspectors: normalizeInspectors(outcome.data) };
}
export async function loadMonitorPositions(
  signal?: AbortSignal
): Promise<Outcome<InspectorPosition[]>> {
  const outcome = await routingInspectorPositions(signal);
  if (isFailure(outcome)) return outcome;
  return { ...outcome, data: normalizeInspectorPositions(outcome.data) };
}
export const show = (value: unknown) =>
  value === null || value === undefined || value === "" ? "—" : String(value);
export function formatMeters(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return String(Number(value.toFixed(3)));
}
