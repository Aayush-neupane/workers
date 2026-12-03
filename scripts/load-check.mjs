/**
 * Lightweight load check with no dependencies. Runs a fixed number of
 * concurrent workers against public pages and prints latency percentiles.
 * Usage: node scripts/load-check.mjs [baseUrl] [seconds] [concurrency]
 */
const baseUrl = process.argv[2] ?? "http://127.0.0.1:3001";
const seconds = Number(process.argv[3] ?? 10);
const concurrency = Number(process.argv[4] ?? 50);
const paths = ["/", "/services", "/help", "/api/v1/health"];

const durations = [];
const statuses = new Map();
const endAt = Date.now() + seconds * 1000;

async function worker() {
  while (Date.now() < endAt) {
    const path = paths[Math.floor(Math.random() * paths.length)];
    const started = performance.now();
    try {
      const response = await fetch(`${baseUrl}${path}`, { redirect: "manual" });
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

console.log(
  JSON.stringify(
    {
      baseUrl,
      seconds,
      concurrency,
      requests: sorted.length,
      rps: Math.round((sorted.length / seconds) * 10) / 10,
      p50Ms: Math.round(percentile(0.5)),
      p95Ms: Math.round(percentile(0.95)),
      maxMs: Math.round(sorted.at(-1) ?? 0),
      statuses: Object.fromEntries(statuses),
    },
    null,
    2,
  ),
);
