/**
 * A small `argparse`: just what the command line of `cli.ts` needs, with no `node:*` imports so it
 * (and anything that describes a command line) runs in a browser too.
 *
 * Supported: nested sub-commands, positionals (`one`, `?`, `+`), value options (`--opt V`,
 * `--opt=V`, `-o V`), boolean flags, `store_false` pairs, per-option `type` conversion and
 * `choices`, unique-prefix abbreviations of long options, `--` and `--help`.
 */

/** A bad command line (argparse's exit status 2). */
export class UsageError extends Error {
  override name = "UsageError";
  /** The usage line(s) to print before the message. */
  readonly usage: string;
  constructor(message: string, usage = "") {
    super(message);
    this.usage = usage;
  }
}

/** Thrown for `--help`: `text` is what to print; exit status 0. */
export class HelpRequested extends Error {
  override name = "HelpRequested";
  readonly text: string;
  constructor(text: string) {
    super("help requested");
    this.text = text;
  }
}

/** A value converter: returns the value or throws `ArgTypeError` with the reason. */
export type ArgType = (raw: string) => unknown;

/** Thrown by an {@link ArgType} to reject its input. */
export class ArgTypeError extends Error {
  override name = "ArgTypeError";
}

export interface OptionSpec {
  /** `["--out"]`, `["-o", "--output"]`. */
  flags: string[];
  dest: string;
  /** `value` takes an argument; `flag` stores `const` (default `true`). */
  action?: "value" | "flag";
  const?: unknown;
  type?: ArgType;
  choices?: readonly string[];
  default?: unknown;
  metavar?: string;
  help?: string;
}

export interface PositionalSpec {
  dest: string;
  /** `1` (exactly one), `"?"` or `"+"`. */
  nargs?: 1 | "?" | "+";
  type?: ArgType;
  metavar?: string;
  help?: string;
}

export interface CommandSpec {
  name: string;
  help?: string;
  description?: string;
  options?: OptionSpec[];
  positionals?: PositionalSpec[];
  /** Sub-commands; the chosen one's name is stored under `subDest`. */
  commands?: CommandSpec[];
  subDest?: string;
}

/** What {@link parseArgs} returns: option and positional values by `dest`, and the command path. */
export interface Parsed {
  values: Record<string, unknown>;
  /** `["layout", "export"]`. */
  path: string[];
}

function usageOf(prog: string, cmd: CommandSpec): string {
  const parts = [`usage: ${prog}`];
  for (const o of cmd.options ?? []) {
    const flag = o.flags[0]!;
    parts.push(o.action === "flag" ? `[${flag}]` : `[${flag} ${o.metavar ?? o.dest.toUpperCase()}]`);
  }
  if (cmd.commands) parts.push(`{${cmd.commands.map((c) => c.name).join(",")}} ...`);
  for (const p of cmd.positionals ?? []) {
    const m = p.metavar ?? p.dest;
    parts.push(p.nargs === "+" ? `${m} [${m} ...]` : p.nargs === "?" ? `[${m}]` : m);
  }
  return parts.join(" ");
}

/** The help text of `cmd` (`prog` is the command path so far, e.g. `diagrams-as-code render`). */
export function formatHelp(prog: string, cmd: CommandSpec): string {
  const lines = [usageOf(prog, cmd), ""];
  if (cmd.description ?? cmd.help) lines.push((cmd.description ?? cmd.help)!, "");
  if (cmd.commands) {
    lines.push("commands:");
    for (const c of cmd.commands) lines.push(`  ${c.name.padEnd(14)} ${c.help ?? ""}`.trimEnd());
    lines.push("");
  }
  const pos = cmd.positionals ?? [];
  if (pos.length) {
    lines.push("positional arguments:");
    for (const p of pos) lines.push(`  ${(p.metavar ?? p.dest).padEnd(14)} ${p.help ?? ""}`.trimEnd());
    lines.push("");
  }
  lines.push("options:", "  -h, --help     show this help message and exit");
  for (const o of cmd.options ?? []) {
    const head = o.flags.map((f) => (o.action === "flag" ? f : `${f} ${o.metavar ?? o.dest.toUpperCase()}`)).join(", ");
    lines.push(`  ${head.padEnd(14)} ${o.help ?? ""}`.trimEnd());
  }
  return lines.join("\n") + "\n";
}

function quoted(s: string): string {
  return `'${s}'`;
}

function convert(label: string, raw: string, type: ArgType | undefined, choices: readonly string[] | undefined, usage: string): unknown {
  let value: unknown = raw;
  if (type) {
    try {
      value = type(raw);
    } catch (e) {
      if (e instanceof ArgTypeError) throw new UsageError(`argument ${label}: ${e.message}`, usage);
      throw e;
    }
  }
  if (choices && !choices.includes(String(value))) {
    throw new UsageError(`argument ${label}: invalid choice: ${quoted(String(value))} (choose from ${choices.map(quoted).join(", ")})`, usage);
  }
  return value;
}

const NEGATIVE_NUMBER = /^-(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

function looksLikeOption(arg: string): boolean {
  return arg.startsWith("-") && arg !== "-" && !NEGATIVE_NUMBER.test(arg);
}

/**
 * Parse `argv` (without the program name) against `root`.
 * Throws {@link UsageError} for a bad command line and {@link HelpRequested} for `-h`/`--help`.
 */
export function parseArgs(prog: string, root: CommandSpec, argv: readonly string[]): Parsed {
  const values: Record<string, unknown> = {};
  const path: string[] = [];
  let cmd = root;
  let progName = prog;
  let args = [...argv];

  for (;;) {
    const usage = usageOf(progName, cmd);
    const options = cmd.options ?? [];
    for (const o of options) values[o.dest] = o.default !== undefined ? o.default : o.action === "flag" ? false : null;
    const positionals = cmd.positionals ?? [];
    const collected: string[] = [];
    let child: CommandSpec | null = null;
    let rest = false;
    let i = 0;
    for (; i < args.length; i++) {
      const arg = args[i]!;
      if (!rest && arg === "--") {
        rest = true;
        continue;
      }
      if (!rest && looksLikeOption(arg)) {
        if (arg === "-h" || arg === "--help") throw new HelpRequested(formatHelp(progName, cmd));
        let flag = arg;
        let inline: string | null = null;
        if (arg.startsWith("--") && arg.includes("=")) {
          flag = arg.slice(0, arg.indexOf("="));
          inline = arg.slice(arg.indexOf("=") + 1);
        } else if (!arg.startsWith("--") && arg.length > 2) {
          flag = arg.slice(0, 2);
          inline = arg.slice(2);
        }
        let opt = options.find((o) => o.flags.includes(flag));
        if (!opt && flag.startsWith("--")) {
          const matches = options.filter((o) => o.flags.some((f) => f.startsWith("--") && f.startsWith(flag)));
          if (matches.length > 1) {
            throw new UsageError(`ambiguous option: ${flag} could match ${matches.map((o) => o.flags.find((f) => f.startsWith(flag))!).join(", ")}`, usage);
          }
          opt = matches[0];
          if (opt && "--help".startsWith(flag) && flag.length > 2) throw new HelpRequested(formatHelp(progName, cmd));
        }
        if (!opt) throw new UsageError(`unrecognized arguments: ${arg}`, usage);
        const label = opt.flags.join("/");
        if (opt.action === "flag") {
          if (inline !== null && arg.startsWith("--")) throw new UsageError(`argument ${label}: ignored explicit argument ${quoted(inline)}`, usage);
          values[opt.dest] = opt.const !== undefined ? opt.const : true;
        } else {
          let raw = inline;
          if (raw === null) {
            const next = args[i + 1];
            if (next === undefined || (looksLikeOption(next) && next !== "--")) {
              throw new UsageError(`argument ${label}: expected one argument`, usage);
            }
            raw = next;
            i++;
          }
          values[opt.dest] = convert(label, raw, opt.type, opt.choices, usage);
        }
        continue;
      }
      if (cmd.commands && collected.length === 0 && child === null) {
        const found = cmd.commands.find((c) => c.name === arg);
        if (!found) {
          throw new UsageError(`argument ${cmd.subDest ?? "command"}: invalid choice: ${quoted(arg)} (choose from ${cmd.commands.map((c) => quoted(c.name)).join(", ")})`, usage);
        }
        child = found;
        i++;
        break;
      }
      collected.push(arg);
    }

    if (child) {
      if (collected.length) throw new UsageError(`unrecognized arguments: ${collected.join(" ")}`, usage);
      if (cmd.subDest) values[cmd.subDest] = child.name;
      path.push(child.name);
      args = args.slice(i);
      cmd = child;
      progName = `${progName} ${child.name}`;
      continue;
    }

    if (cmd.commands) {
      throw new UsageError(`the following arguments are required: ${cmd.subDest ?? "command"}`, usage);
    }
    // Positionals, filled in order.
    let at = 0;
    const missing: string[] = [];
    for (const p of positionals) {
      const nargs = p.nargs ?? 1;
      const label = p.metavar ?? p.dest;
      if (nargs === 1) {
        if (at >= collected.length) {
          missing.push(label);
          continue;
        }
        values[p.dest] = convert(label, collected[at++]!, p.type, undefined, usage);
      } else if (nargs === "?") {
        values[p.dest] = at < collected.length ? convert(label, collected[at++]!, p.type, undefined, usage) : null;
      } else {
        if (at >= collected.length) {
          missing.push(label);
          continue;
        }
        values[p.dest] = collected.slice(at).map((c) => convert(label, c, p.type, undefined, usage));
        at = collected.length;
      }
    }
    if (missing.length) throw new UsageError(`the following arguments are required: ${missing.join(", ")}`, usage);
    if (at < collected.length) throw new UsageError(`unrecognized arguments: ${collected.slice(at).join(" ")}`, usage);
    return { values, path };
  }
}
