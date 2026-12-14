import { evaluate, validArgs, validCheck, type TestSuite, type TestStep } from './evaluate.js';

export type Invoke = (name: string, args: TestStep['args']) => Promise<unknown>;

function validate(input: unknown): asserts input is { version: 1; suites: TestSuite[] } {
  if (!validArgs(input) || input.version !== 1 || !Array.isArray(input.suites) || !input.suites.length) {
    throw Error('Expected a nonempty version 1 collection');
  }
  const ids = new Set<string>();
  for (const suite of input.suites) {
    if (!suite || typeof suite.id !== 'string' || !suite.id || ids.has(suite.id) ||
        typeof suite.name !== 'string' || !Array.isArray(suite.steps) || !suite.steps.length) {
      throw Error('Invalid, duplicate or empty suite');
    }
    ids.add(suite.id);
    const steps = new Set<string>();
    for (const step of suite.steps) {
      if (!step || typeof step.id !== 'string' || !step.id || steps.has(step.id) ||
          typeof step.toolName !== 'string' || !step.toolName.trim() || !validArgs(step.args) ||
          (step.expectedSubstring !== undefined && typeof step.expectedSubstring !== 'string') ||
          (step.check !== undefined && !validCheck(step.check))) throw Error('Invalid or duplicate step in ' + suite.id);
      steps.add(step.id);
    }
  }
}

export async function runCollection(input: unknown, invoke: Invoke) {
  validate(input);
  const results = [];
  for (const suite of input.suites) {
    for (const step of suite.steps) {
      const start = performance.now();
      let error: string | undefined;
      try {
        error = evaluate(step, await invoke(step.toolName, step.args));
      } catch {
        error = 'Tool invocation failed';
      }
      results.push({ suiteId: suite.id, stepId: step.id, toolName: step.toolName,
        success: !error, error, latencyMs: +(performance.now() - start).toFixed(3) });
    }
  }
  return { version: 1, passed: results.every(row => row.success), results };
}

export function studioClient(endpoint: string, serverId: string): Invoke {
  const url = new URL(endpoint);
  if (url.protocol !== 'http:' || !['localhost','127.0.0.1','[::1]'].includes(url.hostname) ||
      url.username || url.password || !serverId) throw Error('Specify a loopback Studio URL and active server ID');
  return async (name, args) => {
    const response = await fetch(new URL('/api/servers/active/tools/call', url), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, arguments: args, serverId })
    });
    if (!response.ok) throw Error('Studio returned HTTP ' + response.status);
    return response.json();
  };
}
