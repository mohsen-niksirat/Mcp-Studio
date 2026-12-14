import assert from 'node:assert/strict';
import { measure, distribution } from '../src/mcp/benchmark.js';

async function run() {
  const stats = distribution([1, 2, 3, 4, 999].map(latencyMs =>
    ({ latencyMs, timestamp: 0, success: latencyMs !== 999 })));
  assert.equal(stats.p50, 2);
  assert.equal(stats.p95, 4);
  assert.equal(stats.p99, 4);
  assert.equal(stats.avgLatencyMs, 2.5);
  assert.equal(stats.failures, 1);
  let calls = 0, active = 0, peak = 0;
  const result = await measure(async () => {
    calls++;
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
  }, () => true, 12, 2, 3);
  assert.equal(calls, 14);
  assert.equal(peak, 3);
  assert.equal(result.results.length, 12);
  const failed = await measure(async () => { throw Error(); }, () => true, 10, 1, 100);
  assert.equal(failed.p99, null);
  assert.equal(failed.warmupFailures, 1);
  assert.equal(failed.concurrency, 8);
  let current = true;
  await assert.rejects(measure(async () => { current = false; }, () => current, 5, 0, 1), /changed/);
  console.log('Benchmark distribution and worker checks passed');
}
run().catch(err => { console.error(err); process.exitCode = 1; });
