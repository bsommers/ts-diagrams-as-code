/**
 * Local copies of the three group flow engines of layout/flow.py, registered the way
 * that module registers them. The real `layout/flow.ts` arrives with the layout wave;
 * these let the group tests run the Python test cases for `flow()`, `verticalFlow()` etc.
 */
import { RelativeConstraint } from "../../src/elements.js";
import type { Element } from "../../src/elements.js";
import { registerGroupLayout } from "../../src/groups.js";
import type { Group, GroupLayoutEngine } from "../../src/groups.js";

function clearAuto(children: Element[]): void {
  for (const ch of children) ch.constraints = ch.constraints.filter((c) => !c.get("_auto_layout"));
}

export class VerticalFlowLayout implements GroupLayoutEngine {
  margin: number;
  align: string;
  mode = "vertical_flow";
  constructor(o: { margin?: number; align?: string } = {}) {
    this.margin = Number(o.margin ?? 20.0);
    this.align = o.align ?? "left";
  }
  apply(group: Group): void {
    const children = group.children;
    if (children.length === 0) return;
    clearAuto(children);
    for (let i = 1; i < children.length; i++) {
      children[i]!.constraints.push(
        new RelativeConstraint({ target: children[i - 1], direction: "below", margin: this.margin, align: this.align, autoLayout: true }),
      );
    }
  }
}

export class HorizontalFlowLayout implements GroupLayoutEngine {
  margin: number;
  align: string;
  mode = "horizontal_flow";
  constructor(o: { margin?: number; align?: string } = {}) {
    this.margin = Number(o.margin ?? 20.0);
    this.align = o.align ?? "top";
  }
  apply(group: Group): void {
    const children = group.children;
    if (children.length === 0) return;
    clearAuto(children);
    for (let i = 1; i < children.length; i++) {
      children[i]!.constraints.push(
        new RelativeConstraint({ target: children[i - 1], direction: "right", margin: this.margin, align: this.align, autoLayout: true }),
      );
    }
  }
}

export class GridLayout implements GroupLayoutEngine {
  columns: number;
  marginX: number;
  marginY: number;
  mode = "grid";
  constructor(o: { columns?: number; marginX?: number; marginY?: number } = {}) {
    this.columns = Math.max(1, Math.trunc(o.columns ?? 2));
    this.marginX = Number(o.marginX ?? 20.0);
    this.marginY = Number(o.marginY ?? 20.0);
  }
  apply(group: Group): void {
    const children = group.children;
    if (children.length === 0) return;
    clearAuto(children);
    const cols = this.columns;
    children.forEach((ch, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      if (col > 0) {
        ch.constraints.push(
          new RelativeConstraint({ target: children[idx - 1], direction: "right", margin: this.marginX, align: "top", autoLayout: true }),
        );
      }
      if (row > 0 && col === 0) {
        ch.constraints.push(
          new RelativeConstraint({ target: children[idx - cols], direction: "below", margin: this.marginY, align: "left", autoLayout: true }),
        );
      }
    });
  }
}

registerGroupLayout("vertical_flow", VerticalFlowLayout);
registerGroupLayout("vertical", VerticalFlowLayout);
registerGroupLayout("horizontal_flow", HorizontalFlowLayout);
registerGroupLayout("horizontal", HorizontalFlowLayout);
registerGroupLayout("grid", GridLayout);
