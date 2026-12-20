/**
 * Stack of diagrams whose build block is currently open.
 *
 * Elements look up the active diagram here instead of importing `diagram`,
 * which sits above them. Python's `with Diagram(...) as d:` becomes a callback:
 * the Diagram wave wraps its builder callback in {@link withDiagram}, or calls
 * {@link push} and {@link pop} itself (`pop` in a `finally`).
 */

const ACTIVE: unknown[] = [];

/** Make `diagram` the innermost active diagram. */
export function push(diagram: unknown): void {
  ACTIVE.push(diagram);
}

/** Remove `diagram` if it is the innermost active diagram. */
export function pop(diagram: unknown): void {
  if (ACTIVE.length > 0 && ACTIVE[ACTIVE.length - 1] === diagram) ACTIVE.pop();
}

/** Return the innermost active diagram, or `null`. */
export function current<T = unknown>(): T | null {
  return ACTIVE.length > 0 ? (ACTIVE[ACTIVE.length - 1] as T) : null;
}

/**
 * Run `fn` with `diagram` as the innermost active diagram (the callback form of
 * a Python `with` block). The diagram is popped even if `fn` throws; the return
 * value of `fn` is passed through.
 */
export function withDiagram<D, R>(diagram: D, fn: (diagram: D) => R): R {
  push(diagram);
  try {
    return fn(diagram);
  } finally {
    pop(diagram);
  }
}
