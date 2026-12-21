/** Group flow layout engines decoupling layout algorithms from container elements. */
import { RelativeConstraint } from "../elements.js";
import type { Element } from "../elements.js";
import { registerGroupLayout } from "../groups.js";
import type { Group } from "../groups.js";

/** Protocol implemented by group flow layout engines. */
export interface GroupFlowLayout {
  /** Apply placement constraints to group children. */
  apply(group: Group): void;
}

function clearAuto(children: Element[]): void {
  for (const ch of children) ch.constraints = ch.constraints.filter((c) => !c.get("_auto_layout"));
}

/** Arranges group children top-to-bottom with specified margin and alignment. */
export class VerticalFlowLayout implements GroupFlowLayout {
  margin: number;
  /** `"center"`, `"left"` or `"right"`. */
  align: string;
  mode = "vertical_flow";

  constructor(options: { margin?: number; align?: string } = {}) {
    this.margin = Number(options.margin ?? 20.0);
    this.align = options.align ?? "left";
  }

  /** Replace the group's auto-layout constraints so each child sits below the previous one. */
  apply(group: Group): void {
    const children = group.children;
    if (children.length === 0) return;
    clearAuto(children);
    for (let i = 1; i < children.length; i++) {
      children[i]!.constraints.push(
        new RelativeConstraint({
          target: children[i - 1],
          direction: "below",
          margin: this.margin,
          align: this.align,
          autoLayout: true,
        }),
      );
    }
  }
}

/** Arranges group children left-to-right with specified margin and alignment. */
export class HorizontalFlowLayout implements GroupFlowLayout {
  margin: number;
  /** `"center"`, `"top"` or `"bottom"`. */
  align: string;
  mode = "horizontal_flow";

  constructor(options: { margin?: number; align?: string } = {}) {
    this.margin = Number(options.margin ?? 20.0);
    this.align = options.align ?? "top";
  }

  /** Replace the group's auto-layout constraints so each child sits right of the previous one. */
  apply(group: Group): void {
    const children = group.children;
    if (children.length === 0) return;
    clearAuto(children);
    for (let i = 1; i < children.length; i++) {
      children[i]!.constraints.push(
        new RelativeConstraint({
          target: children[i - 1],
          direction: "right",
          margin: this.margin,
          align: this.align,
          autoLayout: true,
        }),
      );
    }
  }
}

/** Arranges group children in a 2D grid of rows and columns. */
export class GridLayout implements GroupFlowLayout {
  columns: number;
  marginX: number;
  marginY: number;
  mode = "grid";

  constructor(options: { columns?: number; marginX?: number; marginY?: number } = {}) {
    this.columns = Math.max(1, Math.trunc(Number(options.columns ?? 2)));
    this.marginX = Number(options.marginX ?? 20.0);
    this.marginY = Number(options.marginY ?? 20.0);
  }

  /** Replace the group's auto-layout constraints so children fill a grid of `columns` columns, row by row. */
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
          new RelativeConstraint({
            target: children[idx - 1],
            direction: "right",
            margin: this.marginX,
            align: "top",
            autoLayout: true,
          }),
        );
      }
      if (row > 0) {
        if (col === 0) {
          ch.constraints.push(
            new RelativeConstraint({
              target: children[idx - cols],
              direction: "below",
              margin: this.marginY,
              align: "left",
              autoLayout: true,
            }),
          );
        }
      }
    });
  }
}

registerGroupLayout("vertical_flow", VerticalFlowLayout);
registerGroupLayout("vertical", VerticalFlowLayout);
registerGroupLayout("horizontal_flow", HorizontalFlowLayout);
registerGroupLayout("horizontal", HorizontalFlowLayout);
registerGroupLayout("grid", GridLayout);
