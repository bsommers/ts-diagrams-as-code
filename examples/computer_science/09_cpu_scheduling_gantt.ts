/**
 * Three CPU schedulers on the same four processes, as Gantt charts.
 *
 * Every chart is produced by simulating the scheduler in the script: first come
 * first served, shortest remaining time first (preemptive SJF) and round robin
 * with a quantum of 2. Arrivals are marked above the time axis. The table on the
 * right gives the average waiting and turnaround time of each policy, so the
 * trade-off is visible: SRTF minimises average waiting time, round robin bounds
 * the response time, FCFS is simplest and suffers the convoy effect.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type Sched = [string, number, number][];

const PROCESSES: Record<string, [number, number]> = { P1: [0, 5], P2: [1, 3], P3: [2, 1], P4: [3, 2] }; // name: (arrival, burst)
const COLOURS: Record<string, string> = { P1: "#AFCBEF", P2: "#F6C6A8", P3: "#BFE3C0", P4: "#E3C6EE" };
const QUANTUM = 2;
const [X0, UNIT, ROW_Y, ROW_H, ROW_GAP] = [250.0, 46.0, 120.0, 40.0, 92.0];
const CELL = new Style({ fill: "#FFFFFF", fontSize: 12, radius: 0, shadow: false });
const HEAD = new Style({ fill: "#ECE7F4", fontSize: 12, radius: 0, shadow: false });

function fcfs(): Sched {
  let t = 0;
  const out: Sched = [];
  const items = Object.entries(PROCESSES).sort((a, b) => a[1][0] - b[1][0]);
  for (const [name, [arrival, burst]] of items) {
    t = Math.max(t, arrival);
    out.push([name, t, t + burst]);
    t += burst;
  }
  return out;
}

function srtf(): Sched {
  const left: Record<string, number> = {};
  for (const [n, [, b]] of Object.entries(PROCESSES)) left[n] = b;
  let t = 0;
  const out: Sched = [];
  while (Object.values(left).some((v) => v)) {
    const ready = Object.keys(left).filter((n) => left[n] && PROCESSES[n]![0] <= t);
    if (ready.length === 0) {
      t += 1;
      continue;
    }
    let run = ready[0]!;
    for (const n of ready.slice(1)) {
      if (left[n]! < left[run]! || (left[n] === left[run] && PROCESSES[n]![0] < PROCESSES[run]![0])) run = n;
    }
    left[run]! -= 1;
    const lastSeg = out[out.length - 1];
    if (lastSeg && lastSeg[0] === run && lastSeg[2] === t) out[out.length - 1] = [run, lastSeg[1], t + 1];
    else out.push([run, t, t + 1]);
    t += 1;
  }
  return out;
}

function roundRobin(q: number): Sched {
  const order = Object.keys(PROCESSES).sort((a, b) => PROCESSES[a]![0] - PROCESSES[b]![0]);
  const left: Record<string, number> = {};
  for (const n of order) left[n] = PROCESSES[n]![1];
  const queue: string[] = [];
  let t = 0;
  const out: Sched = [];
  let arrived = 0;
  while (arrived < order.length || queue.length) {
    while (arrived < order.length && PROCESSES[order[arrived]!]![0] <= t) {
      queue.push(order[arrived]!);
      arrived += 1;
    }
    if (queue.length === 0) {
      t = PROCESSES[order[arrived]!]![0];
      continue;
    }
    const run = queue.shift()!;
    const span = Math.min(q, left[run]!);
    out.push([run, t, t + span]);
    t += span;
    left[run]! -= span;
    // Processes that arrived during the slice queue ahead of the preempted one.
    while (arrived < order.length && PROCESSES[order[arrived]!]![0] <= t) {
      queue.push(order[arrived]!);
      arrived += 1;
    }
    if (left[run]) queue.push(run);
  }
  return out;
}

function metrics(schedule: Sched): [number, number] {
  const finish: Record<string, number> = {};
  for (const [name, , end] of schedule) finish[name] = end;
  const turnaround: Record<string, number> = {};
  const waiting: Record<string, number> = {};
  for (const n of Object.keys(PROCESSES)) turnaround[n] = finish[n]! - PROCESSES[n]![0];
  for (const n of Object.keys(PROCESSES)) waiting[n] = turnaround[n]! - PROCESSES[n]![1];
  const k = Object.keys(PROCESSES).length;
  const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
  return [sum(waiting) / k, sum(turnaround) / k];
}

export function diagram(): Diagram {
  const policies: [string, Sched][] = [["FCFS", fcfs()], ["SRTF", srtf()], [`Round robin, $q = ${QUANTUM}$`, roundRobin(QUANTUM)]];
  const horizon = Math.max(...policies.flatMap(([, sched]) => sched.map(([, , end]) => end)));
  return Diagram.run("CPU scheduling Gantt charts", { theme: "pastel_light" }, (diag) => {
    // Arrivals, once, above the first chart.
    diag.text("arrivals", { size: 11, italic: true }).at(X0 - 14, ROW_Y - 34, "right_center");
    for (const [name, [arrival]] of Object.entries(PROCESSES)) {
      const x = X0 + arrival * UNIT;
      diag.connect([x, ROW_Y - 46], [x, ROW_Y - 4], { routing: "direct", width: 1.0, arrowSize: 0.6 });
      diag.text(name, { size: 11 }).at(x + 4, ROW_Y - 40, "left_center");
    }

    policies.forEach(([title, schedule], row) => {
      const y = ROW_Y + row * ROW_GAP;
      diag.text(`**${title}**`, { size: 13 }).at(X0 - 14, y + ROW_H / 2, "right_center");
      for (const [name, start, end] of schedule) {
        diag
          .shape(name, {
            width: (end - start) * UNIT, height: ROW_H,
            style: new Style({ fill: COLOURS[name]!, radius: 0, shadow: false, fontSize: 12 }), fitLabel: false,
          })
          .at(X0 + start * UNIT, y);
      }
      for (let t = 0; t <= horizon; t++) {
        diag.text(String(t), { size: 10 }).at(X0 + t * UNIT, y + ROW_H + 4, "top_center");
      }
    });

    // The process table and the averages.
    const tx = X0 + horizon * UNIT + 70;
    const cols = [64.0, 64.0, 64.0];
    const csum = (a: number[], n: number): number => a.slice(0, n).reduce((x, y) => x + y, 0);
    diag.text("**Workload**", { size: 13 }).at(tx, ROW_Y - 40, "bottom_left");
    ["process", "arrival", "burst"].forEach((text, c) => {
      diag.shape(text, { width: cols[c]!, height: 26, style: HEAD, fitLabel: false }).at(tx + csum(cols, c), ROW_Y - 34);
    });
    Object.entries(PROCESSES).forEach(([name, [arrival, burst]], i) => {
      const r = i + 1;
      [name, String(arrival), String(burst)].forEach((text, c) => {
        const style = c === 0 ? new Style({ fill: COLOURS[name]!, radius: 0, shadow: false, fontSize: 12 }) : CELL;
        diag.shape(text, { width: cols[c]!, height: 26, style, fitLabel: false }).at(tx + csum(cols, c), ROW_Y - 34 + r * 26);
      });
    });

    const my = ROW_Y + 2 * ROW_GAP - 30;
    const mcols = [110.0, 70.0, 70.0];
    diag.text("**Averages**", { size: 13 }).at(tx, my - 6, "bottom_left");
    ["policy", "$W_{\\mathrm{avg}}$", "$T_{\\mathrm{avg}}$"].forEach((text, c) => {
      diag.shape(text, { width: mcols[c]!, height: 26, style: HEAD, fitLabel: false }).at(tx + csum(mcols, c), my);
    });
    const best = Math.min(...policies.map(([, schedule]) => metrics(schedule)[0]));
    policies.forEach(([title, schedule], i) => {
      const r = i + 1;
      const [wait, turn] = metrics(schedule);
      const short = title.split(",")[0]!;
      const mark = wait === best ? "**" : "";
      [short, `${mark}${pyFormatFixed(wait, 2)}${mark}`, `${mark}${pyFormatFixed(turn, 2)}${mark}`].forEach((text, c) => {
        diag.shape(text, { width: mcols[c]!, height: 26, style: CELL, fitLabel: false }).at(tx + csum(mcols, c), my + r * 26);
      });
    });

    diag
      .text(
        "Waiting time $W_i = T_i - b_i$, turnaround $T_i = c_i - a_i$\n" +
          "($a$ arrival, $b$ burst, $c$ completion). Context switches are taken as free.",
        { size: 12, font: "serif", italic: true },
      )
      .at(X0, ROW_Y + 3 * ROW_GAP - 10);
    diag.caption("**Figure 9:** One workload under FCFS, SRTF and round robin; time in scheduler ticks", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
