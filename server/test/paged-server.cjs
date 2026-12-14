const { createInterface } = require('node:readline');
const fields = {
  'tools/list': 'tools',
  'prompts/list': 'prompts',
  'resources/list': 'resources',
  'resources/templates/list': 'resourceTemplates'
};

createInterface({ input: process.stdin }).on('line', line => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  const reply = result => console.log(JSON.stringify({ jsonrpc: '2.0', id, result }));
  if (method === 'initialize') {
    return reply({ protocolVersion: params.protocolVersion, capabilities: {},
      serverInfo: { name: 'paged', version: '1' } });
  }
  const field = fields[method];
  if (!field) return;
  if (params.cursor === undefined) return reply({ [field]: [{ name: field + '1' }], nextCursor: '' });
  if (params.cursor === '') return reply({ [field]: [], nextCursor: 'opaque +/=' });
  if (params.cursor === 'opaque +/=') return reply({ [field]: [{ name: field + '2' }] });
  process.exit(1);
});
