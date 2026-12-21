import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Diagram } from "../../src/diagram.js";
import { setLayoutWarningHandler } from "../../src/layout/base.js";
import { pyRepr } from "../../src/py/format.js";
import * as G from "../../src/gantt.js";
import { GanttChart, PyDate, PyDateTime, Task, Timeline, date, datetime, parseWhen } from "../../src/gantt.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/gantt.json", import.meta.url), "utf8"));

const R = (x: number): string => pyRepr(x);
const iso = (d: PyDate): string => d.isoformat();
const box = (b: readonly number[]): string[] => b.map(R);
const pts = (p: readonly (readonly number[])[]): string[][] => p.map((q) => q.map(R));
const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const camelKeys = (o: any): any => Object.fromEntries(Object.entries(o).map(([k, v]) => [camel(k), v]));

function outcome(fn: () => unknown): any {
  try {
    return { out: fn() };
  } catch (e: any) {
    return { error: e.name, message: e.message };
  }
}
const expectOutcome = (got: any, rec: any): void => {
  if ("error" in rec) expect(got).toEqual({ error: rec.error, message: rec.message });
  else expect(got.error === undefined ? got : { error: got.error, message: got.message }).toEqual({ out: rec.out });
};

describe("gantt time and ticks", () => {
  it("to_seconds", () => {
    for (const r of corpus.to_seconds) expect(G.toSeconds(parseWhen(r.in))).toBe(r.out);
  });
  it("to_seconds rejects non-dates", () => {
    const bad: Record<string, unknown> = { "'x'": "x", "3": 3, None: null, "2.5": 2.5 };
    for (const r of corpus.to_seconds_bad) {
      expectOutcome(outcome(() => G.toSeconds(bad[r.in] as never)), r);
    }
  });
  it("from_seconds", () => {
    for (const r of corpus.from_seconds) expect(G.fromSeconds(r.in).isoformat()).toBe(r.out);
  });
  it("date_ticks", () => {
    for (const r of corpus.date_ticks) {
      const got = outcome(() => G.dateTicks(parseWhen(r.lo), parseWhen(r.hi), r.scale, r.step).map(iso));
      expectOutcome(got, r);
    }
  });
  it("tick_label", () => {
    for (const r of corpus.tick_label) expect(G.tickLabel(r.s, r.scale, r.long)).toBe(r.out);
  });
  it("period helpers", () => {
    for (const r of corpus.period) {
      expect(G.periodFloor(r.s, r.scale)).toBe(r.floor);
      expect(G.periodCeil(r.s, r.scale)).toBe(r.ceil);
      expect(G.upperScale(r.scale)).toBe(r.upper);
      expect(G.upperLabel(r.s, r.upper ?? "years")).toBe(r.label);
    }
  });
  it("choose_step", () => {
    for (const r of corpus.choose_step) expect(G.chooseStep(r.scale, Number(r.pxs), Number(r.min_px))).toEqual(r.out);
  });
});

describe("gantt scheduling", () => {
  const run = (sc: any): any => {
    const tasks = sc.tasks.map(
      (t: any, i: number) =>
        new Task(t.id, t.label, t.duration, t.start === null ? null : (parseWhen(t.start) as PyDate), t.after, t.lag, null, t.milestone, null, null, i),
    );
    const s = G.schedule(tasks, sc.project_start ? (parseWhen(sc.project_start) as PyDate) : null);
    return {
      tasks: [...s.tasks].map(([tid, x]) => [tid, {
        start: iso(x.start), finish: iso(x.finish), latest_start: iso(x.latestStart), latest_finish: iso(x.latestFinish),
        slack: x.slack, critical: x.critical, duration: x.duration,
      }]),
      start: iso(s.start), finish: iso(s.finish), critical_links: s.criticalLinks.map((l) => [...l]), order: [...s.order],
      critical: s.critical, paths: s.paths(), paths1: s.paths(1), paths2: s.paths(2), critical_path: s.criticalPath,
    };
  };
  for (const sc of corpus.schedule) {
    it(sc.name, () => expectOutcome(outcome(() => run(sc)), sc));
  }
});

describe("gantt helpers", () => {
  it("pack_levels", () => {
    for (const r of corpus.pack_levels) expect(G.packLevels(r.items, r.pad, r.gap)).toEqual(r.out);
    for (const r of corpus.pack_levels_default) expect(G.packLevels(r.items)).toEqual(r.out);
  });
  it("boxes_overlap", () => {
    for (const r of corpus.boxes_overlap) expect(G.boxesOverlap(r.a, r.b, r.gap)).toBe(r.out);
    for (const r of corpus.boxes_overlap_default) expect(G.boxesOverlap(r.a, r.b)).toBe(r.out);
  });
  it("palette_for", async () => {
    const { THEMES } = await import("../../src/theme.js");
    for (const r of corpus.palette_for) {
      const th = (THEMES as Map<string, any>).get(r.theme);
      expect(th.background).toBe(r.bg);
      expect(G.paletteFor(th).toRecord()).toEqual(r.out);
    }
  });
  it("luminance and safe_id", () => {
    for (const r of corpus.luminance) expect(R(G.luminance(r.in))).toBe(r.out);
    for (const r of corpus.safe_id) expect(G.safeId(r.in)).toBe(r.out);
  });
});

function applyOps(g: GanttChart, ops: any[]): void {
  for (const op of ops) {
    if (op.op === "phase") g.phase(op.label, () => applyOps(g, op.ops));
    else if (op.op === "task") {
      const kw = camelKeys(op.kw ?? {});
      for (const k of ["start", "end"]) if (k in kw) kw[k] = parseWhen(kw[k]);
      g.task(op.id, op.label ?? null, kw);
    } else if (op.op === "milestone") {
      const kw = camelKeys(op.kw ?? {});
      if ("date" in kw) kw.date = parseWhen(kw.date);
      g.milestone(op.id, op.label ?? null, kw);
    } else if (op.op === "schedule") g.schedule();
    else throw new Error(`unknown op ${op.op}`);
  }
}

function dumpLayout(lay: G.GanttLayout): any {
  return {
    scale: lay.scale, step: lay.step, start: iso(lay.start), end: iso(lay.end),
    ticks: lay.ticks.map(([d, x]) => [iso(d), R(x)]),
    bars: [...lay.bars].map(([k, v]) => [k, box(v)]),
    phases: [...lay.phases].map(([k, v]) => [k, box(v)]),
    labels: lay.labels.map(([k, v]) => [k, box(v)]),
    arrows: lay.arrows.map(([p, s, q]) => [p, s, pts(q)]),
    obstacles: lay.obstacles.map(box),
    today_x: lay.todayX === null ? null : R(lay.todayX),
    warnings: [...lay.warnings],
    schedule_critical: lay.schedule.critical, schedule_finish: iso(lay.schedule.finish), schedule_start: iso(lay.schedule.start),
  };
}

function runChart(sc: any): any {
  const opts = camelKeys(sc.opts ?? {});
  for (const k of ["start", "end", "today"]) if (k in opts) opts[k] = parseWhen(opts[k]);
  const d = new Diagram(sc.title, { theme: sc.theme ?? "pastel_light" });
  const caught: string[] = [];
  const restore = setLayoutWarningHandler((w) => caught.push(w.message));
  let g: GanttChart;
  let lay: G.GanttLayout | null = null;
  try {
    g = new GanttChart(d, opts);
    applyOps(g, sc.ops);
    lay = sc.draw === false ? null : g.draw();
  } finally {
    restore();
  }
  const res: any = { warnings: caught };
  if (lay !== null) {
    res.layout = dumpLayout(lay);
    res.svg = d.renderSvg();
    res.shapes = d.shapes.length;
    res.edges = d.edges.length;
    res.edge_meta = d.edges.slice(0, 3).flatMap((e) =>
      [...e.metadata].map(([k, v]) => [String(k), typeof v === "boolean" ? (v ? "True" : "False") : String(v)]));
    res.ids = d.shapes.map((s) => s.id).filter((i) => i.endsWith("-finish") || i.endsWith("-start") || i.includes("-finish-") || i.includes("-start-")).slice(0, 40);
    if (sc.redraw) {
      const o1 = outcome(() => g.draw());
      if (o1.error) res.redraw = { error: o1.error, message: o1.message };
      const o2 = outcome(() => g.task("late", null, { duration: 1, start: date(2026, 1, 1) }));
      if (o2.error) res.late_task = { error: o2.error, message: o2.message };
    }
  }
  return res;
}

describe("gantt charts: layout and SVG", () => {
  for (const sc of corpus.charts) {
    it(sc.name, () => {
      const got = outcome(() => runChart(sc));
      if ("error" in sc) {
        expect(got).toEqual({ error: sc.error, message: sc.message });
        return;
      }
      expect(got.error).toBeUndefined();
      const out = got.out;
      expect(out.warnings).toEqual(sc.out.warnings);
      expect(out.layout).toEqual(sc.out.layout);
      expect(out.shapes).toBe(sc.out.shapes);
      expect(out.edges).toBe(sc.out.edges);
      expect(out.edge_meta).toEqual(sc.out.edge_meta);
      expect(out.ids).toEqual(sc.out.ids);
      expect(out.redraw).toEqual(sc.out.redraw);
      expect(out.late_task).toEqual(sc.out.late_task);
      expect(out.svg).toBe(sc.out.svg);
    });
  }
});

function runTimeline(sc: any): any {
  const opts = camelKeys(sc.opts ?? {});
  for (const k of ["start", "end"]) if (k in opts) opts[k] = parseWhen(opts[k]);
  const d = new Diagram(sc.title, { theme: sc.theme ?? "pastel_light" });
  const t = new Timeline(d, opts);
  for (const op of sc.ops) {
    const kw = camelKeys(op.kw ?? {});
    if (op.op === "event") t.event(parseWhen(op.when), op.label, kw);
    else t.span(parseWhen(op.start), parseWhen(op.end), op.label, kw);
  }
  const lay = t.draw();
  const res: any = {
    layout: {
      scale: lay.scale, step: lay.step, ticks: lay.ticks.map(([s, x]) => [s, R(x)]),
      events: lay.events.map(([a, b, c, e, f]) => [a, R(b), c, e, box(f)]),
      stems: lay.stems.map(([a, b]) => [a.map(R), b.map(R)]),
      labels: lay.labels.map(([k, v]) => [k, box(v)]),
      spans: lay.spans.map(([k, v]) => [k, box(v)]),
    },
    svg: d.renderSvg(),
  };
  if (sc.redraw) {
    const o1 = outcome(() => t.draw());
    if (o1.error) res.redraw = { error: o1.error, message: o1.message };
    const o2 = outcome(() => t.event(date(2026, 1, 1), "late"));
    if (o2.error) res.late_event = { error: o2.error, message: o2.message };
    const o3 = outcome(() => t.span(date(2026, 1, 1), date(2026, 1, 2), "late"));
    if (o3.error) res.late_span = { error: o3.error, message: o3.message };
  }
  return res;
}

describe("timelines: layout and SVG", () => {
  for (const sc of corpus.timelines) {
    it(sc.name, () => {
      const got = outcome(() => runTimeline(sc));
      if ("error" in sc) {
        expect(got).toEqual({ error: sc.error, message: sc.message });
        return;
      }
      expect(got.error).toBeUndefined();
      expect(got.out.layout).toEqual(sc.out.layout);
      expect(got.out.redraw).toEqual(sc.out.redraw);
      expect(got.out.late_event).toEqual(sc.out.late_event);
      expect(got.out.late_span).toEqual(sc.out.late_span);
      expect(got.out.svg).toBe(sc.out.svg);
    });
  }
});

// ------------------------------------------------------------------ ports of tests/test_gantt.py

const D0 = date(2026, 3, 2); // a Monday
const T = (id: string, dur: number, after: string[] = [], start: PyDate | null = null, lag = 0): Task =>
  new Task(id, id, dur, start, after, lag);

describe("gantt (port of test_gantt.py)", () => {
  it("chain dates are finish-to-start with an exclusive finish", () => {
    const s = G.schedule([T("a", 3, [], D0), T("b", 2, ["a"]), T("c", 1, ["b"])]);
    const a = s.tasks.get("a")!;
    expect(iso(a.start)).toBe("2026-03-02");
    expect(iso(a.finish)).toBe("2026-03-05");
    expect(iso(s.tasks.get("b")!.start)).toBe(iso(a.finish));
    expect(iso(s.tasks.get("c")!.finish)).toBe("2026-03-08");
    expect(s.tasks.get("b")!.duration).toBe(2);
  });

  it("lag and lead shift the successor", () => {
    const s = G.schedule([T("a", 3, [], D0), T("b", 2, ["a"], null, 2), T("c", 2, ["a"], null, -1)]);
    expect(iso(s.tasks.get("b")!.start)).toBe("2026-03-07");
    expect(iso(s.tasks.get("c")!.start)).toBe("2026-03-04");
  });

  it("tied longest paths are all critical, in declaration order", () => {
    const s = G.schedule([T("s", 2, [], D0), T("x", 5, ["s"]), T("y", 5, ["s"]), T("e", 0, ["x", "y"])]);
    expect(s.paths()).toEqual([["s", "x", "e"], ["s", "y", "e"]]);
    expect(s.criticalPath).toEqual(["s", "x", "e"]);
  });

  it("schedule errors", () => {
    expect(() => G.schedule([])).toThrow(/nothing to schedule/);
    expect(() => G.schedule([T("a", 1, ["b"]), T("b", 1, ["a"])])).toThrow(/dependency cycle: a -> b -> a|dependency cycle: b -> a -> b/);
    expect(() => G.schedule([T("a", 1)])).toThrow(/no start date and no dependencies/);
    expect(() => G.schedule([T("a", 1, ["zz"], D0)])).toThrow(/unknown task 'zz'/);
    expect(() => G.schedule([T("a", 1, [], D0), T("a", 1, [], D0)])).toThrow(/duplicate task id 'a'/);
  });

  it("task and chart argument errors", () => {
    const g = new GanttChart(new Diagram("E"));
    expect(() => g.task("a", null, {})).toThrow(/needs a duration/);
    expect(() => g.task("a", null, { duration: 0 })).toThrow(/whole number of days >= 1/);
    expect(() => g.task("a", null, { duration: 1, progress: 1.5 })).toThrow(/between 0 and 1/);
    expect(() => g.task("a", null, { start: D0, end: date(2026, 3, 1) })).toThrow(/is before start/);
    expect(() => g.task("a", null, { start: datetime(2026, 3, 2, 10), duration: 1 })).toThrow(/must be a datetime.date/);
    expect(() => new GanttChart(new Diagram("E"), { scale: "hours" })).toThrow(/scale must be 'auto'/);
    expect(() => new GanttChart(new Diagram("E"), { rowHeight: 10 })).toThrow(/row_height must be at least 20.0/);
  });

  it("week ticks are Mondays and month ticks the 1st", () => {
    const weeks = G.dateTicks(date(2026, 3, 1), date(2026, 3, 31), "weeks").map(iso);
    expect(weeks).toEqual(["2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23", "2026-03-30"]);
    const months = G.dateTicks(date(2026, 1, 15), date(2026, 8, 1), "months", 3).map(iso);
    expect(months).toEqual(["2026-04-01", "2026-07-01"]);
    const hours = G.dateTicks(datetime(2026, 3, 11, 0, 30), datetime(2026, 3, 11, 3, 0), "hours");
    expect(hours.every((h) => h instanceof PyDateTime)).toBe(true);
    expect(hours.map(iso)).toEqual(["2026-03-11T01:00:00", "2026-03-11T02:00:00", "2026-03-11T03:00:00"]);
  });

  it("context-style run draws once at the end", () => {
    const d = new Diagram("C");
    const g = new GanttChart(d).run((c) => c.task("a", "A", { start: D0, duration: 2 }));
    expect(g.draw).toBeDefined();
    expect(() => g.task("b", null, { duration: 1, start: D0 })).toThrow(/already been drawn/);
  });

  it("pack_levels keeps equal stems higher for the earlier item", () => {
    expect(G.packLevels([[10, 50], [10, 50]])).toEqual([1, 0]);
    expect(G.packLevels([])).toEqual([]);
  });

  it("dates round-trip through ordinals", () => {
    for (const s of ["0001-01-01", "1900-02-28", "2000-02-29", "2026-03-11", "9999-12-31"]) {
      const d = PyDate.fromisoformat(s);
      expect(iso(PyDate.fromordinal(d.toordinal()))).toBe(s);
    }
    expect(PyDate.fromisoformat("2026-03-02").toordinal() % 7).toBe(1); // Monday
    expect(() => new PyDate(2026, 2, 30)).toThrow(/day is out of range/);
  });
});
