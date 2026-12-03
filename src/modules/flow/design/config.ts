export interface PaletteNode {
  type: string;
  label: string;
  className: string;
  group: string;
}
interface NodePreset {
  label: string;
  className: string;
}
const NODE_PRESETS: Record<string, NodePreset> = {
  startEvent: { label: "开始事件", className: "bpmn-icon-start-event-none" },
  userTask: { label: "用户任务", className: "bpmn-icon-user-task" },
  exclusiveGateway: {
    label: "排他网关",
    className: "bpmn-icon-gateway-xor"
  },
  inclusiveGateway: {
    label: "包容网关",
    className: "bpmn-icon-gateway-or"
  },
  parallelGateway: {
    label: "并行网关",
    className: "bpmn-icon-gateway-parallel"
  },
  endEvent: { label: "结束事件", className: "bpmn-icon-end-event-none" }
};
const TYPE_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(NODE_PRESETS).map(([type, preset]) => [type, preset.label])
);
export interface PaletteResult {
  entries: PaletteNode[];
  unknown: string[];
}
export function buildPalette(supportedNodes: string[]): PaletteResult {
  const entries: PaletteNode[] = [];
  const unknown: string[] = [];
  for (const type of supportedNodes) {
    const preset = NODE_PRESETS[type];
    if (!preset) {
      unknown.push(type);
      continue;
    }
    entries.push({
      type,
      label: preset.label,
      className: preset.className,
      group: type.endsWith("Gateway")
        ? "gateway"
        : type === "startEvent" || type === "endEvent"
          ? "event"
          : "task"
    });
  }
  return { entries, unknown };
}
export function nodeTypeLabel(type: string): string {
  return TYPE_LABEL[type] ?? type;
}
export type ConditionOperator = "==" | "!=";
export type ConditionValueKind = "string" | "number";
export interface ConditionParts {
  variable: string;
  operator: ConditionOperator;
  value: string;
  kind: ConditionValueKind;
}
const VARIABLE_RE = /^[A-Za-z_][A-Za-z0-9_.]*$/;
const CONDITION_RE =
  /^[${#]\{\s*([A-Za-z_][A-Za-z0-9_.]*)\s*(==|!=)\s*(?:"([^"]*)"|'([^']*)'|(-?\d+(?:\.\d+)?))\s*\}$/;
const CONSTANT_BOOL_RE = /^(?:[${#]\{)?\s*(?:true|false)\s*\}?$/;
export function isValidVariable(name: string): boolean {
  return VARIABLE_RE.test(name);
}
export function buildCondition(parts: ConditionParts): string {
  const variable = parts.variable.trim();
  if (!isValidVariable(variable)) {
    throw new Error("变量名只能由字母、数字、下划线、点组成，且不能以数字开头");
  }
  const value = parts.value.trim();
  if (parts.kind === "number") {
    if (!/^-?\d+(?:\.\d+)?$/.test(value)) {
      throw new Error("数值条件必须是数字");
    }
    return `\${${variable}${parts.operator}${value}}`;
  }
  if (value.includes('"')) {
    throw new Error("字符串值不能包含双引号（引擎条件不支持转义）");
  }
  return `\${${variable}${parts.operator}"${value}"}`;
}
export function parseCondition(expression: string): ConditionParts | null {
  const match = CONDITION_RE.exec(expression.trim());
  if (!match) return null;
  const quoted = match[3] ?? match[4];
  return {
    variable: match[1],
    operator: match[2] as ConditionOperator,
    value: quoted ?? match[5] ?? "",
    kind: quoted === undefined ? "number" : "string"
  };
}
export function isParsableCondition(expression: string): boolean {
  const e = expression.trim();
  if (e === "") return true;
  return parseCondition(e) !== null || CONSTANT_BOOL_RE.test(e);
}
export function xmlByteLength(xml: string): number {
  return new TextEncoder().encode(xml).length;
}
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}
export interface DiagramNodeInfo {
  id: string;
  type: string;
  name?: string;
  isStart?: boolean;
  isEnd?: boolean;
  isGateway?: boolean;
  isTask?: boolean;
  outgoing: string[];
  incoming: string[];
  defaultFlowId?: string;
}
export interface DiagramFlowInfo {
  id: string;
  sourceId: string;
  targetId: string;
  condition?: string;
}
export interface DiagramIssue {
  level: "error" | "warning";
  message: string;
}
export interface ValidationInput {
  nodes: DiagramNodeInfo[];
  flows: DiagramFlowInfo[];
  supportedNodes: string[];
}
function nodeLabel(node: DiagramNodeInfo): string {
  const name = node.name?.trim();
  return name ? `${node.name}（${node.id}）` : node.id;
}
export function validateDiagram(input: ValidationInput): DiagramIssue[] {
  const issues: DiagramIssue[] = [];
  const supported = new Set(input.supportedNodes);
  const flowById = new Map(input.flows.map(flow => [flow.id, flow]));
  for (const node of input.nodes) {
    if (!supported.has(node.type)) {
      issues.push({
        level: "error",
        message: `节点 ${nodeLabel(node)} 的类型 ${node.type} 不在引擎能力清单内，保存会被拒绝`
      });
    }
  }
  const starts = input.nodes.filter(node => node.isStart);
  if (starts.length === 0) {
    issues.push({
      level: "error",
      message: "缺少开始事件（startEvent），引擎无法启动该流程"
    });
  } else if (starts.length > 1) {
    issues.push({
      level: "warning",
      message: `有 ${starts.length} 个开始事件，引擎只取第一个；建议只保留一个`
    });
  }
  if (!input.nodes.some(node => node.isEnd)) {
    issues.push({
      level: "warning",
      message: "缺少结束事件（endEvent），流程可能无法正常结束"
    });
  }
  let forkCount = 0;
  for (const node of input.nodes) {
    const needsOut = node.isStart || node.isTask || node.isGateway;
    if (needsOut && node.outgoing.length === 0) {
      issues.push({
        level: "error",
        message: `节点 ${nodeLabel(node)} 没有出口连线，流程推进到此处会报错`
      });
    }
    if (node.isTask && node.outgoing.length > 1) {
      issues.push({
        level: "warning",
        message: `用户任务 ${nodeLabel(node)} 有 ${node.outgoing.length} 条出口：引擎当前只走第一条，若需并行请改用并行网关`
      });
    }
    if (!node.isGateway || node.outgoing.length <= 1) continue;
    const isFork =
      node.type === "inclusiveGateway" || node.type === "parallelGateway";
    if (isFork) forkCount += 1;
    if (node.type === "parallelGateway") continue;
    for (const flowId of node.outgoing) {
      const flow = flowById.get(flowId);
      if (!flow) continue;
      const condition = flow.condition?.trim() ?? "";
      const isDefault = node.defaultFlowId === flowId;
      if (!condition && !isDefault) {
        issues.push({
          level: "error",
          message: `网关 ${nodeLabel(node)} 的出口 ${flowId} 既没有条件也不是默认流，遇到它会推进失败`
        });
      }
      if (condition && !isParsableCondition(condition)) {
        issues.push({
          level: "error",
          message: `出口 ${flowId} 的条件「${condition}」超出引擎支持范围（只支持 \${变量=="值"} / \${变量!=值} / \${变量==数字} / \${true} 等常量布尔，\${} 与 #{} 两种定界符均可）`
        });
      }
    }
  }
  if (forkCount > 1) {
    issues.push({
      level: "warning",
      message: `检测到 ${forkCount} 个并行/包容分叉：引擎只支持单层并行，分支内再分叉会在运行时抛错（先后串联的并行块不受影响）`
    });
  }
  return issues;
}
export function splitIssues(issues: DiagramIssue[]): {
  errors: DiagramIssue[];
  warnings: DiagramIssue[];
} {
  return {
    errors: issues.filter(issue => issue.level === "error"),
    warnings: issues.filter(issue => issue.level === "warning")
  };
}
