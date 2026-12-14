import { expect, test } from 'vitest';
import { counterpart, gaps, reviewDraft } from './frames';
import type { JsonRpcMessageLog } from '../../types';

const request: JsonRpcMessageLog = {
  id: 'a', serverId: 'one', rpcId: 0, sequence: 1, source: 'stdio', method: 'tools/call',
  timestamp: 1, direction: 'outgoing', data: { params: { name: 'echo', arguments: { n: 1 } } }
};
const response = { ...request, id: 'b', rpcId: '0', sequence: 4, direction: 'incoming' as const };

test('pairs interleaved messages within the same server only', () => {
  expect(counterpart([request, { ...response, serverId: 'two' }, response], request)).toBe(response);
  expect(counterpart([response, response], request)).toBeUndefined();
  expect(gaps([request, response])).toBe(2);
});

test('review accepts only available tools with intact arguments', () => {
  expect(reviewDraft(request, 'one', ['echo'])).toEqual({ name: 'echo', args: { n: 1 } });
  expect(reviewDraft(request, 'two', ['echo'])).toBeUndefined();
  expect(reviewDraft(request, 'one', [])).toBeUndefined();
  expect(reviewDraft({ ...request, data: { params: { name: 'echo', arguments: { k: '********' } } } },
    'one', ['echo'])).toBeUndefined();
});
