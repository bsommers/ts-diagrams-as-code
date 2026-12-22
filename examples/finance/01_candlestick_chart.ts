/** Candlestick chart with a 10-day moving average and volume bars (synthetic data). */
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { pyInt, pyMax, pyMin, pySum } from "../../src/py/format.js";
import { pyCos, pyLog, pySin } from "../../src/py/math.js";
import { runIfMain } from "../_run.js";

const [SEED, DAYS, WINDOW] = [42, 48, 10];

/** Python's `random.Random(seed)` (Mersenne Twister) with `gauss` and `uniform`. */
class PyRandom {
  private mt = new Uint32Array(624);
  private idx = 624;
  private gaussNext: number | null = null;

  constructor(seed: number) {
    const mt = this.mt;
    mt[0] = 19650218;
    for (let i = 1; i < 624; i++) mt[i] = (Math.imul(1812433253, mt[i - 1]! ^ (mt[i - 1]! >>> 30)) + i) >>> 0;
    const key = [seed];
    let i = 1;
    let j = 0;
    for (let k = Math.max(624, key.length); k > 0; k--) {
      mt[i] = ((mt[i]! ^ Math.imul(mt[i - 1]! ^ (mt[i - 1]! >>> 30), 1664525)) + key[j]! + j) >>> 0;
      i++;
      j++;
      if (i >= 624) {
        mt[0] = mt[623]!;
        i = 1;
      }
      if (j >= key.length) j = 0;
    }
    for (let k = 623; k > 0; k--) {
      mt[i] = ((mt[i]! ^ Math.imul(mt[i - 1]! ^ (mt[i - 1]! >>> 30), 1566083941)) - i) >>> 0;
      i++;
      if (i >= 624) {
        mt[0] = mt[623]!;
        i = 1;
      }
    }
    mt[0] = 0x80000000;
  }

  private next32(): number {
    const mt = this.mt;
    if (this.idx >= 624) {
      for (let k = 0; k < 624; k++) {
        const y = (mt[k]! & 0x80000000) | (mt[(k + 1) % 624]! & 0x7fffffff);
        mt[k] = (mt[(k + 397) % 624]! ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0)) >>> 0;
      }
      this.idx = 0;
    }
    let y = mt[this.idx++]!;
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  random(): number {
    const a = this.next32() >>> 5;
    const b = this.next32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  uniform(a: number, b: number): number {
    return a + (b - a) * this.random();
  }

  gauss(mu: number, sigma: number): number {
    let z = this.gaussNext;
    this.gaussNext = null;
    if (z === null) {
      const x2pi = this.random() * (2 * Math.PI);
      const g2rad = Math.sqrt(-2.0 * pyLog(1.0 - this.random()));
      z = pyCos(x2pi) * g2rad;
      this.gaussNext = pySin(x2pi) * g2rad;
    }
    return mu + z * sigma;
  }
}

type Row = [number, number, number, number, number, number];

/** (day, open, high, low, close, volume) from a seeded random walk. */
function series(): Row[] {
  const rng = new PyRandom(SEED);
  let price = 100.0;
  const rows: Row[] = [];
  for (let day = 1; day <= DAYS; day++) {
    const o = price;
    const c = o * (1 + rng.gauss(0.002, 0.014));
    const h = pyMax(o, c) * (1 + Math.abs(rng.gauss(0, 0.006)));
    const lo = pyMin(o, c) * (1 - Math.abs(rng.gauss(0, 0.006)));
    const vol = 2.0 + 6.0 * Math.abs(c - o) / o * 25 + rng.uniform(0, 2.5);
    rows.push([day, o, h, lo, c, vol]);
    price = c;
  }
  return rows;
}

export function diagram(): Diagram {
  const rows = series();
  const closes = rows.map((r) => r[4]);
  const ma: Array<[number, number]> = [];
  for (let i = WINDOW - 1; i < DAYS; i++) ma.push([rows[i]![0], pySum(closes.slice(i - WINDOW + 1, i + 1)) / WINDOW]);
  const loP = pyInt(pyMin(...rows.map((r) => r[3]))) - 1;
  const hiP = pyInt(pyMax(...rows.map((r) => r[2]))) + 2;
  return Diagram.run("Candlestick chart", { theme: "paper" }, (diag) => {
    const top = new Plot(diag, { x: [0, DAYS + 1], y: [loP, hiP], origin: [90, 330], size: [640, 250] });
    top.grid({ xstep: 6 });
    top.axes({ ylabel: "Price", xstep: 6, labels: true, arrows: false, throughZero: false });
    top.candles(rows.map((r) => [r[0], r[1], r[2], r[3], r[4]] as [number, number, number, number, number]), { width: 0.6 });
    top.polyline(ma, { stroke: "#1F2F57", width: 2.0 });
    top.line([1, hiP - 1.2], [3.5, hiP - 1.2], { stroke: "#1F2F57", width: 2.0 });
    top.label(4, hiP - 1.2, `${WINDOW}-day moving average`, { size: 12 });
    const vmax = 12;
    const vol = new Plot(diag, { x: [0, DAYS + 1], y: [0, vmax], origin: [90, 460], size: [640, 70] });
    vol.axes({ xlabel: "", ystep: 6, xstep: 6, labels: true, arrows: false, throughZero: false });
    vol.barChart(rows.map((r) => [r[0], r[5]] as [number, number]), { width: 0.6, fill: "#B9C6DC" });
    vol.label(0, vmax, "Volume", { anchor: "bottom_left", dx: -60, dy: -6 });
    diag.text("Trading day", { size: 13 }).at(410, 500, "top_center");
    diag.caption(
      "**Figure 1:** Candlestick chart with a 10-day moving average and volume bars. " +
        "Green candles close above their open, red below.\n" +
        `The data are synthetic: a seeded random walk (seed ${SEED}), not market prices.`,
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
