/**
 * Gantt charts and timelines on a Diagram: date axes, task bars, dependencies.
 *
 * `GanttChart` schedules tasks from their durations and finish-to-start
 * dependencies, finds the critical path, and draws a two-tier date header,
 * gridlines, bars with percent complete, milestones, phases, dependency arrows and
 * a "today" line. `Timeline` puts dated events on a ruler with stacked labels
 * that never overlap, for incident timelines and release trains. Both draw with
 * the diagram's own text, polygons, paths and edges, so the result takes part in
 * lint, the visual audit, SVG, PNG and PDF output like any other figure. Dates are
 * `PyDate` (a `Timeline` also takes naive `PyDateTime`); there is no timezone logic.
 *
 * ```ts
 * const d = new Diagram("Plan", { theme: "pastel_light" });
 * const g = new GanttChart(d, { today: date(2026, 3, 11) });
 * g.phase("Build", () => {
 *   g.task("api", "API", { start: date(2026, 3, 2), duration: 5, progress: 1.0 });
 *   g.task("ui", "UI", { after: "api", duration: 8, progress: 0.4 });
 * });
 * g.milestone("ship", "Ship", { after: "ui" });
 * g.draw();
 * ```
 *
 * Scheduling semantics: `start` is the first day of work, `duration` counts
 * calendar days, and a task's `finish` is the day after its last day (an
 * exclusive end), so a successor starts on its predecessor's `finish`. `end`
 * is an inclusive alternative to `duration`. An explicit `start` on a task
 * with dependencies is a start-no-earlier-than constraint.
 *
 * Critical path: a forward pass (earliest start = the latest predecessor finish
 * plus lag, or the start constraint) and a backward pass (latest finish = the
 * earliest successor latest start minus its lag, or the project finish) over a
 * topological order; slack is latest start minus earliest start, and the critical
 * tasks are those with zero slack. With no start constraints these are exactly the
 * tasks on a longest path through the dependency graph; every tied longest path is
 * critical. Integer day arithmetic, so ties are exact.
 *
 * Python's `with GanttChart(...) as g:` block is `g.run((g) => { ... })`, and
 * `with g.phase("X"):` is `g.phase("X", () => { ... })`.
 */
import { assertSync } from "./sync.js";
import { Diagram } from "./diagram.js";
import { RuntimeError } from "./constraints.js";
import { TypeError_, ValueError } from "./errors.js";
import { Point, pyStrRepr } from "./geometry.js";
import { warnLayout } from "./layout/base.js";
import { pyFloorDiv, pyFormatFixed, pyInt, pyMod, pyRepr, pyRound } from "./py/format.js";
import { pyCos, pySin } from "./py/math.js";
import type { Text } from "./primitives.js";
import { Style } from "./style.js";
import { TextStyle, measure } from "./text/rich.js";

/** left, top, right, bottom. */
export type Box = [number, number, number, number];
export type Pt = [number, number];

export const DAY = 86400;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Tick steps tried for each scale, finest first. */
export const STEPS: ReadonlyMap<string, readonly number[]> = new Map([
  ["minutes", [1, 5, 10, 15, 30]],
  ["hours", [1, 2, 3, 6, 12]],
  ["days", [1]],
  ["weeks", [1, 2]],
  ["months", [1, 2, 3, 6]],
  ["years", [1, 2, 5, 10, 25, 50, 100]],
]);
export const SCALES: readonly string[] = [...STEPS.keys()];
/** Scales available to a GanttChart, whose dates are whole days. */
export const DATE_SCALES: readonly string[] = ["days", "weeks", "months", "years"];

const stepsOf = (scale: string): readonly number[] => STEPS.get(scale) as readonly number[];

/** A task set that cannot be scheduled: a cycle, an unknown dependency, no start. */
export class ScheduleError extends ValueError {
  override name = "ScheduleError";
}

// ---------------------------------------------------------------------- dates

const DIM = [-1, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DBM = [-1];
{
  let dbm = 0;
  for (let m = 1; m <= 12; m++) {
    DBM.push(dbm);
    dbm += DIM[m] as number;
  }
}
const isLeap = (y: number): boolean => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
const daysInMonth = (y: number, m: number): number => (m === 2 && isLeap(y) ? 29 : (DIM[m] as number));
const daysBeforeYear = (year: number): number => {
  const y = year - 1;
  return y * 365 + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
};
const MAX_ORDINAL = 3652059;

function ord2ymd(ordinal: number): [number, number, number] {
  let n = ordinal - 1;
  const n400 = Math.floor(n / 146097);
  n -= n400 * 146097;
  let year = n400 * 400 + 1;
  const n100 = Math.floor(n / 36524);
  n -= n100 * 36524;
  const n4 = Math.floor(n / 1461);
  n -= n4 * 1461;
  const n1 = Math.floor(n / 365);
  n -= n1 * 365;
  year += n100 * 100 + n4 * 4 + n1;
  if (n1 === 4 || n100 === 4) return [year - 1, 12, 31];
  const leap = n1 === 3 && (n4 !== 24 || n100 === 3);
  let month = (n + 50) >> 5;
  let preceding = (DBM[month] as number) + (month > 2 && leap ? 1 : 0);
  if (preceding > n) {
    month -= 1;
    preceding -= (DIM[month] as number) + (month === 2 && leap ? 1 : 0);
  }
  return [year, month, n - preceding + 1];
}

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));
const four = (n: number): string => String(n).padStart(4, "0");

/** Python `datetime.date`: a proleptic Gregorian day, years 1 to 9999. */
export class PyDate {
  constructor(
    readonly year: number,
    readonly month: number,
    readonly day: number,
  ) {
    if (!Number.isInteger(year) || year < 1 || year > 9999) throw new ValueError(`year ${year} is out of range`);
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new ValueError("month must be in 1..12");
    if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) {
      throw new ValueError("day is out of range for month");
    }
  }

  /** `date.fromordinal`. */
  static fromordinal(n: number): PyDate {
    if (n < 1) throw new ValueError(`ordinal must be >= 1`);
    if (n > MAX_ORDINAL) throw new ValueError("year 10000 is out of range");
    const [y, m, d] = ord2ymd(n);
    return new PyDate(y, m, d);
  }

  /** `date.fromisoformat("YYYY-MM-DD")`. */
  static fromisoformat(s: string): PyDate {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) throw new ValueError(`Invalid isoformat string: ${pyStrRepr(s)}`);
    return new PyDate(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  /** Days since 0001-01-01, which is day 1 (and a Monday). */
  toordinal(): number {
    let before = 0;
    for (let m = 1; m < this.month; m++) before += daysInMonth(this.year, m);
    return daysBeforeYear(this.year) + before + this.day;
  }

  /** `date.replace(...)`. */
  replace(parts: { year?: number; month?: number; day?: number }): PyDate {
    return new PyDate(parts.year ?? this.year, parts.month ?? this.month, parts.day ?? this.day);
  }

  /** `self + timedelta(days=n)`. */
  addDays(n: number): PyDate {
    return PyDate.fromordinal(this.toordinal() + n);
  }

  /** `(self - other).days`. */
  daysSince(other: PyDate): number {
    return this.toordinal() - other.toordinal();
  }

  isoformat(): string {
    return `${four(this.year)}-${two(this.month)}-${two(this.day)}`;
  }

  toString(): string {
    return this.isoformat();
  }
}

/** Python naive `datetime.datetime` (whole seconds). A subclass of `PyDate`, as in Python. */
export class PyDateTime extends PyDate {
  constructor(
    year: number,
    month: number,
    day: number,
    readonly hour: number = 0,
    readonly minute: number = 0,
    readonly second: number = 0,
  ) {
    super(year, month, day);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new ValueError("hour must be in 0..23");
    if (!Number.isInteger(minute) || minute < 0 || minute > 59) throw new ValueError("minute must be in 0..59");
    if (!Number.isInteger(second) || second < 0 || second > 59) throw new ValueError("second must be in 0..59");
  }

  /** `datetime.fromordinal(n)`: midnight of that day. */
  static override fromordinal(n: number): PyDateTime {
    const d = PyDate.fromordinal(n);
    return new PyDateTime(d.year, d.month, d.day);
  }

  /** `datetime.fromisoformat("YYYY-MM-DD[THH:MM:SS]")`. */
  static override fromisoformat(s: string): PyDateTime {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (!m) throw new ValueError(`Invalid isoformat string: ${pyStrRepr(s)}`);
    return new PyDateTime(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  }

  override isoformat(): string {
    return `${super.isoformat()}T${two(this.hour)}:${two(this.minute)}:${two(this.second)}`;
  }
}

/** A calendar date. */
export function date(year: number, month: number, day: number): PyDate {
  return new PyDate(year, month, day);
}

/** A naive date and time. */
export function datetime(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): PyDateTime {
  return new PyDateTime(year, month, day, hour, minute, second);
}

/** A date, or a datetime if the text has a time part. */
export function parseWhen(iso: string): When {
  return iso.includes("T") ? PyDateTime.fromisoformat(iso) : PyDate.fromisoformat(iso);
}

export type When = PyDate | PyDateTime;

function typeName(x: unknown): string {
  if (x === null || x === undefined) return "NoneType";
  if (typeof x === "string") return "str";
  if (typeof x === "boolean") return "bool";
  if (typeof x === "number") return Number.isInteger(x) ? "int" : "float";
  if (Array.isArray(x)) return "list";
  if (x instanceof PyDateTime) return "datetime";
  if (x instanceof PyDate) return "date";
  return (x as { constructor?: { name?: string } }).constructor?.name ?? "object";
}

// ---------------------------------------------------------------------- time

/** Seconds since the proleptic Gregorian origin; a date is its midnight. */
export function toSeconds(when: When): number {
  if (when instanceof PyDateTime) {
    return when.toordinal() * DAY + when.hour * 3600 + when.minute * 60 + when.second;
  }
  if (when instanceof PyDate) return when.toordinal() * DAY;
  throw new TypeError_(`expected a datetime.date or datetime.datetime, got ${typeName(when)}`);
}

/** Convert seconds since the proleptic Gregorian ordinal epoch back to a `PyDateTime`. */
export function fromSeconds(s: number): PyDateTime {
  const d = PyDate.fromordinal(pyFloorDiv(s, DAY));
  const rem = pyMod(s, DAY);
  return new PyDateTime(d.year, d.month, d.day, Math.floor(rem / 3600), Math.floor((rem % 3600) / 60), rem % 60);
}

const ceilDiv = (a: number, b: number): number => -pyFloorDiv(-a, b);
const monthIndex = (d: PyDate): number => d.year * 12 + d.month - 1;
const monthStart = (index: number): PyDate => new PyDate(pyFloorDiv(index, 12), pyMod(index, 12) + 1, 1);

/** Tick positions (seconds) in [lo, hi] for `scale` every `step` units (`cap`: stop collecting past that many). */
export function ticksS(lo: number, hi: number, scale: string, step = 1, cap = Infinity): number[] {
  if (!STEPS.has(scale)) throw new ValueError(`scale must be one of ${listRepr(SCALES)}, got ${pyStrRepr(scale)}`);
  if (step < 1) throw new ValueError("step must be a positive integer");
  if (scale === "minutes" || scale === "hours" || scale === "days") {
    const unit = (scale === "minutes" ? 60 : scale === "hours" ? 3600 : DAY) * step;
    const out: number[] = [];
    // `cap` is an escape hatch for callers that only care whether there are more than `cap` ticks:
    // the result is then `cap + 1` ticks long instead of millions.
    for (let v = ceilDiv(lo, unit) * unit; v < hi + 1 && out.length <= cap; v += unit) out.push(v);
    return out;
  }
  const firstDay = ceilDiv(lo, DAY);
  const lastDay = pyFloorDiv(hi, DAY);
  if (scale === "weeks") {
    // Ordinal 1 (0001-01-01) is a Monday; a 2-week step keeps an absolute parity.
    let d = firstDay;
    while (pyMod(d, 7) !== 1 || pyMod(pyFloorDiv(d - 1, 7), step) !== 0) d += 1;
    const out: number[] = [];
    for (let k = d; k < lastDay + 1; k += 7 * step) out.push(k * DAY);
    return out;
  }
  const out: number[] = [];
  if (scale === "months") {
    let m = monthIndex(PyDate.fromordinal(firstDay));
    for (;;) {
      const start = monthStart(m);
      if (start.toordinal() < firstDay || pyMod(m, step) !== 0) {
        m += 1;
        continue;
      }
      if (start.toordinal() > lastDay) break;
      out.push(start.toordinal() * DAY);
      m += step;
    }
    return out;
  }
  let year = PyDate.fromordinal(firstDay).year;
  for (;;) {
    const start = new PyDate(year, 1, 1);
    if (start.toordinal() >= firstDay && pyMod(year, step) === 0) {
      if (start.toordinal() > lastDay) break;
      out.push(start.toordinal() * DAY);
    } else if (start.toordinal() > lastDay) break;
    year += 1;
  }
  return out;
}

const listRepr = (xs: readonly string[]): string => `[${xs.map(pyStrRepr).join(", ")}]`;

/**
 * Tick dates in [lo, hi]: midnights for days, Mondays for weeks, the 1st for
 * months, 1 January for years, whole minutes or hours for the time scales.
 *
 * Day-and-coarser ticks come back as `PyDate`; minute and hour ticks as `PyDateTime`.
 */
export function dateTicks(lo: When, hi: When, scale: string, step = 1): When[] {
  const out = ticksS(toSeconds(lo), toSeconds(hi), scale, step);
  if (scale === "minutes" || scale === "hours") return out.map(fromSeconds);
  return out.map((s) => PyDate.fromordinal(pyFloorDiv(s, DAY)));
}

/** The text of a tick at `s` seconds. `long` adds the month (or date). */
export function tickLabel(s: number, scale: string, long = false): string {
  const t = fromSeconds(s);
  if (scale === "minutes" || scale === "hours") {
    if (long && pyMod(s, DAY) === 0) return `${MONTHS[t.month - 1]} ${t.day}`;
    return `${two(t.hour)}:${two(t.minute)}`;
  }
  if (scale === "days" || scale === "weeks") return long ? `${MONTHS[t.month - 1]} ${t.day}` : String(t.day);
  if (scale === "months") return long ? `${MONTHS[t.month - 1]} ${t.year}` : (MONTHS[t.month - 1] as string);
  return String(t.year);
}

export function upperScale(scale: string): string | null {
  return ({ minutes: "days", hours: "days", days: "months", weeks: "months", months: "years" } as Record<string, string>)[scale] ?? null;
}

export function upperLabel(s: number, scale: string): string {
  const t = fromSeconds(s);
  if (scale === "days") return `${MONTHS[t.month - 1]} ${t.day}, ${t.year}`;
  if (scale === "months") return `${MONTHS[t.month - 1]} ${t.year}`;
  return String(t.year);
}

export function periodFloor(s: number, scale: string): number {
  const d = PyDate.fromordinal(pyFloorDiv(s, DAY));
  if (scale === "weeks") return (d.toordinal() - pyMod(d.toordinal() - 1, 7)) * DAY;
  if (scale === "months") return d.replace({ day: 1 }).toordinal() * DAY;
  if (scale === "years") return new PyDate(d.year, 1, 1).toordinal() * DAY;
  return pyFloorDiv(s, DAY) * DAY;
}

export function periodCeil(s: number, scale: string): number {
  const f = periodFloor(s, scale);
  if (f === s) return s;
  const d = PyDate.fromordinal(pyFloorDiv(f, DAY));
  if (scale === "weeks") return f + 7 * DAY;
  if (scale === "months") return monthStart(monthIndex(d) + 1).toordinal() * DAY;
  if (scale === "years") return new PyDate(d.year + 1, 1, 1).toordinal() * DAY;
  return f + DAY;
}

// ---------------------------------------------------------------------- scheduling

/** One schedulable item: a task (`duration` >= 1 day) or a milestone (0). */
export class Task {
  constructor(
    public id: string,
    public label: string,
    public duration: number,
    public start: PyDate | null = null,
    public after: readonly string[] = [],
    public lag: number = 0,
    public progress: number | null = null,
    public milestone: boolean = false,
    public phase: number | null = null,
    public color: string | null = null,
    public index: number = 0,
  ) {}
}

/** A task's computed dates. `finish` is exclusive (the day after the last day). */
export class Scheduled {
  constructor(
    readonly id: string,
    readonly start: PyDate,
    readonly finish: PyDate,
    readonly latestStart: PyDate,
    readonly latestFinish: PyDate,
    readonly slack: number,
    readonly critical: boolean,
  ) {}

  /** Length of the task in whole days (finish minus start). */
  get duration(): number {
    return this.finish.daysSince(this.start);
  }
}

/** The result of {@link schedule}: per-task dates, project bounds, critical links. */
export class Schedule {
  constructor(
    readonly tasks: Map<string, Scheduled>,
    readonly start: PyDate,
    readonly finish: PyDate,
    /** (predecessor, successor) pairs that drive the successor's start and are both critical. */
    readonly criticalLinks: readonly (readonly [string, string])[],
    readonly order: readonly string[],
  ) {}

  /** Critical task ids in declaration order. */
  get critical(): string[] {
    return this.order.filter((t) => (this.tasks.get(t) as Scheduled).critical);
  }

  /**
   * Every critical chain from a critical task with no critical predecessor to
   * one finishing on the project finish, in declaration order (at most `limit`).
   */
  paths(limit = 1000): string[][] {
    const succ = new Map<string, string[]>();
    for (const t of this.order) succ.set(t, []);
    const hasPred = new Set<string>();
    for (const [p, s] of this.criticalLinks) {
      (succ.get(p) as string[]).push(s);
      hasPred.add(s);
    }
    const pos = new Map<string, number>();
    this.order.forEach((t, i) => pos.set(t, i));
    for (const v of succ.values()) v.sort((a, b) => (pos.get(a) as number) - (pos.get(b) as number));
    const out: string[][] = [];
    const walk = (node: string, trail0: string[]): void => {
      if (out.length >= limit) return;
      const trail = [...trail0, node];
      const next = succ.get(node) as string[];
      if (next.length === 0) {
        if ((this.tasks.get(node) as Scheduled).finish.toordinal() === this.finish.toordinal()) out.push(trail);
        return;
      }
      for (const nxt of next) walk(nxt, trail);
    };
    for (const t of this.critical) {
      if (!hasPred.has(t)) walk(t, []);
    }
    return out;
  }

  /** The first critical chain (declaration order breaks ties); `[]` if none. */
  get criticalPath(): string[] {
    const paths = this.paths(1);
    return paths.length ? (paths[0] as string[]) : [];
  }
}

/** A dependency cycle among `nodes` (all of which lie on or lead into one). */
export function findCycle(nodes: readonly string[], preds: ReadonlyMap<string, readonly string[]>): string[] {
  const remaining = new Set(nodes);
  for (const start of nodes) {
    const trail: string[] = [];
    const seen = new Map<string, number>();
    let node = start;
    while (!seen.has(node)) {
      seen.set(node, trail.length);
      trail.push(node);
      const nxt = (preds.get(node) as readonly string[]).find((p) => remaining.has(p));
      if (nxt === undefined) throw new RangeError("StopIteration");
      node = nxt;
    }
    return [...trail.slice(seen.get(node) as number), node];
  }
  return [];
}

/**
 * Compute earliest and latest dates, slack and the critical tasks (CPM).
 *
 * Throws {@link ScheduleError} for a duplicate id, an unknown dependency, a
 * cycle, or a task with neither a start date nor dependencies (when no
 * `projectStart` is given).
 */
export function schedule(tasks: readonly Task[], projectStart: PyDate | null = null): Schedule {
  if (!tasks.length) throw new ScheduleError("nothing to schedule: add a task or milestone first");
  const byId = new Map<string, Task>();
  for (const t of tasks) {
    if (byId.has(t.id)) throw new ScheduleError(`duplicate task id ${pyStrRepr(t.id)}`);
    byId.set(t.id, t);
  }
  for (const t of tasks) {
    for (const p of t.after) {
      if (!byId.has(p)) throw new ScheduleError(`task ${pyStrRepr(t.id)} depends on unknown task ${pyStrRepr(p)}`);
    }
  }
  const orderIndex = new Map<string, number>();
  tasks.forEach((t, i) => orderIndex.set(t.id, i));
  const succs = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const t of tasks) {
    succs.set(t.id, []);
    indeg.set(t.id, new Set(t.after).size);
  }
  for (const t of tasks) {
    for (const p of new Set(t.after)) (succs.get(p) as string[]).push(t.id);
  }
  // Kahn's algorithm; picking the smallest declaration index keeps the order deterministic.
  const ready: number[] = [];
  for (const [t, n] of indeg) if (n === 0) ready.push(orderIndex.get(t) as number);
  const topo: string[] = [];
  while (ready.length) {
    let bi = 0;
    for (let i = 1; i < ready.length; i++) if ((ready[i] as number) < (ready[bi] as number)) bi = i;
    const idx = ready.splice(bi, 1)[0] as number;
    const node = (tasks[idx] as Task).id;
    topo.push(node);
    for (const s of succs.get(node) as string[]) {
      indeg.set(s, (indeg.get(s) as number) - 1);
      if (indeg.get(s) === 0) ready.push(orderIndex.get(s) as number);
    }
  }
  if (topo.length !== tasks.length) {
    const done = new Set(topo);
    const stuck = tasks.filter((t) => !done.has(t.id)).map((t) => t.id);
    const preds = new Map<string, readonly string[]>();
    for (const t of tasks) preds.set(t.id, t.after);
    const cycle = findCycle(stuck, preds);
    throw new ScheduleError("dependency cycle: " + cycle.join(" -> "));
  }

  const base = projectStart ? projectStart.toordinal() : null;
  const es = new Map<string, number>();
  const ef = new Map<string, number>();
  for (const tid of topo) {
    const t = byId.get(tid) as Task;
    const cands = t.after.map((p) => (ef.get(p) as number) + t.lag);
    if (t.start !== null) cands.push(t.start.toordinal());
    if (!cands.length) {
      if (base === null) throw new ScheduleError(`task ${pyStrRepr(tid)} has no start date and no dependencies`);
      cands.push(base);
    }
    const e = Math.max(...cands);
    es.set(tid, e);
    ef.set(tid, e + t.duration);
  }
  const finish = Math.max(...ef.values());
  const lf = new Map<string, number>();
  const ls = new Map<string, number>();
  for (let i = topo.length - 1; i >= 0; i--) {
    const tid = topo[i] as string;
    const cands = (succs.get(tid) as string[]).map((s) => (ls.get(s) as number) - (byId.get(s) as Task).lag);
    const l = cands.length ? Math.min(...cands) : finish;
    lf.set(tid, l);
    ls.set(tid, l - (byId.get(tid) as Task).duration);
  }
  const out = new Map<string, Scheduled>();
  for (const t of tasks) {
    const slack = (ls.get(t.id) as number) - (es.get(t.id) as number);
    out.set(
      t.id,
      new Scheduled(
        t.id,
        PyDate.fromordinal(es.get(t.id) as number),
        PyDate.fromordinal(ef.get(t.id) as number),
        PyDate.fromordinal(ls.get(t.id) as number),
        PyDate.fromordinal(lf.get(t.id) as number),
        slack,
        slack === 0,
      ),
    );
  }
  const links: [string, string][] = [];
  for (const t of tasks) {
    for (const p of new Set(t.after)) {
      if (
        (out.get(p) as Scheduled).critical && (out.get(t.id) as Scheduled).critical &&
        (ef.get(p) as number) + t.lag === (es.get(t.id) as number)
      ) links.push([p, t.id]);
    }
  }
  let minEs = Infinity;
  for (const v of es.values()) if (v < minEs) minEs = v;
  return new Schedule(out, PyDate.fromordinal(minEs), PyDate.fromordinal(finish), links, tasks.map((t) => t.id));
}

// ---------------------------------------------------------------------- palette

/** Colours of a chart. Built from the diagram's theme; any field can be overridden. */
export class Palette {
  /** Field names in declaration order, as Python spells them. */
  static readonly FIELDS: readonly string[] = [
    "bar", "bar_stroke", "progress", "critical", "critical_fill", "milestone", "phase", "grid", "header",
    "band", "today", "arrow", "event", "span",
  ];

  constructor(
    readonly bar: string,
    readonly barStroke: string,
    readonly progress: string,
    readonly critical: string,
    readonly criticalFill: string,
    readonly milestone: string,
    readonly phase: string,
    readonly grid: string,
    readonly header: string,
    readonly band: string,
    readonly today: string,
    readonly arrow: string,
    readonly event: string,
    readonly span: string,
  ) {}

  /** Python `dataclasses.replace(self, **overrides)`; keys are field names, snake_case or camelCase. */
  replaced(overrides: Readonly<Record<string, string>>): Palette {
    const v = this.toRecord();
    for (const [k, x] of Object.entries(overrides)) v[snake(k)] = x;
    return Palette.fromRecord(v);
  }

  /** The colours keyed by their Python (snake_case) field names. */
  toRecord(): Record<string, string> {
    const self = this as unknown as Record<string, string>;
    const out: Record<string, string> = {};
    for (const f of Palette.FIELDS) out[f] = self[camel(f)] as string;
    return out;
  }

  static fromRecord(v: Readonly<Record<string, string>>): Palette {
    const g = (k: string): string => v[k] as string;
    return new Palette(
      g("bar"), g("bar_stroke"), g("progress"), g("critical"), g("critical_fill"), g("milestone"), g("phase"),
      g("grid"), g("header"), g("band"), g("today"), g("arrow"), g("event"), g("span"),
    );
  }
}

const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const snake = (s: string): string => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function checkPalette(overrides: Readonly<Record<string, string>>): void {
  const bad = Object.keys(overrides).filter((k) => !Palette.FIELDS.includes(snake(k)));
  if (bad.length) {
    bad.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    throw new ValueError(`unknown palette fields: ${listRepr(bad)}`);
  }
}

/** Python `int(s, 16)` for the one- or two-character slices `_luminance` takes; `null` if invalid. */
function hexByte(s: string): number | null {
  const t = s.trim();
  if (!/^[+-]?[0-9a-fA-F]+$/.test(t)) return null;
  return parseInt(t, 16);
}

export function luminance(hexColour: string): number {
  let h = hexColour.replace(/^#+/, "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const ch: number[] = [];
  for (const i of [0, 2, 4]) {
    const v = hexByte(h.slice(i, i + 2));
    if (v === null) return 1.0;
    ch.push(v / 255);
  }
  const [r, g, b] = ch as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A palette suited to `theme`: fixed light colours, or theme colours on dark. */
export function paletteFor(theme: {
  background: string; nodeFill: string; nodeStroke: string; accent: string; text: string;
  groupStroke: string; groupBg: string; subtext: string;
}): Palette {
  if (luminance(theme.background) >= 0.5) {
    return new Palette(
      "#C9DAF0", "#4A6FA5", "#4A6FA5", "#B03A2E", "#F4CCC6", "#1F2F57", "#1F2F57", "#DDE1E8", "#EEF1F6",
      "#F6F7FA", "#D35400", "#5A6478", "#1F2F57", "#E67E22",
    );
  }
  return new Palette(
    theme.nodeFill, theme.nodeStroke, theme.accent, "#FF6B6B", "#5A2228", theme.accent, theme.text,
    theme.groupStroke, theme.groupBg, theme.groupBg, "#FF9F43", theme.subtext, theme.accent, "#FF9F43",
  );
}

// ---------------------------------------------------------------------- geometry helpers

/** True if two boxes overlap or come closer than `gap`. */
export function boxesOverlap(a: Box, b: Box, gap = 0.0): boolean {
  return a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap;
}

/** True if the axis-aligned segment ab enters the open box. */
function segHits(a: Pt, b: Pt, box: Box): boolean {
  return (
    Math.max(a[0], b[0]) > box[0] && Math.min(a[0], b[0]) < box[2] &&
    Math.max(a[1], b[1]) > box[1] && Math.min(a[1], b[1]) < box[3]
  );
}

/** True if two axis-aligned segments run along each other closer than `near`. */
function segsRunTogether(s1: readonly [Pt, Pt], s2: readonly [Pt, Pt], near = 4.0): boolean {
  const [a, b] = s1;
  const [c, d] = s2;
  const v1 = a[0] === b[0];
  const v2 = c[0] === d[0];
  if (v1 !== v2) return false;
  if (v1) {
    const lo = Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1]));
    const hi = Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]));
    return Math.abs(a[0] - c[0]) < near && hi - lo > 1.0;
  }
  const lo = Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0]));
  const hi = Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0]));
  return Math.abs(a[1] - c[1]) < near && hi - lo > 1.0;
}

function rectPts(l: number, t: number, r: number, b: number): Pt[] {
  return [[l, t], [r, t], [r, b], [l, b]];
}

export function safeId(s: string): string {
  return s.replace(/[^A-Za-z0-9_-]/g, "_") || "task";
}

/** Smallest step of `scale` whose nominal tick spacing is at least `minPx`. */
export function chooseStep(scale: string, pxs: number, minPx: number): [number, boolean] {
  const nominal = ({
    minutes: 60, hours: 3600, days: DAY, weeks: 7 * DAY, months: 28 * DAY, years: 365 * DAY,
  } as Record<string, number>)[scale] as number;
  const steps = stepsOf(scale);
  for (const step of steps) {
    if (nominal * step * pxs >= minPx) return [step, true];
  }
  return [steps[steps.length - 1] as number, false];
}

const f2 = (x: number): string => pyFormatFixed(x, 2);
const lk = (a: string, b: string): string => `${a}\u0000${b}`;

// ---------------------------------------------------------------------- Gantt

/** Where everything went; returned by {@link GanttChart.draw} for inspection. */
export class GanttLayout {
  ticks: [PyDate, number][] = [];
  bars = new Map<string, Box>();
  phases = new Map<string, Box>();
  labels: [string, Box][] = [];
  /** (predecessor, successor, route points) in routing order. */
  arrows: [string, string, Pt[]][] = [];
  obstacles: Box[] = [];
  todayX: number | null = null;
  warnings: string[] = [];

  constructor(
    readonly schedule: Schedule,
    readonly scale: string,
    readonly step: number,
    readonly start: PyDate,
    readonly end: PyDate,
  ) {}
}

interface PhaseRec {
  label: string;
  depth: number;
  index: number;
  parent: number | null;
}

export interface GanttOptions {
  start?: PyDate | null;
  end?: PyDate | null;
  today?: PyDate | null;
  scale?: string;
  width?: number;
  dayWidth?: number | null;
  origin?: Pt;
  rowHeight?: number;
  critical?: boolean;
  legend?: boolean;
  labelHeader?: string;
  labelWidth?: number | null;
  fontSize?: number;
  /** Colour overrides keyed by Palette field name (`bar_stroke` or `barStroke`). */
  palette?: Record<string, string> | null;
}

export interface TaskOptions {
  start?: PyDate | null;
  duration?: number | null;
  end?: PyDate | null;
  after?: string | readonly string[];
  lag?: number;
  progress?: number | null;
  color?: string | null;
}

export interface MilestoneOptions {
  date?: PyDate | null;
  after?: string | readonly string[];
  color?: string | null;
}

function checkDate(value: unknown, name: string): void {
  if (value instanceof PyDateTime || !(value instanceof PyDate)) {
    throw new TypeError_(`${name} must be a datetime.date, got ${typeName(value)}`);
  }
}

function deps(after: string | readonly string[]): string[] {
  return typeof after === "string" ? [after] : [...after];
}

function uniqueId(d: Diagram, base: string): string {
  const taken = new Set(d.shapes.map((s) => s.id));
  if (!taken.has(base)) return base;
  let k = 2;
  while (taken.has(`${base}-${k}`)) k += 1;
  return `${base}-${k}`;
}

/** Width of `text` (markup allowed) as a diagram Text would set it. */
function widthOf(text: string, size: number): number {
  return measure(text, new TextStyle({ size }))[0];
}

type Rowish = ["phase" | "task", number];

/**
 * A Gantt chart drawn onto `diagram` when {@link draw} is called (or at the end of {@link run}).
 *
 * `origin` is the top-left corner of the chart; `width` the pixel width of
 * the date area (ignored when `dayWidth` gives pixels per day). `scale` is
 * `"auto"` or one of `days`, `weeks`, `months`, `years`. `start` /
 * `end` widen the date range; `start` is also the default start of tasks
 * with no date and no dependencies. `palette` overrides colours by field name.
 */
export class GanttChart {
  static readonly ROW = 28.0;
  static readonly BAR = 16.0;
  /** Half-diagonal of a milestone diamond. */
  static readonly DIAMOND = 10.0;
  static readonly TIER = 20.0;
  static readonly MIN_RUN = 10.0;

  readonly d: Diagram;
  start: PyDate | null;
  end: PyDate | null;
  today: PyDate | null;
  scale: string;
  width: number;
  dayWidth: number | null;
  origin: Pt;
  rowHeight: number;
  showCritical: boolean;
  showLegend: boolean;
  labelHeader: string;
  labelWidth: number | null;
  fontSize: number;
  paletteOverrides: Record<string, string>;
  tasks: Task[] = [];
  private phases: PhaseRec[] = [];
  private rows: Rowish[] = [];
  private stack: number[] = [];
  private drawn: GanttLayout | null = null;
  private milestones = new Set<string>();
  private exits = new Map<string, number>();

  constructor(diagram: Diagram, options: GanttOptions = {}) {
    const start = options.start ?? null;
    const end = options.end ?? null;
    const today = options.today ?? null;
    const scale = options.scale ?? "auto";
    const width = options.width ?? 720.0;
    const dayWidth = options.dayWidth ?? null;
    const origin = options.origin ?? [40.0, 40.0];
    const rowHeight = options.rowHeight ?? GanttChart.ROW;
    for (const [name, value] of [["start", start], ["end", end], ["today", today]] as const) {
      if (value !== null) checkDate(value, name);
    }
    if (start && end && end.toordinal() < start.toordinal()) throw new ValueError("end is before start");
    if (scale !== "auto" && !DATE_SCALES.includes(scale)) {
      throw new ValueError(`scale must be 'auto' or one of ${listRepr(DATE_SCALES)}, got ${pyStrRepr(scale)}`);
    }
    if (width <= 0 || (dayWidth !== null && dayWidth <= 0)) throw new ValueError("width and day_width must be positive");
    if (rowHeight < GanttChart.BAR + 4) throw new ValueError(`row_height must be at least ${pyRepr(GanttChart.BAR + 4)}`);
    this.d = diagram;
    this.start = start;
    this.end = end;
    this.today = today;
    this.scale = scale;
    this.width = width;
    this.dayWidth = dayWidth;
    this.origin = [origin[0], origin[1]];
    this.rowHeight = rowHeight;
    this.showCritical = Boolean(options.critical ?? true);
    this.showLegend = Boolean(options.legend ?? true);
    this.labelHeader = options.labelHeader ?? "Task";
    this.labelWidth = options.labelWidth ?? null;
    this.fontSize = options.fontSize ?? 12.0;
    this.paletteOverrides = { ...(options.palette ?? {}) };
    checkPalette(this.paletteOverrides);
  }

  // ------------------------------------------------------------------ model

  /** Python's `with GanttChart(...) as g:`: run `body`, then draw unless it threw or already drew. */
  run(body: (g: this) => void): this {
    assertSync(body(this), "the chart callback");
    if (this.drawn === null) this.draw();
    return this;
  }

  /** Group the tasks declared inside `body` under a phase row with a summary bar; returns the phase index. */
  phase(label: string, body?: () => void): number {
    this.checkOpen();
    const idx = this.phases.length;
    this.phases.push({
      label, depth: this.stack.length, index: idx, parent: this.stack.length ? (this.stack[this.stack.length - 1] as number) : null,
    });
    this.rows.push(["phase", idx]);
    this.stack.push(idx);
    try {
      if (body) assertSync(body(), "the phase callback");
    } finally {
      if (body) this.stack.pop();
    }
    return idx;
  }

  /** Close a phase opened with `phase(label)` and no body. */
  endPhase(): void {
    this.stack.pop();
  }

  /**
   * Add a task; returns its id.
   *
   * Give `duration` (calendar days, >= 1) or an inclusive `end` with a
   * `start`. `after` lists finish-to-start predecessors; `lag` days are
   * added after them (negative for a lead). `progress` is 0..1.
   */
  task(id: string, label: string | null = null, options: TaskOptions = {}): string {
    this.checkOpen();
    const start = options.start ?? null;
    const end = options.end ?? null;
    let duration = options.duration ?? null;
    const progress = options.progress ?? null;
    if (start !== null) checkDate(start, "start");
    if (end !== null) {
      checkDate(end, "end");
      if (start === null) throw new ValueError(`task ${pyStrRepr(id)}: end needs a start`);
      if (duration !== null) throw new ValueError(`task ${pyStrRepr(id)}: give duration or end, not both`);
      if (end.toordinal() < start.toordinal()) {
        throw new ValueError(`task ${pyStrRepr(id)}: end ${end.isoformat()} is before start ${start.isoformat()}`);
      }
      duration = end.daysSince(start) + 1;
    }
    if (duration === null) throw new ValueError(`task ${pyStrRepr(id)} needs a duration (or a start and an end)`);
    if (typeof duration !== "number" || !Number.isInteger(duration) || duration < 1) {
      throw new ValueError(`task ${pyStrRepr(id)}: duration must be a whole number of days >= 1; use milestone() for 0`);
    }
    if (progress !== null && !(0.0 <= progress && progress <= 1.0)) {
      throw new ValueError(`task ${pyStrRepr(id)}: progress must be between 0 and 1, got ${pyRepr(progress)}`);
    }
    return this.add(new Task(
      id, label !== null ? label : id, duration, start, deps(options.after ?? []), pyInt(options.lag ?? 0),
      progress, false, null, options.color ?? null,
    ));
  }

  /** Add a zero-duration milestone on `date` or when its predecessors finish. */
  milestone(id: string, label: string | null = null, options: MilestoneOptions = {}): string {
    this.checkOpen();
    const when = options.date ?? null;
    if (when !== null) checkDate(when, "date");
    return this.add(new Task(
      id, label !== null ? label : id, 0, when, deps(options.after ?? []), 0, null, true, null, options.color ?? null,
    ));
  }

  private add(t: Task): string {
    if (typeof t.id !== "string" || !t.id) throw new ValueError("a task id must be a non-empty string");
    if (this.tasks.some((x) => x.id === t.id)) throw new ScheduleError(`duplicate task id ${pyStrRepr(t.id)}`);
    t.index = this.tasks.length;
    t.phase = this.stack.length ? (this.stack[this.stack.length - 1] as number) : null;
    this.tasks.push(t);
    this.rows.push(["task", t.index]);
    return t.id;
  }

  private checkOpen(): void {
    if (this.drawn !== null) throw new RuntimeError("this chart has already been drawn");
  }

  /** Schedule the tasks (CPM) without drawing anything. */
  schedule(): Schedule {
    return schedule(this.tasks, this.start);
  }

  /** Task ids on the critical path, from the computed schedule. */
  criticalPath(): string[] {
    return this.schedule().criticalPath;
  }

  // ------------------------------------------------------------------ drawing

  /** Lay the chart out and add it to the diagram; returns the layout. */
  draw(): GanttLayout {
    this.checkOpen();
    const sched = this.schedule();
    const pal = paletteFor(this.d.theme).replaced(this.paletteOverrides);
    const loD = (this.start ?? sched.start).toordinal() < sched.start.toordinal() ? (this.start as PyDate) : sched.start;
    let hiD = (this.end ?? sched.finish).toordinal() > sched.finish.toordinal() ? (this.end as PyDate) : sched.finish;
    if (hiD.toordinal() <= loD.toordinal()) hiD = loD.addDays(1);
    let lo = loD.toordinal() * DAY;
    let hi = hiD.toordinal() * DAY;
    let [scale, step] = this.pickScale(lo, hi);
    if (scale === "days") {
      lo -= DAY;
      hi += DAY;
    } else {
      lo = periodFloor(lo, scale);
      hi = periodCeil(hi, scale);
    }
    let pxs: number;
    if (this.dayWidth !== null) {
      pxs = this.dayWidth / DAY;
    } else {
      pxs = this.width / (hi - lo);
      if (this.scale === "auto") [scale, step] = this.pickScale(lo, hi, pxs);
      else step = chooseStep(scale, pxs, this.labelRoom(scale))[0];
    }
    const width = (hi - lo) * pxs;
    const layout = new GanttLayout(sched, scale, step, PyDate.fromordinal(pyFloorDiv(lo, DAY)), PyDate.fromordinal(pyFloorDiv(hi, DAY)));

    const [x0, y0] = this.origin;
    const fs = this.fontSize;
    const { TIER, DIAMOND, BAR } = GanttChart;
    // Row labels first: their widths size the label column.
    const rowTexts: [Text, number][] = [];
    for (const [kind, idx] of this.rows) {
      if (kind === "phase") {
        const ph = this.phases[idx] as PhaseRec;
        rowTexts.push([this.d.text(ph.label, { size: fs, bold: true, maxWidth: this.labelWidth }), ph.depth * 14.0]);
      } else {
        const t = this.tasks[idx] as Task;
        const depth = t.phase !== null ? (this.phases[t.phase] as PhaseRec).depth + 1 : 0;
        rowTexts.push([this.d.text(t.label, { size: fs, maxWidth: this.labelWidth, italic: t.milestone }), depth * 14.0]);
      }
    }
    const head = this.labelHeader ? this.d.text(`**${this.labelHeader}**`, { size: fs }) : null;
    let colW = head ? head.bounds.width : 0.0;
    for (const [w, ind] of rowTexts) colW = Math.max(colW, w.bounds.width + ind);
    // Percent complete sits in its own column, so no label stands in the arrows' way.
    const hasProgress = this.tasks.some((t) => t.progress !== null);
    const doneHead = hasProgress ? this.d.text("**Done**", { size: fs - 1 }) : null;
    const doneW = doneHead ? Math.max(doneHead.bounds.width, widthOf("100%", fs - 1)) : 0.0;
    const doneRight = x0 + colW + 16.0 + doneW;
    const cx0 = (doneHead ? doneRight : x0 + colW) + 18.0;
    const cx1 = cx0 + width;

    const X = (s: number): number => cx0 + (s - lo) * pxs;

    const upper = upperScale(scale);
    const tiers = upper ? 2 : 1;
    const rowsTop = y0 + tiers * TIER;
    const heights = rowTexts.map(([txt]) => Math.max(this.rowHeight, txt.bounds.height + 8.0));
    const tops = [rowsTop];
    for (const h of heights) tops.push((tops[tops.length - 1] as number) + h);
    const rowsBottom = tops[tops.length - 1] as number;

    const addLabel = (kind: string, txt: Text): void => {
      const b = txt.bounds;
      layout.labels.push([kind, [b.x, b.y, b.right, b.bottom]]);
    };

    // Header band, tiers and the label column heading.
    this.d.polygon(rectPts(x0, y0, cx1, rowsTop), { style: new Style({ fill: pal.header, stroke: "none" }), z: -4 });
    if (head !== null) {
      head.at(x0, y0 + (tiers * TIER) / 2, "left_center");
      addLabel("header", head);
    }
    if (doneHead !== null) {
      doneHead.at(doneRight, y0 + (tiers * TIER) / 2, "right_center");
      addLabel("header", doneHead);
    }
    const ticks = ticksS(lo, hi, scale, step);
    layout.ticks = ticks.map((s) => [PyDate.fromordinal(pyFloorDiv(s, DAY)), X(s)]);
    const grid = ticks.map((s) => `M ${f2(X(s))} ${f2(rowsTop)} V ${f2(rowsBottom)}`);
    const lowerY = y0 + (tiers - 1) * TIER;
    let bounds = [...ticks, ...(!ticks.length || ticks[ticks.length - 1] !== hi ? [hi] : [])];
    if (!ticks.length || ticks[0] !== lo) bounds = [lo, ...bounds];
    const tickSet = new Set(ticks);
    for (let i = 0; i + 1 < bounds.length; i++) {
      const a = bounds[i] as number;
      const b = bounds[i + 1] as number;
      if (!tickSet.has(a)) continue; // the partial cell before the first tick stays blank
      const text = tickLabel(a, scale);
      if (X(b) - X(a) >= widthOf(text, fs - 2) + 4) {
        const txt = this.d.text(text, { size: fs - 2 });
        txt.at((X(a) + X(b)) / 2, lowerY + TIER / 2, "center");
        addLabel("tick", txt);
      }
    }
    const seps = ticks.map((s) => `M ${f2(X(s))} ${f2(lowerY)} V ${f2(rowsTop)}`);
    if (upper) {
      const periods = ticksS(lo, hi, upper, 1);
      const pb = [
        ...(!periods.length || periods[0] !== lo ? [lo] : []),
        ...periods,
        ...(periods[periods.length - 1] !== hi || !periods.length ? [hi] : []),
      ];
      for (let i = 0; i + 1 < pb.length; i++) {
        const a = pb[i] as number;
        const b = pb[i + 1] as number;
        const text = `**${upperLabel(a, upper)}**`;
        const room = X(b) - X(a);
        const w = widthOf(text, fs - 1);
        if (room >= w + 8) {
          const txt = this.d.text(text, { size: fs - 1 });
          if (room >= w + 40) txt.at(X(a) + 6, y0 + TIER / 2, "left_center");
          else txt.at((X(a) + X(b)) / 2, y0 + TIER / 2, "center");
          addLabel("tick", txt);
        }
      }
      for (const s of periods) if (s !== lo) seps.push(`M ${f2(X(s))} ${f2(y0)} V ${f2(rowsTop)}`);
      seps.push(`M ${f2(cx0)} ${f2(lowerY)} H ${f2(cx1)}`);
    }
    this.d.path([...seps, `M ${f2(cx0)} ${f2(y0)} V ${f2(rowsBottom)}`].join(" "), {
      style: new Style({ fill: "none", stroke: pal.grid, strokeWidth: 0.8 }), z: -3,
    });
    if (grid.length) {
      this.d.path(grid.join(" "), { style: new Style({ fill: "none", stroke: pal.grid, strokeWidth: 0.6 }), z: -3 });
    }

    // Rows.
    const crit = new Set(this.showCritical ? sched.critical : []);
    const anchorOf = new Map<string, [number, number, number, number]>(); // id -> (left, right, cy, half)
    const obstacles: [string, Box][] = [];
    const phaseSpan = new Map<number, [number, number]>();
    for (const t of this.tasks) {
      let p = t.phase;
      const st = sched.tasks.get(t.id) as Scheduled;
      while (p !== null) {
        let span = phaseSpan.get(p);
        if (span === undefined) {
          span = [st.start.toordinal(), st.finish.toordinal()];
          phaseSpan.set(p, span);
        }
        span[0] = Math.min(span[0], st.start.toordinal());
        span[1] = Math.max(span[1], st.finish.toordinal());
        p = (this.phases[p] as PhaseRec).parent;
      }
    }
    const taskRow = new Map<string, number>();
    for (let r = 0; r < this.rows.length; r++) {
      const [kind, idx] = this.rows[r] as Rowish;
      const [txt, indent] = rowTexts[r] as [Text, number];
      const top = tops[r] as number;
      const bottom = tops[r + 1] as number;
      const cy = (top + bottom) / 2;
      txt.at(x0 + indent, cy, "left_center");
      addLabel("row", txt);
      if (kind === "phase") {
        this.d.polygon(rectPts(x0, top, cx1, bottom), { style: new Style({ fill: pal.band, stroke: "none" }), z: -5 });
        const span = phaseSpan.get(idx);
        if (span) {
          const a = X(span[0] * DAY);
          const b = X(span[1] * DAY);
          const k = Math.min(5.0, (b - a) / 3);
          const pts: Pt[] = [[a, cy - 4], [b, cy - 4], [b, cy + 6], [b - k, cy + 2], [a + k, cy + 2], [a, cy + 6]];
          this.d.polygon(pts, { style: new Style({ fill: pal.phase, stroke: "none" }), z: 1 });
          const box: Box = [a, cy - 4, b, cy + 6];
          layout.phases.set((this.phases[idx] as PhaseRec).label, box);
          obstacles.push(["phase", box]);
        }
        continue;
      }
      const t = this.tasks[idx] as Task;
      taskRow.set(t.id, r);
      const st = sched.tasks.get(t.id) as Scheduled;
      const isCrit = crit.has(t.id);
      if (t.milestone) {
        const mx = X(st.start.toordinal() * DAY);
        const h = DIAMOND;
        const fill = t.color || (isCrit ? pal.critical : pal.milestone);
        this.d.polygon([[mx, cy - h], [mx + h, cy], [mx, cy + h], [mx - h, cy]], {
          style: new Style({ fill, stroke: fill, strokeWidth: 1.0 }), z: 2,
        });
        const box: Box = [mx - h, cy - h, mx + h, cy + h];
        anchorOf.set(t.id, [mx - h, mx, cy, h]);
        this.milestones.add(t.id);
        const dateTxt = this.d.text(`${MONTHS[st.start.month - 1]} ${st.start.day}`, { size: fs - 2 });
        dateTxt.at(mx + h + 5, cy, "left_center");
        addLabel("bar", dateTxt);
        obstacles.push([t.id, box]);
        const ob = dateTxt.bounds;
        obstacles.push(["", [ob.x, ob.y, ob.right, ob.bottom]]);
        layout.bars.set(t.id, box);
        continue;
      }
      const a = X(st.start.toordinal() * DAY);
      const b = X(st.finish.toordinal() * DAY);
      const half = BAR / 2;
      const fill = t.color || (isCrit ? pal.criticalFill : pal.bar);
      const stroke = isCrit ? pal.critical : pal.barStroke;
      this.d.polygon(rectPts(a, cy - half, b, cy + half), { style: new Style({ fill, stroke: "none" }), z: 0 });
      if (t.progress) {
        const done = a + (b - a) * t.progress;
        this.d.polygon(rectPts(a, cy - half, done, cy + half), {
          style: new Style({ fill: pal.progress, stroke: "none", fillOpacity: 0.75 }), z: 1,
        });
      }
      this.d.polygon(rectPts(a, cy - half, b, cy + half), {
        style: new Style({ fill: "none", stroke, strokeWidth: isCrit ? 1.6 : 1.0 }), z: 2,
      });
      const box: Box = [a, cy - half, b, cy + half];
      layout.bars.set(t.id, box);
      anchorOf.set(t.id, [a, b, cy, half]);
      obstacles.push([t.id, box]);
      if (t.progress !== null) {
        const pct = this.d.text(`${pyRound(t.progress * 100)}%`, { size: fs - 1 });
        pct.at(doneRight, cy, "right_center");
        addLabel("progress", pct);
      }
    }

    // Today line, with its label under the rows.
    if (this.today !== null) {
      const ts = this.today.toordinal() * DAY;
      if (lo <= ts && ts <= hi) {
        const tx = X(ts);
        layout.todayX = tx;
        this.d.path(`M ${f2(tx)} ${f2(y0)} V ${f2(rowsBottom + 2)}`, {
          style: new Style({ fill: "none", stroke: pal.today, strokeWidth: 1.4, dash: "5,3" }), z: -1,
        });
        const tt = this.d.text("today", { size: fs - 2, color: pal.today, italic: true });
        tt.at(tx, rowsBottom + 4, "top_center");
        addLabel("today", tt);
      }
    }

    // Dependency arrows.
    layout.obstacles = obstacles.map(([, b]) => b);
    this.routeAll(layout, sched, taskRow, tops, anchorOf, obstacles, crit, pal, cx0);

    // Legend.
    if (this.showLegend) this.legend(layout, pal, cx0, rowsBottom + 26, crit, fs);
    this.drawn = layout;
    for (const w of layout.warnings) warnLayout(w);
    return layout;
  }

  private labelRoom(scale: string): number {
    return (({ days: 20.0, weeks: 22.0, months: 30.0, years: 36.0 } as Record<string, number>)[scale] as number * this.fontSize) / 12.0;
  }

  private pickScale(lo: number, hi: number, pxsIn: number | null = null): [string, number] {
    const pxs = pxsIn !== null ? pxsIn : this.dayWidth ? this.dayWidth / DAY : this.width / Math.max(hi - lo, DAY);
    if (this.scale !== "auto") return [this.scale, chooseStep(this.scale, pxs, this.labelRoom(this.scale))[0]];
    // The finest scale whose every cell can hold a label (days only while the
    // chart is short enough to read day by day); then the finest with a coarser step.
    for (const whole of [true, false]) {
      for (const scale of DATE_SCALES) {
        const [step, ok] = chooseStep(scale, pxs, this.labelRoom(scale));
        if (ok && (step === 1 || !whole) && !(scale === "days" && hi - lo > 45 * DAY)) return [scale, step];
      }
    }
    const ys = stepsOf("years");
    return ["years", ys[ys.length - 1] as number];
  }

  // ------------------------------------------------------------------ routing

  private routeAll(
    layout: GanttLayout, sched: Schedule, taskRow: Map<string, number>, tops: number[],
    anchorOf: Map<string, [number, number, number, number]>, obstacles: [string, Box][], crit: Set<string>,
    pal: Palette, cx0: number,
  ): void {
    const used: [[Pt, Pt], string, string][] = [];
    const sources = new Map<string, unknown>();
    const targets = new Map<string, unknown>();
    const links = new Set<string>(this.showCritical ? sched.criticalLinks.map(([p, s]) => lk(p, s)) : []);
    const pairs: [string, string][] = [];
    for (const t of this.tasks) for (const p of new Set(t.after)) pairs.push([p, t.id]);
    // Critical links first, so they get the cleanest lines.
    pairs.sort((a, b) => Number(!links.has(lk(...a))) - Number(!links.has(lk(...b))));
    for (const [pred, succ] of pairs) {
      const pts = this.route(pred, succ, taskRow, tops, anchorOf, obstacles, used, cx0, layout);
      layout.arrows.push([pred, succ, pts]);
      for (let i = 0; i + 1 < pts.length; i++) used.push([[pts[i] as Pt, pts[i + 1] as Pt], pred, succ]);
    }
    // Draw the critical links last, so a trunk they share is drawn in their colour.
    const ordered = [...layout.arrows].sort((a, b) => Number(links.has(lk(a[0], a[1]))) - Number(links.has(lk(b[0], b[1]))));
    for (const [pred, succ, pts] of ordered) {
      const first = pts[0] as Pt;
      const last = pts[pts.length - 1] as Pt;
      const key = `${pred}\u0000${first[0]}`;
      if (!sources.has(key)) {
        sources.set(key, this.d.point(first[0], first[1], { id: uniqueId(this.d, `${safeId(pred)}-finish`) }));
      }
      const endKey = `${succ}\u0000${last[0]}\u0000${last[1]}`;
      if (!targets.has(endKey)) {
        targets.set(endKey, this.d.point(last[0], last[1], { id: uniqueId(this.d, `${safeId(succ)}-start`) }));
      }
      const isCrit = links.has(lk(pred, succ));
      this.d.connect(sources.get(key), targets.get(endKey), {
        color: isCrit ? pal.critical : pal.arrow,
        manualWaypoints: pts.map((p) => new Point(p[0], p[1])),
        width: isCrit ? 1.6 : 1.1,
        arrowSize: 0.8,
        cornerRadius: 2.0,
        metadata: { dependency: "finish-to-start", critical: isCrit },
      });
    }
    void crit;
  }

  /**
   * An orthogonal finish-to-start line from `pred` to `succ`.
   *
   * Candidates, in order of preference, each tried first against every mark
   * and then with phase summary bars allowed to be crossed: an L (out of the
   * predecessor's bottom, along the successor's row into its left end); for
   * a milestone, a dog-leg into its top vertex; and a five-segment route that
   * runs along the gap between two rows. A candidate is taken if no segment
   * enters a bar, a diamond or a label (inflated by 2 px), and no segment runs
   * along an earlier arrow that shares neither end. Fan-outs from one
   * predecessor reuse its exit, so they share a trunk.
   */
  private route(
    pred: string, succ: string, taskRow: Map<string, number>, tops: number[],
    anchorOf: Map<string, [number, number, number, number]>, obstacles: [string, Box][],
    used: [[Pt, Pt], string, string][], cx0: number, layout: GanttLayout,
  ): Pt[] {
    const MIN_RUN = GanttChart.MIN_RUN;
    const [pl, pr, pcy, ph] = anchorOf.get(pred) as [number, number, number, number];
    const [sl, sr, scy, sh] = anchorOf.get(succ) as [number, number, number, number];
    const prow = taskRow.get(pred) as number;
    const srow = taskRow.get(succ) as number;
    const down = srow > prow;
    const sgn = down ? 1.0 : -1.0;
    const exitY = pcy + sgn * ph;
    const entry: Pt = [sl, scy];
    const hard = obstacles.filter(([owner]) => owner !== pred && owner !== succ).map(([, b]) => b);
    const soft = obstacles.filter(([owner]) => owner !== pred && owner !== succ && owner !== "phase").map(([, b]) => b);

    const clear = (a: Pt, b: Pt, blockers: Box[]): boolean => {
      if (blockers.some((o) => segHits(a, b, [o[0] - 3, o[1] - 3, o[2] + 3, o[3] + 3]))) return false;
      return !used.some(([seg, p, s]) => p !== pred && s !== succ && segsRunTogether([a, b], seg));
    };
    const pathClear = (pts: Pt[], blockers: Box[]): boolean => {
      for (let i = 0; i + 1 < pts.length; i++) if (!clear(pts[i] as Pt, pts[i + 1] as Pt, blockers)) return false;
      return true;
    };

    let exits: number[];
    if (this.milestones.has(pred)) {
      // leave a diamond from its bottom (or top) vertex
      exits = [pr];
    } else {
      const scan: number[] = [];
      let x = pr - 4.0;
      while (x >= pl + 2.0 - 1e-9) {
        scan.push(pyRound(x, 2));
        x -= 3.0;
      }
      // Prefer exits that leave room for the arrowhead before a successor
      // starting right at the finish; then the rest.
      exits = [...scan.filter((v) => v <= pr - MIN_RUN), ...scan.filter((v) => !(v <= pr - MIN_RUN))];
      if (!exits.length) exits = [pyRound((pl + pr) / 2, 2)];
    }
    const prev = this.exits.get(pred);
    if (prev !== undefined) {
      const at = exits.indexOf(prev);
      if (at >= 0) {
        exits.splice(at, 1);
        exits.unshift(prev);
      }
    }
    const channels: number[] = [];
    if (down) for (let r = srow - 1; r > prow - 1; r--) channels.push(tops[r + 1] as number);
    else for (let r = srow + 1; r < prow + 1; r++) channels.push(tops[r] as number);
    const cols: number[] = [];
    {
      let x = entry[0] - MIN_RUN;
      while (x >= cx0 + 2) {
        cols.push(pyRound(x, 2));
        x -= 3.0;
      }
    }

    const self = this;
    function* candidatesSimple(): Generator<Pt[]> {
      for (const x of exits) {
        if (entry[0] - x >= MIN_RUN) yield [[x, exitY], [x, scy], entry];
      }
      if (self.milestones.has(succ)) {
        const mx = sr;
        const tip = scy - sgn * sh;
        if (!self.milestones.has(pred) && pl + 2.0 <= mx && mx <= pr) {
          yield [[mx, exitY], [mx, tip]]; // the diamond hangs under the bar: drop straight in
        }
        for (const ych of channels) {
          if (Math.abs(tip - ych) < MIN_RUN) continue;
          for (const x of exits) {
            if (Math.abs(x - mx) < 1.0) yield [[x, exitY], [mx, tip]];
            else yield [[x, exitY], [x, ych], [mx, ych], [mx, tip]];
          }
        }
      }
    }
    function* candidatesChannel(blockers: Box[]): Generator<Pt[]> {
      for (const ych of channels) {
        for (const x of exits) {
          if (!clear([x, exitY], [x, ych], blockers)) continue;
          for (const xc of cols) {
            if (Math.abs(xc - x) >= 1.0) yield [[x, exitY], [x, ych], [xc, ych], [xc, scy], entry];
          }
        }
      }
    }

    for (const blockers of [hard, soft]) {
      for (const pts of candidatesSimple()) {
        if (pathClear(pts, blockers)) return this.took(pred, pts);
      }
    }
    for (const blockers of [hard, soft]) {
      for (const pts of candidatesChannel(blockers)) {
        if (pathClear(pts, blockers)) return this.took(pred, pts);
      }
    }
    layout.warnings.push(`gantt: no clear route for dependency ${pred} -> ${succ}; drawn over other marks`);
    const x = exits[0] as number;
    if (entry[0] - x >= MIN_RUN || !channels.length) return this.took(pred, [[x, exitY], [x, scy], entry]);
    const xc = entry[0] - MIN_RUN;
    const c0 = channels[0] as number;
    return this.took(pred, [[x, exitY], [x, c0], [xc, c0], [xc, scy], entry]);
  }

  private took(pred: string, pts: Pt[]): Pt[] {
    if (!this.exits.has(pred)) this.exits.set(pred, (pts[0] as Pt)[0]);
    return pts;
  }

  // ------------------------------------------------------------------ legend

  private legend(layout: GanttLayout, pal: Palette, x0: number, y: number, crit: Set<string>, fs: number): void {
    let x = x0;
    const entries: [string, string][] = [["bar", "Task"]];
    if (this.tasks.some((t) => t.progress)) entries.push(["progress", "Complete"]);
    if (crit.size) entries.push(["critical", "Critical path"]);
    if (this.tasks.some((t) => t.milestone)) entries.push(["milestone", "Milestone"]);
    if (layout.todayX !== null) entries.push(["today", "Today"]);
    const cy = y + 8;
    for (const [kind, text] of entries) {
      if (kind === "milestone") {
        const h = 6.0;
        this.d.polygon([[x + 9, cy - h], [x + 9 + h, cy], [x + 9, cy + h], [x + 9 - h, cy]], {
          style: new Style({ fill: pal.milestone, stroke: "none" }), z: 2,
        });
      } else if (kind === "today") {
        this.d.path(`M ${f2(x + 9)} ${f2(cy - 8)} V ${f2(cy + 8)}`, {
          style: new Style({ fill: "none", stroke: pal.today, strokeWidth: 1.4, dash: "5,3" }), z: 2,
        });
      } else {
        const fill = ({ bar: pal.bar, progress: pal.progress, critical: pal.criticalFill } as Record<string, string>)[kind] as string;
        const stroke = kind === "critical" ? pal.critical : pal.barStroke;
        this.d.polygon(rectPts(x, cy - 6, x + 18, cy + 6), { style: new Style({ fill, stroke, strokeWidth: 1.0 }), z: 2 });
      }
      const txt = this.d.text(text, { size: fs - 1 });
      txt.at(x + 24, cy, "left_center");
      const b = txt.bounds;
      layout.labels.push(["legend", [b.x, b.y, b.right, b.bottom]]);
      x = b.right + 18;
    }
  }
}

// ---------------------------------------------------------------------- Timeline

export interface EventRec {
  t: number;
  label: string;
  side: string;
  color: string | null;
  marker: string;
  bold: boolean;
  index: number;
}

export interface SpanRec {
  a: number;
  b: number;
  label: string;
  color: string | null;
  index: number;
}

/** Where everything went; returned by {@link Timeline.draw}. */
export class TimelineLayout {
  ticks: [number, number][] = [];
  /** label, x, level, side, box */
  events: [string, number, number, string, Box][] = [];
  stems: [Pt, Pt][] = [];
  labels: [string, Box][] = [];
  spans: [string, Box][] = [];

  constructor(
    readonly scale: string,
    readonly step: number,
  ) {}
}

/**
 * Stack flag labels: item `i` is a stem at `x` with a label `w` wide to its right.
 *
 * Returns a level per item (0 nearest the axis). No two labels overlap and no
 * stem crosses another item's label: items are placed from the right, each on
 * the lowest level whose label ends before every stem already placed on that
 * level or higher. Ties in `x` keep the earlier item higher.
 */
export function packLevels(items: readonly (readonly [number, number])[], pad = 5.0, gap = 8.0): number[] {
  const order = items.map((_, i) => i);
  order.sort((i, j) => {
    const a = (items[i] as readonly [number, number])[0];
    const b = (items[j] as readonly [number, number])[0];
    return a < b ? 1 : a > b ? -1 : j - i;
  });
  const placed: [number, number][] = []; // (stem x, level)
  const levels = items.map(() => 0);
  for (const i of order) {
    const [x, w] = items[i] as readonly [number, number];
    const right = x + pad + w + gap;
    let k = 0;
    for (;;) {
      let limit = Infinity;
      for (const [px, lv] of placed) if (lv >= k && px < limit) limit = px;
      if (right <= limit) break;
      k += 1;
    }
    levels[i] = k;
    placed.push([x, k]);
  }
  return levels;
}

export interface TimelineOptions {
  start?: When | null;
  end?: When | null;
  scale?: string;
  width?: number;
  origin?: Pt;
  labelWidth?: number;
  fontSize?: number;
  palette?: Record<string, string> | null;
}

export interface EventOptions {
  side?: string;
  color?: string | null;
  marker?: string;
  bold?: boolean;
}

/**
 * Dated events on a ruler, labels stacked so that none overlap.
 *
 * `event` adds a marker with a flag label `above` or `below` the ruler;
 * `span` shades a period (an outage, a release train) and labels it in a lane
 * under the chart. Dates may be `PyDate` or naive `PyDateTime`. `width` is
 * the ruler length in pixels; `labelWidth` wraps long labels.
 */
export class Timeline {
  static readonly RULER = 22.0;
  static readonly STEM0 = 14.0;
  static readonly VGAP = 6.0;
  static readonly PAD = 5.0;

  readonly d: Diagram;
  start: number | null;
  end: number | null;
  scale: string;
  width: number;
  origin: Pt;
  labelWidth: number;
  fontSize: number;
  paletteOverrides: Record<string, string>;
  events: EventRec[] = [];
  spans: SpanRec[] = [];
  private drawn: TimelineLayout | null = null;

  constructor(diagram: Diagram, options: TimelineOptions = {}) {
    const scale = options.scale ?? "auto";
    const width = options.width ?? 900.0;
    const labelWidth = options.labelWidth ?? 170.0;
    if (scale !== "auto" && !SCALES.includes(scale)) {
      throw new ValueError(`scale must be 'auto' or one of ${listRepr(SCALES)}, got ${pyStrRepr(scale)}`);
    }
    if (width <= 0 || labelWidth <= 0) throw new ValueError("width and label_width must be positive");
    this.d = diagram;
    this.start = options.start == null ? null : toSeconds(options.start);
    this.end = options.end == null ? null : toSeconds(options.end);
    if (this.start !== null && this.end !== null && this.end <= this.start) throw new ValueError("end must be after start");
    this.scale = scale;
    this.width = width;
    const origin = options.origin ?? [40.0, 40.0];
    this.origin = [origin[0], origin[1]];
    this.labelWidth = labelWidth;
    this.fontSize = options.fontSize ?? 12.0;
    this.paletteOverrides = { ...(options.palette ?? {}) };
    checkPalette(this.paletteOverrides);
  }

  /** Python's `with Timeline(...) as t:`: run `body`, then draw unless it already drew. */
  run(body: (t: this) => void): this {
    assertSync(body(this), "the chart callback");
    if (this.drawn === null) this.draw();
    return this;
  }

  /** Add an event; returns its index. */
  event(when: When, label: string, options: EventOptions = {}): number {
    if (this.drawn !== null) throw new RuntimeError("this timeline has already been drawn");
    const side = options.side ?? "above";
    const marker = options.marker ?? "dot";
    if (side !== "above" && side !== "below") throw new ValueError(`side must be 'above' or 'below', got ${pyStrRepr(side)}`);
    if (marker !== "dot" && marker !== "diamond") {
      throw new ValueError(`marker must be 'dot' or 'diamond', got ${pyStrRepr(marker)}`);
    }
    this.events.push({
      t: toSeconds(when), label, side, color: options.color ?? null, marker, bold: options.bold ?? false, index: this.events.length,
    });
    return this.events.length - 1;
  }

  /** Shade the period from `start` to `end` and label it in a lane below. */
  span(start: When, end: When, label: string, options: { color?: string | null } = {}): number {
    if (this.drawn !== null) throw new RuntimeError("this timeline has already been drawn");
    const a = toSeconds(start);
    const b = toSeconds(end);
    if (b <= a) throw new ValueError(`span ${pyStrRepr(label)}: end must be after start`);
    this.spans.push({ a, b, label, color: options.color ?? null, index: this.spans.length });
    return this.spans.length - 1;
  }

  private range(): [number, number] {
    const times = [
      ...this.events.map((e) => e.t), ...this.spans.map((s) => s.a), ...this.spans.map((s) => s.b),
    ];
    if (this.start !== null) times.push(this.start);
    if (this.end !== null) times.push(this.end);
    if (!times.length) throw new ValueError("nothing to draw: add an event or a span first");
    const lo = Math.min(...times);
    const hi = Math.max(...times);
    if (hi === lo) {
      const pad = pyMod(lo, DAY) === 0 ? pyFloorDiv(DAY, 2) : 1800;
      return [lo - pad, hi + pad];
    }
    const pad = pyFloorDiv(hi - lo, 25);
    return [this.start !== null ? this.start : lo - pad, this.end !== null ? this.end : hi + pad];
  }

  /** Lay the timeline out and add it to the diagram; returns the layout. */
  draw(): TimelineLayout {
    if (this.drawn !== null) throw new RuntimeError("this timeline has already been drawn");
    const { RULER, STEM0, VGAP, PAD } = Timeline;
    const pal = paletteFor(this.d.theme).replaced(this.paletteOverrides);
    const [lo, hi] = this.range();
    const pxs = this.width / (hi - lo);
    const [x0, y0] = this.origin;
    const fs = this.fontSize;
    const X = (s: number): number => x0 + (s - lo) * pxs;

    // Ruler ticks: the finest scale whose centred labels do not touch.
    const scales = this.scale === "auto" ? SCALES : [this.scale];
    let chosen: [string, number, number[]] | null = null;
    for (const sc of scales) {
      for (const st of stepsOf(sc)) {
        const ts = ticksS(lo, hi, sc, st, 60);
        if (ts.length > 60) continue;
        const ws = ts.map((s) => widthOf(tickLabel(s, sc, true), fs - 2));
        let ok = ts.length >= 2;
        if (ok) {
          for (let i = 0; i + 1 < ts.length; i++) {
            if (!(X(ts[i + 1] as number) - X(ts[i] as number) >= ((ws[i] as number) + (ws[i + 1] as number)) / 2 + 10)) {
              ok = false;
              break;
            }
          }
        }
        if (ok) {
          chosen = [sc, st, ts];
          break;
        }
        if (ts.length < 2 && this.scale !== "auto") {
          chosen = [sc, st, ts];
          break;
        }
      }
      if (chosen) break;
    }
    if (chosen === null) {
      const sc = scales[scales.length - 1] as string;
      const ss = stepsOf(sc);
      const last = ss[ss.length - 1] as number;
      chosen = [sc, last, ticksS(lo, hi, sc, last)];
    }
    const [scale, step, ts] = chosen;
    const out = new TimelineLayout(scale, step);

    // Measure the event labels, then pack each side.
    const texts: Text[] = this.events.map((e) =>
      this.d.text(e.bold ? `**${e.label}**` : e.label, { size: fs, maxWidth: this.labelWidth }),
    );
    const levels = new Map<number, number>();
    for (const side of ["above", "below"]) {
      const idx: number[] = [];
      this.events.forEach((e, i) => {
        if (e.side === side) idx.push(i);
      });
      const packed = packLevels(idx.map((i) => [X((this.events[i] as EventRec).t), (texts[i] as Text).bounds.width] as const), PAD);
      idx.forEach((i, j) => levels.set(i, packed[j] as number));
    }

    const offsets = (side: string): number[] => {
      const hs = new Map<number, number>();
      this.events.forEach((e, i) => {
        if (e.side === side) {
          const lv = levels.get(i) as number;
          hs.set(lv, Math.max(hs.get(lv) ?? 0.0, (texts[i] as Text).bounds.height));
        }
      });
      const off = [STEM0];
      let maxK = -1;
      for (const k of hs.keys()) if (k > maxK) maxK = k;
      for (let k = 0; k < maxK + 1; k++) off.push((off[off.length - 1] as number) + (hs.get(k) ?? 0.0) + VGAP);
      return off;
    };

    const up = offsets("above");
    const dn = offsets("below");
    const rulerTop = y0 + (up.length > 1 ? (up[up.length - 1] as number) - VGAP : 0.0);
    const rulerBottom = rulerTop + RULER;
    const topOfContent = y0;

    // Ruler band, ticks and their labels.
    this.d.polygon(rectPts(X(lo), rulerTop, X(hi), rulerBottom), {
      style: new Style({ fill: pal.header, stroke: pal.grid, strokeWidth: 0.8 }), z: -2,
    });
    const marks: string[] = [];
    for (const s of ts) {
      const x = X(s);
      marks.push(`M ${f2(x)} ${f2(rulerTop)} v 4 M ${f2(x)} ${f2(rulerBottom)} v -4`);
      out.ticks.push([s, x]);
      const text = tickLabel(s, scale, true);
      const half = widthOf(text, fs - 2) / 2;
      if (x - half < X(lo) + 2 || x + half > X(hi) - 2) continue; // a label that would stick out of the ruler is left off
      const txt = this.d.text(text, { size: fs - 2 });
      txt.at(x, (rulerTop + rulerBottom) / 2, "center");
      const b = txt.bounds;
      out.labels.push(["tick", [b.x, b.y, b.right, b.bottom]]);
    }
    if (marks.length) {
      this.d.path(marks.join(" "), { style: new Style({ fill: "none", stroke: pal.grid, strokeWidth: 0.8 }), z: -1 });
    }

    // Events: marker on the ruler edge, a stem, and the flag label.
    this.events.forEach((e, i) => {
      const x = X(e.t);
      const k = levels.get(i) as number;
      const txt = texts[i] as Text;
      const colour = e.color || pal.event;
      let edge: number;
      let tip: number;
      if (e.side === "above") {
        edge = rulerTop;
        const labelBottom = rulerTop - (up[k] as number);
        txt.at(x + PAD, labelBottom, "bottom_left");
        tip = labelBottom - txt.bounds.height;
      } else {
        edge = rulerBottom;
        const labelTop = rulerBottom + (dn[k] as number);
        txt.at(x + PAD, labelTop, "top_left");
        tip = labelTop + txt.bounds.height;
      }
      this.d.path(`M ${f2(x)} ${f2(edge)} V ${f2(tip)}`, {
        style: new Style({ fill: "none", stroke: colour, strokeWidth: 1.0 }), z: 0,
      });
      const r = 4.0;
      let ring: Pt[];
      if (e.marker === "diamond") {
        ring = [[x, edge - r - 1], [x + r + 1, edge], [x, edge + r + 1], [x - r - 1, edge]];
      } else {
        ring = [];
        for (let j = 0; j < 20; j++) {
          ring.push([x + r * pyCos((2 * Math.PI * j) / 20), edge + r * pySin((2 * Math.PI * j) / 20)]);
        }
      }
      this.d.polygon(ring, { style: new Style({ fill: colour, stroke: pal.header, strokeWidth: 1.0 }), z: 2 });
      const b = txt.bounds;
      const box: Box = [b.x, b.y, b.right, b.bottom];
      out.events.push([e.label, x, k, e.side, box]);
      out.labels.push(["event", box]);
      out.stems.push([[x, edge], [x, tip]]);
    });

    // Spans: a shaded band behind everything, labelled in lanes under the chart.
    const bottomOfContent = rulerBottom + (dn.length > 1 ? (dn[dn.length - 1] as number) - VGAP : 0);
    const laneTop = bottomOfContent + 14;
    const lanes: number[] = []; // right edge in each lane
    const spanTexts = this.spans.map((s) => this.d.text(s.label, { size: fs - 1 }));
    const pairs = this.spans.map((s, i) => [s, spanTexts[i] as Text] as const);
    pairs.sort((p, q) => p[0].a - q[0].a || p[0].index - q[0].index);
    for (const [s, txt] of pairs) {
      const a = X(s.a);
      const b = X(s.b);
      const right = Math.max(b, a + 4 + txt.bounds.width) + 10;
      let lane = lanes.findIndex((rr) => rr <= a);
      if (lane < 0) {
        lanes.push(right);
        lane = lanes.length - 1;
      } else {
        lanes[lane] = right;
      }
      const laneH = txt.bounds.height + 12;
      const ly = laneTop + lane * laneH;
      const colour = s.color || pal.span;
      this.d.polygon(rectPts(a, topOfContent - 6, b, ly), {
        style: new Style({ fill: colour, stroke: "none", fillOpacity: 0.12 }), z: -5,
      });
      this.d.polygon(rectPts(a, ly, b, ly + 4), { style: new Style({ fill: colour, stroke: "none" }), z: 1 });
      txt.at(a + 2, ly + 6, "top_left");
      const tb = txt.bounds;
      out.labels.push(["span", [tb.x, tb.y, tb.right, tb.bottom]]);
      out.spans.push([s.label, [a, ly, b, ly + 4]]);
    }
    this.drawn = out;
    return out;
  }
}
