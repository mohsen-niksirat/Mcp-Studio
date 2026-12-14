import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runCollection, studioClient } from '../src/sdk.js';
import { MockMCPServer } from '../src/mcp/mock-server.js';

async function test() {
  const fixture = JSON.parse(readFileSync('../examples/calculator.json', 'utf8'));
  const demo = new MockMCPServer();
  const invoke = (name: string, args: Record<string, unknown>) => demo.callTool(name, args);
  const report = await runCollection(fixture, invoke);
  assert.equal(report.passed, true);
  assert.equal(report.results[0].stepId, 'product');
  fixture.suites[0].steps[0].check.expected = 'image';
  const failed = await runCollection(fixture, invoke);
  assert.equal(failed.passed, false);
  assert.match(failed.results[0].error!, /content\/0\/type/);
  fixture.suites[0].steps.push({});
  let invoked = false;
  await assert.rejects(runCollection(fixture, async () => { invoked = true; }), /Invalid/);
  assert(!invoked);
  assert.throws(() => studioClient('http://example.org', 'a'), /loopback/);
  console.log('SDK checks passed');
}
test().catch(error => { console.error(error); process.exitCode = 1; });
