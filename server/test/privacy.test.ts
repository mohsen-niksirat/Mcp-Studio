import assert from 'node:assert/strict';
import { ImportPreviews, publicConfig, publicTrace } from '../src/mcp/privacy.js';
import { MCPClientManager } from '../src/mcp/client-manager.js';

async function run() {
  const marker = 'synthetic-private-value';
  const manager = new MCPClientManager({ store: null });
  const config = manager.addServer({
    name: 'Example', transport: 'streamable-http', url: 'https://example.org/mcp?key=' + marker,
    headers: { Authorization: 'Bearer ' + marker }, env: { KEY: marker }, args: [marker]
  });
  const safe = (obj: unknown) => assert(!JSON.stringify(obj).includes(marker));
  safe(manager.getServersForClient());
  safe(publicConfig(config));
  const previews = new ImportPreviews();
  const group = { source: 'cursor' as const, filePath: 'example.json', servers: [config] };
  const preview = previews.preview([group], 0)[0].servers[0];
  safe(preview);
  assert.equal(previews.resolve({ ...preview, url: 'https://example.invalid/' }, 10), config);
  assert.throws(() => previews.resolve(preview, 300000), /expired/);
  const next = previews.preview([group])[0].servers[0];
  previews.consume(next.id);
  assert.throws(() => previews.resolve(next), /expired/);
  assert.equal(config.headers?.Authorization, 'Bearer ' + marker);
  const payload = { nested: [{ api_key: marker, refreshToken: marker, value: 'Bearer ' + marker }],
    url: config.url, count: 3 };
  safe(publicTrace(payload));
  assert.equal(payload.nested[0].api_key, marker);
  assert.equal((publicTrace(payload) as typeof payload).count, 3);
  await manager.connect('demo-mock-server');
  manager.on('log', safe);
  await manager.callTool('math_calculator', { operation: 'multiply', a: 2, b: 3, password: marker });
  safe(manager.getLogs());
  await manager.disconnect();
  console.log('Privacy and import preview checks passed');
}
run().catch(err => { console.error(err); process.exitCode = 1; });
