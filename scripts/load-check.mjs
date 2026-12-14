/**
 * Lightweight load check with no dependencies. Runs a fixed number of
 * concurrent workers against public pages and prints latency percentiles.
 * Usage: node scripts/load-check.mjs [baseUrl] [seconds] [concurrency]
 * Non-loopback base URLs are refused unless --allow-remote is passed.
 * Exits non-zero when the error ratio exceeds 1% or p95 exceeds 2000ms.
 */
const allowRemote = process.argv.includes("--allow-remote");
const positional = process.argv.slice(2).filter((arg) => arg !== "--allow-remote");

const baseUrl = (positional[0] ?? "http://127.0.0.1:3001").replace(/\/$/, "");
const seconds = Number(positional[1] ?? 10);
const concurrency = Number(positional[2] ?? 50);
const paths = ["/", "/services", "/help", "/api/health"];

if (!Number.isInteger(seconds) || seconds < 1 || seconds > 300) {
  console.error(`duration must be an integer between 1 and 300 seconds (got ${positional[1] ?? seconds})`);
  process.exit(2);
}
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 50) {
  console.error(`concurrency must be an integer between 1 and 50 (got ${positional[2] ?? concurrency})`);
  process.exit(2);
}

let parsedBase;
try {
  parsedBase = new URL(baseUrl);
} catch {
  console.error(`invalid baseUrl: ${baseUrl}`);
  process.exit(2);
}
const loopback = ["127.0.0.1", "localhost", "::1", "[::1]"].includes(parsedBase.hostname);
if (!loopback && !allowRemote) {
  console.error(`refusing non-loopback baseUrl ${baseUrl}; pass --allow-remote to override`);
  process.exit(2);
}

const durations = [];
const statuses = new Map();
const endAt = Date.now() + seconds * 1000;

async function worker() {
  while (Date.now() < endAt) {
    const path = paths[Math.floor(Math.random() * paths.length)];
    const started = performance.now();
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      await response.arrayBuffer();
      statuses.set(response.status, (statuses.get(response.status) ?? 0) + 1);
    } catch {
      statuses.set("error", (statuses.get("error") ?? 0) + 1);
    }
    durations.push(performance.now() - started);
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));

const sorted = durations.toSorted((a, b) => a - b);
const percentile = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
const total = sorted.length;
const errors =
  (statuses.get("error") ?? 0) +
  [...statuses.entries()]
    .filter(([status]) => typeof status === "number" && status >= 500)
    .reduce((sum, [, count]) => sum + count, 0);
const errorRatio = total > 0 ? errors / total : 1;
const p95Ms = Math.round(percentile(0.95));

console.log(
  JSON.stringify(
    {
      baseUrl,
      seconds,
      concurrency,
      requests: total,
      rps: Math.round((total / seconds) * 10) / 10,
      p50Ms: Math.round(percentile(0.5)),
      p95Ms,
      maxMs: Math.round(sorted.at(-1) ?? 0),
      errors,
      errorRatio: Math.round(errorRatio * 10_000) / 10_000,
      statuses: Object.fromEntries(statuses),
    },
    null,
    2,
  ),
);

if (errorRatio > 0.01 || p95Ms > 2000) {
  console.error(`load check failed: errorRatio=${errorRatio} p95Ms=${p95Ms}`);
  process.exit(1);
}
