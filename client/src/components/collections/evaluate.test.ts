import { expect, test } from 'vitest';
import { evaluate, fixture, validCheck } from './evaluate';

const step = { id: 'one', toolName: 'example', args: {}, check: { pointer: '/a~1b/0/~0', expected: 56 } };
test('checks escaped object keys, arrays and scalar types', () => {
  expect(evaluate(step, { 'a/b': [{ '~': 56 }] })).toBeUndefined();
  expect(evaluate(step, { 'a/b': [{ '~': '56' }] })).toContain('received "56"');
  expect(evaluate(step, {})).toContain('Missing field');
  expect(validCheck({ pointer: '/bad~9', expected: true })).toBe(false);
});
test('distinguishes tool errors from successful text matches', () => {
  const text = { ...step, check: undefined, expectedSubstring: 'OK' };
  const content = [{ text: 'first' }, { text: 'ok' }];
  expect(evaluate(text, { content })).toBeUndefined();
  expect(evaluate(text, { content, isError: true })).toContain('error');
});
test('exports stable fixtures without previous execution results', () => {
  const suite = { id: 's', name: 's', steps: [step] };
  expect(fixture([{ ...suite, lastRun: { results: [], passed: false, timestamp: 10, totalLatencyMs: 1 } }]))
    .toEqual({ version: 1, suites: [suite] });
});
