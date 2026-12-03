export interface DiagramReading {
  id: string;
  x: number;
  y: number;
  width: number;
  label: string;
  value: string;
  unit: string;
  history?: DiagramHistory;
}
export interface DiagramHistory {
  field: string;
  targetCode?: string;
}
export type DiagramState = "running" | "stopped" | "fault" | "unknown";
export interface DiagramStatus {
  id: string;
  x: number;
  y: number;
  label: string;
  state: DiagramState;
  stateText: string;
}
