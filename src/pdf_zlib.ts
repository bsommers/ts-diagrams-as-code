/**
 * Default deflate for the PDF writer: `node:zlib` at level 9, as Python's `zlib.compress(data, 9)`.
 *
 * Importing this module installs it unless the caller has set another (`setPdfDeflate`). The PDF writer itself (`pdf.ts`) imports nothing
 * from `node:*`, so browsers skip this module and supply their own deflate function.
 */
import { deflateSync } from "node:zlib";
import { setDefaultPdfDeflate } from "./pdf.js";

/** Deflate `data` in zlib format at the best compression level. */
export function nodeDeflate(data: Uint8Array): Uint8Array {
  return new Uint8Array(deflateSync(data, { level: 9 }));
}

setDefaultPdfDeflate(nodeDeflate);
