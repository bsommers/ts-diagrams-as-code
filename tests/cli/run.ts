import { type Io, main } from "../../src/cli.js";

export interface Ran {
  code: number;
  out: string;
  err: string;
}

/** Run the CLI in process, capturing what it writes. `stdin` is what `-` reads. */
export async function run(argv: string[], stdin = ""): Promise<Ran> {
  let out = "";
  let err = "";
  const io: Io = {
    out: (t) => void (out += t),
    err: (t) => void (err += t),
    readStdin: () => new TextEncoder().encode(stdin),
  };
  const code = await main(argv, io);
  return { code, out, err };
}
