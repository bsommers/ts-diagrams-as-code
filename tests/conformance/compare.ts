/**
 * Compare produced output with a corpus record.
 *
 * "exact": byte-identical. "near": identical once every number differing by at
 * most `tol` is treated as equal (a 1-ulp libm flip that crossed a rounding
 * boundary). "fail": anything else, with the first differing context.
 */
export type Verdict = { status: "exact" | "near" | "fail"; detail?: string };

const NUM = /-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g;

export function compareText(actual: string, expected: string, tol = 0.0011): Verdict {
  if (actual === expected) return { status: "exact" };
  const skelA = actual.replace(NUM, "#");
  const skelE = expected.replace(NUM, "#");
  if (skelA !== skelE) return { status: "fail", detail: firstDiff(actual, expected) };
  const na = actual.match(NUM) ?? [];
  const ne = expected.match(NUM) ?? [];
  for (let i = 0; i < na.length; i++) {
    if (na[i] === ne[i]) continue;
    if (Math.abs(Number(na[i]) - Number(ne[i])) > tol) {
      return { status: "fail", detail: `number ${i}: ${na[i]} vs ${ne[i]}; ${firstDiff(actual, expected)}` };
    }
  }
  return { status: "near", detail: firstDiff(actual, expected) };
}

export function firstDiff(a: string, b: string, ctx = 60): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return `at ${i}: got ${JSON.stringify(a.slice(Math.max(0, i - ctx), i + ctx))} want ${JSON.stringify(b.slice(Math.max(0, i - ctx), i + ctx))}`;
}
