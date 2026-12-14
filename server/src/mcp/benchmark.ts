import type { BenchmarkResult } from '../types.js';

function clamp(n: number, low: number, high: number) {
  return Math.min(high, Math.max(low, Math.floor(Number(n) || 0)));
}

export function distribution(results: BenchmarkResult[]) {
  const times = results.filter(r => r.success).map(r => r.latencyMs).sort((a, b) => a - b);
  const rank = (fraction: number) => times[Math.ceil(times.length * fraction) - 1] ?? null;
  return {
    failures: results.length - times.length,
    p50: rank(.5), p95: rank(.95), p99: rank(.99),
    avgLatencyMs: times.length ? +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(3) : null,
    minLatencyMs: times[0] ?? null,
    maxLatencyMs: times[times.length - 1] ?? null,
    successRate: Math.round(100 * times.length / results.length)
  };
}

export async function measure(probe: () => Promise<unknown>, current: () => boolean,
  rounds: number, warmups: number, workers: number) {
  const iterations = clamp(rounds, 1, 100);
  const warmup = clamp(warmups, 0, 10);
  const concurrency = clamp(workers, 1, Math.min(iterations, 8));
  const results: BenchmarkResult[] = [];
  async function sample(): Promise<BenchmarkResult> {
    const start = performance.now();
    let success = true;
    try { await probe(); } catch { success = false; }
    return { toolName: 'tools/list', timestamp: Date.now(), success,
      latencyMs: +(performance.now() - start).toFixed(3),
      error: success ? undefined : 'Discovery failed. See Protocol Inspector.' };
  }
  let warmupFailures = 0;
  for (let i = 0; i < warmup && current(); i++) {
    if (!(await sample()).success) warmupFailures++;
  }
  let next = 0;
  const started = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < iterations && current()) {
      const index = next++;
      results[index] = await sample();
    }
  }));
  if (!current()) throw new Error('Benchmark stopped because the connection changed');
  return { iterations, warmup, warmupFailures, concurrency,
    elapsedMs: +(performance.now() - started).toFixed(3), ...distribution(results), results };
}
