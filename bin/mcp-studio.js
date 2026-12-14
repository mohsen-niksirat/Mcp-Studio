#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const usage = 'mcp-studio [serve | run FILE (--demo | --studio URL --server ID)]';

async function main() {
  const [command = 'serve', ...args] = process.argv.slice(2);
  if (command === '--help') return console.log(usage);
  if (command === 'serve') return import('../server/dist/index.js');
  if (command !== 'run') throw Error(usage);
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    demo: { type: 'boolean' }, studio: { type: 'string' }, server: { type: 'string' }
  } });
  if (positionals.length !== 1 || (values.demo ? values.studio || values.server : !values.studio || !values.server)) {
    throw Error(usage);
  }
  const { runCollection, studioClient } = await import('../server/dist/sdk.js');
  let input;
  try { input = JSON.parse(await readFile(positionals[0], 'utf8')); }
  catch { throw Error('Cannot read JSON fixture'); }
  let invoke;
  if (values.demo) {
    const { MockMCPServer } = await import('../server/dist/mcp/mock-server.js');
    const demo = new MockMCPServer();
    invoke = (name, args) => demo.callTool(name, args);
  } else {
    invoke = studioClient(values.studio, values.server);
  }
  const report = await runCollection(input, invoke);
  console.log(JSON.stringify(report));
  process.exitCode = report.passed ? 0 : 1;
}

main().catch(error => {
  console.error(JSON.stringify({ error: error.message }));
  process.exitCode = 2;
});
