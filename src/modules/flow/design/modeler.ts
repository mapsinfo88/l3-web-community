import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn.css";
import type ModelerType from "bpmn-js/lib/Modeler";
import type ViewerType from "bpmn-js/lib/Viewer";
import type { PaletteNode } from "./config";
interface PaletteLike {
  registerProvider(provider: unknown): void;
}
interface CreateLike {
  start(event: Event, shape: unknown): void;
}
interface ElementFactoryLike {
  createShape(attrs: Record<string, unknown>): unknown;
}
interface ToolLike {
  activateHand?(event: Event): void;
  activateSelection?(event: Event): void;
  start?(event: Event): void;
}
interface PaletteEntry {
  group: string;
  className: string;
  title: string;
  action: {
    click(event: Event): void;
    dragstart?(event: Event): void;
  };
}
function bpmnType(type: string): string {
  return `bpmn:${type.charAt(0).toUpperCase()}${type.slice(1)}`;
}
function makePaletteProvider(nodes: PaletteNode[]) {
  return class EnginePaletteProvider {
    static $inject = [
      "palette",
      "create",
      "elementFactory",
      "handTool",
      "lassoTool",
      "spaceTool",
      "globalConnect"
    ];
    private readonly create: CreateLike;
    private readonly elementFactory: ElementFactoryLike;
    private readonly handTool: ToolLike;
    private readonly lassoTool: ToolLike;
    private readonly spaceTool: ToolLike;
    private readonly globalConnect: ToolLike;
    constructor(
      palette: PaletteLike,
      create: CreateLike,
      elementFactory: ElementFactoryLike,
      handTool: ToolLike,
      lassoTool: ToolLike,
      spaceTool: ToolLike,
      globalConnect: ToolLike
    ) {
      this.create = create;
      this.elementFactory = elementFactory;
      this.handTool = handTool;
      this.lassoTool = lassoTool;
      this.spaceTool = spaceTool;
      this.globalConnect = globalConnect;
      palette.registerProvider(this);
    }
    getPaletteEntries(): Record<string, PaletteEntry> {
      const actions: Record<string, PaletteEntry> = {
        "hand-tool": {
          group: "tools",
          className: "bpmn-icon-hand-tool",
          title: "抓手（拖动画布）",
          action: {
            click: event => this.handTool.activateHand?.(event)
          }
        },
        "space-tool": {
          group: "tools",
          className: "bpmn-icon-space-tool",
          title: "空格工具（拉伸/压缩画布）",
          action: {
            click: event => this.spaceTool.activateSelection?.(event)
          }
        },
        "lasso-tool": {
          group: "tools",
          className: "bpmn-icon-lasso-tool",
          title: "套索选择",
          action: {
            click: event => this.lassoTool.activateSelection?.(event)
          }
        },
        "global-connect-tool": {
          group: "tools",
          className: "bpmn-icon-connection-multi",
          title: "连线工具",
          action: {
            click: event => this.globalConnect.start?.(event)
          }
        }
      };
      for (const node of nodes) {
        const createListener = (event: Event) => {
          const shape = this.elementFactory.createShape({
            type: bpmnType(node.type)
          });
          this.create.start(event, shape);
        };
        actions[`create.${node.type}`] = {
          group: node.group,
          className: node.className,
          title: node.label,
          action: { click: createListener, dragstart: createListener }
        };
      }
      return actions;
    }
  };
}
export const L3_MODDLE = {
  name: "L3",
  uri: "http://l3water.local/bpm",
  prefix: "l3",
  xml: { tagAlias: "lowerCase" },
  types: [
    {
      name: "Assignee",
      superClass: ["Element"],
      properties: [
        { name: "type", isAttr: true, type: "String" },
        { name: "value", isAttr: true, type: "String" }
      ]
    },
    {
      name: "Countersign",
      superClass: ["Element"],
      properties: [
        { name: "mode", isAttr: true, type: "String" },
        { name: "ratio", isAttr: true, type: "String" },
        { name: "type", isAttr: true, type: "String" },
        { name: "value", isAttr: true, type: "String" }
      ]
    },
    {
      name: "Variables",
      superClass: ["Element"],
      properties: [{ name: "values", type: "Variable", isMany: true }]
    },
    {
      name: "Variable",
      superClass: ["Element"],
      properties: [
        { name: "name", isAttr: true, type: "String" },
        { name: "value", isAttr: true, type: "String" }
      ]
    },
    {
      name: "Overdue",
      superClass: ["Element"],
      properties: [
        { name: "days", isAttr: true, type: "String" },
        { name: "users", isAttr: true, type: "String" }
      ]
    }
  ]
};
export async function createModeler(
  container: HTMLElement,
  nodes: PaletteNode[]
): Promise<ModelerType> {
  const { default: Modeler } = await import("bpmn-js/lib/Modeler");
  return new Modeler({
    container,
    additionalModules: [
      {
        paletteProvider: ["type", makePaletteProvider(nodes)]
      }
    ],
    moddleExtensions: { l3: L3_MODDLE }
  });
}
export async function createViewer(
  container: HTMLElement
): Promise<ViewerType> {
  const { default: Viewer } = await import("bpmn-js/lib/Viewer");
  return new Viewer({ container, moddleExtensions: { l3: L3_MODDLE } });
}
