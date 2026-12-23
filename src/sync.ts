/** Guard for the callbacks that stand in for Python `with` blocks: they must finish before they return. */
import { TypeError_ } from "./errors.js";

/**
 * Throw if a callback returned a promise. An `async` body would go on adding elements after its
 * block had closed, so they would be lost or land in the wrong group without a word.
 */
export function assertSync(result: unknown, what: string): void {
  if (result === null || typeof result !== "object" || typeof (result as { then?: unknown }).then !== "function") return;
  // The error below is the one to report; keep the abandoned promise from raising a second one.
  (result as PromiseLike<unknown>).then(undefined, () => {});
  throw new TypeError_(`${what} must be synchronous: await your data first, then build the diagram`);
}
