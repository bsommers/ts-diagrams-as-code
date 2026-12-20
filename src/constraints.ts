/** Solves absolute and relative placement constraints for diagram elements. */
import { Anchor, Rect, pyStrRepr } from "./geometry.js";
import { TypeError_, ValueError } from "./errors.js";
import {
  AbsoluteConstraint,
  AlignConstraint,
  Constraint,
  DEPENDENT_TYPES,
  Element,
  RelativeConstraint,
  anchorFrom,
  constraintTargets,
  toConstraint,
} from "./elements.js";
import { Group } from "./groups.js";

export { AbsoluteConstraint, AlignConstraint, Constraint, RelativeConstraint, toConstraint };

function pyTypeName(x: unknown): string {
  if (x === null || x === undefined) return "NoneType";
  if (typeof x === "string") return "str";
  if (typeof x === "boolean") return "bool";
  if (typeof x === "number") return Number.isInteger(x) ? "int" : "float";
  if (Array.isArray(x)) return "list";
  return "dict";
}

/** Python `RuntimeError`, raised when constraints cannot all be resolved. */
export class RuntimeError extends Error {
  override name = "RuntimeError";
}

/** Python list repr of strings, as in `f"{unsolved}"`. */
function reprList(items: readonly string[]): string {
  return `[${items.map((s) => pyStrRepr(s)).join(", ")}]`;
}

/** Solves absolute and relative placement constraints for diagram elements. */
export class ConstraintSolver {
  elements: Element[] = [];

  /** Add elements (or arrays of elements) to the solver. */
  add(...elements: Array<Element | readonly Element[]>): void {
    for (const item of elements) {
      if (Array.isArray(item)) {
        for (const el of item) this.addSingle(el as Element);
      } else if (item instanceof Element) {
        this.addSingle(item);
      } else {
        throw new TypeError_(`Expected Element or sequence of Elements, got ${pyTypeName(item)}`);
      }
    }
  }

  private addSingle(el: Element): void {
    if (!(el instanceof Element)) {
      throw new TypeError_(`Expected Element, got ${pyTypeName(el)}`);
    }
    if (this.elements.some((existing) => existing.id === el.id)) {
      throw new ValueError(`Duplicate element id '${el.id}' detected in solver`);
    }
    this.elements.push(el);
  }

  /** Return every element, groups before their children, in declaration order. */
  allElements(): Element[] {
    const result: Element[] = [];
    const seen = new Map<string, Element>();

    const visit = (el: Element): void => {
      if (!(el instanceof Element)) {
        throw new TypeError_(`Expected Element, got ${pyTypeName(el)}`);
      }
      const prior = seen.get(el.id);
      if (prior !== undefined) {
        if (prior !== el) throw new ValueError(`Duplicate element id '${el.id}' detected in solver`);
        return;
      }
      seen.set(el.id, el);
      result.push(el);
      if (el instanceof Group) {
        for (const child of el.children) visit(child);
      }
    };

    for (const root of this.elements) visit(root);
    return result;
  }

  /** Alias of {@link allElements} (Python `_collect_all_elements`). */
  collectAllElements(): Element[] {
    return this.allElements();
  }

  /** Resolve all element constraints iteratively with hierarchical group support. */
  solve(strict: boolean = true): void {
    const allElements = this.allElements();
    const solved = new Set<Element>();

    // Step 1: Resolve absolute constraints for non-group elements or empty groups
    for (const el of allElements) {
      const hasChildren = el instanceof Group && el.children.length > 0;
      if (hasChildren) continue;
      const hasRel = el.constraints.some((c) => DEPENDENT_TYPES.includes(c.getItem("type") as string));
      for (const c of el.constraints) {
        if (c.getItem("type") === "absolute") {
          this.applyAbsolute(el, c);
          if (!hasRel) solved.add(el);
          break;
        }
      }
    }

    // Step 2: Unconstrained elements retain initial bounds without error
    for (const el of allElements) {
      if (solved.has(el)) continue;
      const hasChildren = el instanceof Group && el.children.length > 0;
      if (el.constraints.length === 0 && !hasChildren) solved.add(el);
    }

    // Step 3: Multi-pass iterative resolution for relative constraints and group auto-bounds
    const maxIters = allElements.length * 4 + 20;
    for (let iter = 0; iter < maxIters; iter++) {
      let progress = false;

      // 3a: Auto-bound any group whose children are all solved
      for (const el of allElements) {
        if (!(el instanceof Group) || el.children.length === 0) continue;
        if (el.children.every((ch) => solved.has(ch))) {
          if (!solved.has(el)) {
            el.calculateBounds();
            const absConstraints = el.constraints.filter((c) => c.getItem("type") === "absolute");
            const relConstraints = el.constraints.filter((c) => DEPENDENT_TYPES.includes(c.getItem("type") as string));
            if (absConstraints.length > 0) {
              this.applyAbsolute(el, absConstraints[0]!);
              solved.add(el);
              progress = true;
            } else if (relConstraints.length === 0) {
              solved.add(el);
              progress = true;
            }
          }
        }
      }

      // 3b: Resolve relative directional and alignment constraints
      for (const el of allElements) {
        if (solved.has(el)) continue;
        if (el instanceof Group && el.children.length > 0) {
          if (!el.children.every((ch) => solved.has(ch))) continue;
        }
        const relList = el.constraints.filter((c) => DEPENDENT_TYPES.includes(c.getItem("type") as string));
        if (relList.length === 0) continue;
        if (relList.every((c) => constraintTargets(c).every((t) => solved.has(t as Element)))) {
          for (const c of relList) {
            const ctype = c.getItem("type");
            if (ctype === "relative_dir") {
              this.applyRelative(
                el,
                c.getItem("target") as Element,
                c.getItem("direction") as string,
                c.getItem("margin") as number,
                c.getItem("align") as string,
              );
            } else if (ctype === "align") {
              this.applyAlign(
                el,
                c.getItem("target") as Element,
                c.get("align", "center") as string,
                c.get("axis", "horizontal") as string,
              );
            } else if (ctype === "inside") {
              this.applyInside(el, c);
            } else if (ctype === "span") {
              this.applySpan(el, c);
            }
          }
          solved.add(el);
          progress = true;
        }
      }

      if (!progress) break;
    }

    const unsolved = allElements.filter((e) => !solved.has(e)).map((e) => e.id);
    if (unsolved.length > 0 && strict) {
      throw new RuntimeError(`Unresolved constraints for elements: ${reprList(unsolved)}`);
    }
  }

  /** Apply absolute positioning constraint with anchor offset. */
  private applyAbsolute(el: Element, c: Constraint): void {
    const x = Number(c.getItem("x"));
    const y = Number(c.getItem("y"));
    const anchor = anchorFrom(c.get("anchor", Anchor.TOP_LEFT));
    const offset = new Rect(0.0, 0.0, el.bounds.width, el.bounds.height).getAnchor(anchor);
    const targetX = x - offset.x;
    const targetY = y - offset.y;
    const dx = targetX - el.bounds.x;
    const dy = targetY - el.bounds.y;
    el.translate(dx, dy);
  }

  /** Pin an anchor of `el` to the same anchor of its container, plus an offset. */
  private applyInside(el: Element, c: Constraint): void {
    const anchor = anchorFrom(c.get("anchor", Anchor.CENTER));
    const want = (c.getItem("target") as Element).bounds.getAnchor(anchor);
    const have = el.bounds.getAnchor(anchor);
    el.translate(
      want.x + Number(c.get("dx", 0.0)) - have.x,
      want.y + Number(c.get("dy", 0.0)) - have.y,
    );
  }

  /** Stretch `el` along one side of the box around its two targets. */
  private applySpan(el: Element, c: Constraint): void {
    let box = (c.getItem("target") as Element).bounds;
    if (c.get("other") !== null && c.get("other") !== undefined) {
      box = box.union((c.get("other") as Element).bounds);
    }
    const side = c.get("side", "right") as string;
    const gap = Number(c.get("gap", 8.0));
    const setLength = (el as unknown as { setLength?: (n: number) => void }).setLength;
    const resize = typeof setLength === "function" ? (n: number): void => setLength.call(el, n) : null;
    let x: number;
    let y: number;
    if (side === "left" || side === "right") {
      if (resize !== null) resize(box.height);
      x = side === "right" ? box.right + gap : box.left - gap - el.bounds.width;
      y = box.top + (box.height - el.bounds.height) / 2.0;
    } else {
      if (resize !== null) resize(box.width);
      x = box.left + (box.width - el.bounds.width) / 2.0;
      y = side === "bottom" ? box.bottom + gap : box.top - gap - el.bounds.height;
    }
    el.translate(x - el.bounds.x, y - el.bounds.y);
  }

  /** Calculate element bounds relative to a target element and translate. */
  private applyRelative(el: Element, target: Element, direction: string, margin: number, align: string): void {
    const tb = target.bounds;
    const w = el.bounds.width;
    const h = el.bounds.height;
    let x: number;
    let y: number;

    if (direction === "right") {
      x = tb.right + margin;
      if (align === "center") y = tb.top + (tb.height - h) / 2.0;
      else if (align === "top") y = tb.top;
      else if (align === "bottom") y = tb.bottom - h;
      else throw new ValueError(`Unknown align for ${direction}: ${align}`);
    } else if (direction === "left") {
      x = tb.left - margin - w;
      if (align === "center") y = tb.top + (tb.height - h) / 2.0;
      else if (align === "top") y = tb.top;
      else if (align === "bottom") y = tb.bottom - h;
      else throw new ValueError(`Unknown align for ${direction}: ${align}`);
    } else if (direction === "below") {
      y = tb.bottom + margin;
      if (align === "center") x = tb.left + (tb.width - w) / 2.0;
      else if (align === "left") x = tb.left;
      else if (align === "right") x = tb.right - w;
      else throw new ValueError(`Unknown align for ${direction}: ${align}`);
    } else if (direction === "above") {
      y = tb.top - margin - h;
      if (align === "center") x = tb.left + (tb.width - w) / 2.0;
      else if (align === "left") x = tb.left;
      else if (align === "right") x = tb.right - w;
      else throw new ValueError(`Unknown align for ${direction}: ${align}`);
    } else {
      throw new ValueError(`Unknown direction: ${direction}`);
    }

    const dx = x - el.bounds.x;
    const dy = y - el.bounds.y;
    el.translate(dx, dy);
  }

  /** Align element bounds relative to a target element along the given axis. */
  private applyAlign(el: Element, target: Element, align: string, axis: string = "horizontal"): void {
    const tb = target.bounds;
    const w = el.bounds.width;
    const h = el.bounds.height;
    let dx = 0.0;
    let dy = 0.0;

    if (align === "center") {
      if (axis === "horizontal" || axis === "x" || axis === "both") dx = tb.left + (tb.width - w) / 2.0 - el.bounds.x;
      if (axis === "vertical" || axis === "y" || axis === "both") dy = tb.top + (tb.height - h) / 2.0 - el.bounds.y;
    } else if (align === "left") {
      dx = tb.left - el.bounds.x;
    } else if (align === "right") {
      dx = tb.right - w - el.bounds.x;
    } else if (align === "top") {
      dy = tb.top - el.bounds.y;
    } else if (align === "bottom") {
      dy = tb.bottom - h - el.bounds.y;
    } else {
      throw new ValueError(`Unknown align: ${align}`);
    }

    el.translate(dx, dy);
  }
}
