import assert from 'node:assert/strict';
import { MCPClientManager } from '../src/mcp/client-manager.js';
import { collectPages } from '../src/mcp/pagination.js';

import { createServer } from 'node:http';
import { once } from 'node:events';

async function checkHttp(modern: boolean) {
  const revision = modern ? '2026-07-28' : '2025-06-18';
  const methods: string[] = [];
  const calls: unknown[] = [];
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST') return res.writeHead(405).end();
    let body = '';
    for await (const chunk of req) body += chunk;
    const { method, params, id } = JSON.parse(body);
    if (id === undefined) return res.writeHead(202).end();
    const reply = (result: unknown) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id, result }));
    };
    methods.push(method);
    if (method === 'server/discover') {
      if (modern) return reply({ supportedVersions: [revision], capabilities: { tools: {} },
        serverInfo: { name: 'http-pages', version: '1' } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Unknown method' } }));
    }
    if (method === 'initialize') return reply({
      protocolVersion: '2025-06-18', capabilities: { tools: {} },
      serverInfo: { name: 'http-pages', version: '1' }
    });
    if (method === 'tools/call') return server.emit('pendingCall'); // Keep the call pending until disconnect.
    if (method !== 'tools/list') return res.writeHead(400).end();
    calls.push([req.headers['mcp-protocol-version'], params?.cursor]);
    const name = params?.cursor === undefined ? 'first' : 'second';
    reply({ ...(modern ? { resultType: 'complete', ttlMs: 0, cacheScope: 'private' } : {}), tools: [{ name, inputSchema: { type: 'object' } }],
      nextCursor: name === 'first' ? '' : undefined });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const manager = new MCPClientManager({ store: null });
  try {
    const address = server.address();
    assert(address && typeof address === 'object');
    const config = manager.addServer({ name: 'local', transport: 'streamable-http',
      url: 'http://127.0.0.1:' + address.port + '/mcp', source: 'manual' });
    const state = await manager.connect(config.id);
    assert.equal(state.serverInfo?.protocolVersion, revision);
    assert.deepEqual((await manager.listTools()).map(t => t.name), ['first', 'second']);
    assert.deepEqual(calls, [[revision, undefined], [revision, '']]);
    assert.equal(methods[0], 'server/discover');
    assert.equal(methods.includes('initialize'), !modern);

    const received = once(server, 'pendingCall', { signal: AbortSignal.timeout(8000) });
    const rejected = assert.rejects(manager.callTool('second', {}), /closed|abort|cancel/i);
    await received;
    await manager.disconnect();
    await rejected;
    assert.equal(methods.filter(m => m === 'tools/call').length, 1);
  } finally {
    await manager.disconnect();
    server.close();
    server.closeAllConnections();
  }
}

async function run() {
  await checkHttp(false);
  await checkHttp(true);
  const current = () => true;
  const tools = (fetch: () => Promise<unknown>) => collectPages('tools/list', fetch, current);
  await assert.rejects(tools(async () => ({ tools: [], nextCursor: 'x' })), /Repeated cursor/);
  await assert.rejects(tools(async () => ({ tools: [], nextCursor: 1 })), /Invalid cursor/);
  await assert.rejects(tools(async () => ({})), /Invalid page/);
  await assert.rejects(tools(async () => ({ tools: Array(10001) })), /10000 items/);
  let calls = 0;
  await assert.rejects(tools(async () => ({ tools: [], nextCursor: String(++calls) })), /100 pages/);
  assert.equal(calls, 100);
  let active = true;
  await assert.rejects(collectPages('tools/list', async () => {
    active = false;
    return { tools: [1] };
  }, () => active), /Connection changed/);
  const missing = Object.assign(new Error('missing'), { code: -32601 });
  assert.deepEqual(await collectPages('resources/list', async () => { throw missing; }, current), []);
  await assert.rejects(collectPages('resources/list', async params => {
    if (params.cursor !== undefined) throw missing;
    return { resources: [1], nextCursor: '' };
  }, current), /missing/);
  await assert.rejects(collectPages('resources/list', async () => { throw Error('offline'); }, current), /offline/);

  const manager = new MCPClientManager({ store: null });
  const target = manager.addServer({ name: 'paged', transport: 'stdio',
    command: 'node', args: ['test/paged-server.cjs'], source: 'manual' });
  try {
    await manager.connect(target.id);
    const { resources, templates } = await manager.listResources();
    for (const [field, items] of Object.entries({
      resources, resourceTemplates: templates, prompts: await manager.listPrompts(), tools: await manager.listTools()
    })) {
      assert.deepEqual(items.map(item => item.name), [field + '1', field + '2']);
    }
  } finally {
    await manager.disconnect();
  }
  console.log('Pagination unit, HTTP and stdio integration checks passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
