export interface TestStep {
  id: string;
  toolName: string;
  args: Record<string, any>;
  expectedSubstring?: string;
  check?: { pointer: string; expected: string | number | boolean | null };
}

export interface StepRunResult {
  stepId: string;
  toolName: string;
  success: boolean;
  latencyMs: number;
  output?: string;
  error?: string;
}

export interface TestSuite {
  id: string;
  name: string;
  description?: string;
  steps: TestStep[];
  lastRun?: {
    timestamp: number;
    passed: boolean;
    totalLatencyMs: number;
    results: StepRunResult[];
  };
}

export function validArgs(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function validCheck(value: unknown): value is NonNullable<TestStep['check']> {
  return validArgs(value) && typeof value.pointer === 'string' &&
    value.pointer.startsWith('/') && !/~(?![01])/.test(value.pointer) &&
    (value.expected === null || ['string', 'boolean', 'number'].includes(typeof value.expected));
}

export function evaluate(step: TestStep, result: any): string | undefined {
  if (!validArgs(result)) return 'Missing tool result';
  if (result.isError) return 'Tool returned an error';
  if (step.expectedSubstring) {
    const parts = Array.isArray(result.content) ? result.content.map(item => item?.text).filter(Boolean) : [];
    const text = parts.join('\n') || JSON.stringify(result.structuredContent ?? result.structuredData ?? result);
    if (!text.toLowerCase().includes(step.expectedSubstring.toLowerCase())) {
      return 'Missing text: ' + step.expectedSubstring;
    }
  }
  if (step.check !== undefined) {
    if (!validCheck(step.check)) return 'Invalid field assertion';
    const { pointer, expected } = step.check;
    let current: any = result;
    for (const part of pointer.slice(1).split('/')) {
      const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
      if (current === null || typeof current !== 'object' ||
          !Object.prototype.hasOwnProperty.call(current, key) ||
          (Array.isArray(current) && !/^(0|[1-9]\d*)$/.test(key))) return 'Missing field ' + pointer;
      current = current[key];
    }
    if (current !== expected) return pointer + ' expected ' + JSON.stringify(expected) + ', received ' + JSON.stringify(current)?.slice(0, 160);
  }
}

export function fixture(suites: TestSuite[]) {
  return { version: 1, suites: suites.map(({ lastRun, ...definition }) => definition) };
}
