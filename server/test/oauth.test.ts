import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { MCPClientManager } from '../src/mcp/client-manager.js';
import { BrowserGrant, secureEndpoint } from '../src/mcp/oauth.js';

async function run() {
  assert(!secureEndpoint(new URL('http://example.com/mcp')));
  assert(secureEndpoint(new URL('https://example.com/mcp')));
  let now = 0;
  const grant = new BrowserGrant('http://127.0.0.1:4999/api/oauth/callback', () => now);
  const state = grant.state();
  const target = new URL('https://example.org/authorize');
  target.search = new URLSearchParams({ state, code_challenge: 'test',
    redirect_uri: grant.redirectUrl, code_challenge_method: 'S256' }).toString();
  grant.redirectToAuthorization(target);
  await assert.rejects(grant.finish(new URLSearchParams({ state: 'other' })), /unknown/);
  await assert.rejects(grant.finish(new URLSearchParams({ state, error: 'access_denied' })), /declined/);
  assert(!grant.accepts(state));
  const fresh = grant.state();
  target.searchParams.set('state', fresh);
  grant.redirectToAuthorization(target);
  now = 300001;
  assert(!grant.accepts(fresh));
  grant.cancel();

  let origin = '';
  let challenge = '';
  let exchanges = 0;
  let authorized = 0;
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, origin).pathname;
    const json = (data: unknown, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    let body = '';
    for await (const chunk of req) body += chunk;
    if (path.startsWith('/.well-known/oauth-protected-resource')) {
      return json({ resource: origin + '/mcp', authorization_servers: [origin] });
    }
    if (path === '/.well-known/oauth-authorization-server') {
      return json({ issuer: origin, authorization_endpoint: origin + '/authorize',
        registration_endpoint: origin + '/register', token_endpoint: origin + '/token',
        response_types_supported: ['code'], code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'], grant_types_supported: ['authorization_code'] });
    }
    if (path === '/register') return json({ ...JSON.parse(body), client_id: 'test-app' }, 201);
    if (path === '/token') {
      const params = new URLSearchParams(body);
      const digest = createHash('sha256').update(params.get('code_verifier') || '').digest('base64url');
      if (!challenge || digest !== challenge || params.get('code') !== 'test-code') {
        return json({ error: 'invalid_grant' }, 400);
      }
      exchanges++;
      return json({ access_token: 'synthetic-test-value', token_type: 'Bearer', expires_in: 3600 });
    }
    if (path !== '/mcp') return json({}, 404);
    if (req.headers.authorization !== 'Bearer synthetic-test-value') {
      res.setHeader('WWW-Authenticate', 'Bearer resource_metadata="' + origin + '/.well-known/oauth-protected-resource/mcp"');
      return json({}, 401);
    }
    if (req.method !== 'POST') return json({}, 405);
    authorized++;
    const msg = JSON.parse(body);
    return json({ jsonrpc: '2.0', id: msg.id, result: {
      supportedVersions: ['2026-07-28'], capabilities: { tools: {} },
      serverInfo: { name: 'local', version: '1' }
    } });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const manager = new MCPClientManager({ store: null });
  try {
    const addr = server.address();
    assert(addr && typeof addr === 'object');
    origin = 'http://127.0.0.1:' + addr.port;
    const { id } = manager.addServer({ name: 'Local OAuth', transport: 'streamable-http',
      url: origin + '/mcp', oauth: true });
    let reason = '';
    try { await manager.connect(id); } catch (err) { reason = String(err); }
    const url = manager.authorizationUrl(id);
    assert(url, reason);
    const query = new URL(url).searchParams;
    challenge = query.get('code_challenge')!;
    assert.equal(query.get('code_challenge_method'), 'S256');
    const callback = new URLSearchParams({ state: query.get('state')!, code: 'test-code' });
    await manager.finishAuthorization(callback);
    await assert.rejects(manager.finishAuthorization(callback), /Unknown/);
    assert.equal(exchanges, 1);
    assert.equal((await manager.connect(id)).status, 'connected');
    assert(authorized > 0);
    assert(!JSON.stringify(manager.getLogs()).includes('synthetic-test-value'));
    await manager.disconnect();
    manager.forgetAuthorization(id);
    await assert.rejects(manager.connect(id));
    assert(manager.authorizationUrl(id));
    manager.forgetAuthorization(id);
    assert(!manager.authorizationUrl(id));
    console.log('OAuth loopback and PKCE checks passed');
  } finally {
    await manager.disconnect();
    server.close();
    server.closeAllConnections();
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
