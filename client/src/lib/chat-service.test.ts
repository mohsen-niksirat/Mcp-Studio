import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ChatSandboxService } from './chat-service';
import { api } from './api';
import { ChatConfig, ToolItem } from '../types';

vi.mock('./api', () => ({
  api: {
    callTool: vi.fn()
  }
}));

const mockedCallTool = vi.mocked(api.callTool);

const mathTool: ToolItem = {
  name: 'math_calculator',
  description: 'Performs arithmetic calculations',
  inputSchema: {
    type: 'object',
    properties: {
      operation: { type: 'string', description: 'The math operation to perform' },
      a: { type: 'number', description: 'First operand' },
      b: { type: 'number', description: 'Second operand' }
    },
    required: ['operation', 'a', 'b']
  }
};

const mockConfig: ChatConfig = { provider: 'mock', model: 'heuristic' };

describe('ChatSandboxService.sendUserMessage (mock provider)', () => {
  beforeEach(() => {
    mockedCallTool.mockReset();
  });

  it('routes a math request to the calculator tool and reports the result', async () => {
    mockedCallTool.mockResolvedValue({
      content: [{ type: 'text', text: 'Calculation Result: 12 multiply 8 = 96' }],
      latencyMs: 4
    });
    const onProgress = vi.fn();

    const msg = await ChatSandboxService.sendUserMessage(
      'please calculate 12 multiply 8',
      [],
      [mathTool],
      mockConfig,
      onProgress
    );

    expect(mockedCallTool).toHaveBeenCalledWith('math_calculator', {
      operation: 'multiply',
      a: 12,
      b: 8
    });
    expect(msg.toolCalls).toHaveLength(1);
    expect(msg.toolCalls?.[0].name).toBe('math_calculator');
    expect(msg.toolCalls?.[0].status).toBe('success');
    expect(msg.toolCalls?.[0].latencyMs).toBe(4);
    expect(msg.content).toContain('96');
    expect(onProgress).toHaveBeenCalled();
  });

  it('reports a tool execution error in the assistant message instead of throwing', async () => {
    mockedCallTool.mockRejectedValue(new Error('Tool not found: math_calculator'));

    const msg = await ChatSandboxService.sendUserMessage(
      'calculate 1 plus 1',
      [],
      [mathTool],
      mockConfig,
      vi.fn()
    );

    expect(msg.toolCalls?.[0].status).toBe('error');
    expect(msg.toolCalls?.[0].error).toBe('Tool not found: math_calculator');
    expect(msg.content).toContain('Tool not found: math_calculator');
  });

  it('answers with the available tool list when no tool matches the request', async () => {
    const msg = await ChatSandboxService.sendUserMessage(
      'hello there',
      [],
      [mathTool],
      mockConfig,
      vi.fn()
    );

    expect(mockedCallTool).not.toHaveBeenCalled();
    expect(msg.content).toContain('math_calculator');
  });
});

describe('ChatSandboxService.sendUserMessage (gemini provider)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects with a helpful error when the Gemini API key is missing', async () => {
    const config: ChatConfig = { provider: 'gemini', model: 'gemini-2.0-flash' };

    await expect(
      ChatSandboxService.sendUserMessage('hi', [], [], config, vi.fn())
    ).rejects.toThrow('Gemini API Key');
  });

  it('sends Gemini requests through the local proxy without leaking the key into any URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Hello!' }] } }] })
    });
    vi.stubGlobal('fetch', fetchMock);

    const config: ChatConfig = {
      provider: 'gemini',
      apiKey: 'secret-gemini-key',
      model: 'gemini-2.0-flash'
    };

    const msg = await ChatSandboxService.sendUserMessage('hi', [], [], config, vi.fn());

    // First call: streaming attempt; the mock has no SSE body so the service
    // falls back to the classic non-streaming request (second call).
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toBe('/api/chat/gemini');
    expect(String(url)).not.toContain('secret-gemini-key');
    const body = JSON.parse(init.body);
    expect(body.apiKey).toBe('secret-gemini-key');
    expect(body.model).toBe('gemini-2.0-flash');
    expect(body.payload.contents).toEqual([{ role: 'user', parts: [{ text: 'hi' }] }]);
    expect(msg.content).toBe('Hello!');
  });

  it('streams Gemini responses token by token when the proxy returns SSE', async () => {
    const sseBody = [
      'data: {"candidates":[{"content":{"parts":[{"text":"Hel"}]}}]}',
      '',
      'data: {"candidates":[{"content":{"parts":[{"text":"lo!"}]}}]}',
      ''
    ].join('\n');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: (n: string) => (n === 'content-type' ? 'text/event-stream' : null) },
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseBody));
          controller.close();
        }
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    const config: ChatConfig = {
      provider: 'gemini',
      apiKey: 'secret-gemini-key',
      model: 'gemini-2.0-flash'
    };
    const onProgress = vi.fn();

    const msg = await ChatSandboxService.sendUserMessage('hi', [], [], config, onProgress);

    expect(msg.content).toBe('Hello!');
    expect(onProgress).toHaveBeenCalled();
    // Only the streaming call should happen (no fallback).
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body).stream).toBe(true);
  });

  it('falls back to non-streaming Gemini when the stream contains a function call', async () => {
    const sseBody =
      'data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"math_calculator","args":{}}}]}}]}\n\n';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: (n: string) => (n === 'content-type' ? 'text/event-stream' : null) },
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(sseBody));
            controller.close();
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Plain answer' }] } }]
        })
      });
    vi.stubGlobal('fetch', fetchMock);

    const config: ChatConfig = {
      provider: 'gemini',
      apiKey: 'secret-gemini-key',
      model: 'gemini-2.0-flash'
    };

    const msg = await ChatSandboxService.sendUserMessage('hi', [], [], config, vi.fn());

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(msg.content).toBe('Plain answer');
  });
});

describe('ChatSandboxService.sendUserMessage (openai provider)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends OpenAI requests through the local proxy without leaking the key into any URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Hey there' } }] })
    });
    vi.stubGlobal('fetch', fetchMock);

    const config: ChatConfig = {
      provider: 'openai',
      apiKey: 'sk-secret-key',
      model: 'gpt-4o-mini'
    };

    const msg = await ChatSandboxService.sendUserMessage('hello', [], [], config, vi.fn());

    // First call: streaming attempt; the mock has no SSE body so the service
    // falls back to the classic non-streaming request (second call).
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toBe('/api/chat/openai');
    expect(String(url)).not.toContain('sk-secret-key');
    const body = JSON.parse(init.body);
    expect(body.apiKey).toBe('sk-secret-key');
    expect(body.payload.model).toBe('gpt-4o-mini');
    expect(msg.content).toBe('Hey there');
  });

  it('streams OpenAI responses token by token when the proxy returns SSE', async () => {
    const sseBody = [
      'data: {"choices":[{"delta":{"content":"Hel"}}]}',
      '',
      'data: {"choices":[{"delta":{"content":"lo!"}}]}',
      '',
      'data: [DONE]',
      ''
    ].join('\n');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: (n: string) => (n === 'content-type' ? 'text/event-stream' : null) },
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseBody));
          controller.close();
        }
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    const config: ChatConfig = { provider: 'openai', apiKey: 'sk', model: 'gpt-4o-mini' };
    const onProgress = vi.fn();

    const msg = await ChatSandboxService.sendUserMessage('hi', [], [], config, onProgress);

    expect(msg.content).toBe('Hello!');
    // Token-by-token rendering: at least one intermediate progress update.
    expect(onProgress).toHaveBeenCalled();
    // The streaming attempt must carry stream:true; no fallback call happens.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body).payload.stream).toBe(true);
  });

  it('falls back to the non-streaming request when the stream yields no text', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        // Streaming attempt: SSE content type but no text deltas.
        ok: true,
        headers: { get: (n: string) => (n === 'content-type' ? 'text/event-stream' : null) },
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
            controller.close();
          }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'Fallback answer' } }] })
      });
    vi.stubGlobal('fetch', fetchMock);

    const config: ChatConfig = { provider: 'openai', apiKey: 'sk', model: 'gpt-4o-mini' };

    const msg = await ChatSandboxService.sendUserMessage('hi', [], [], config, vi.fn());

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(msg.content).toBe('Fallback answer');
  });
});

describe('NVIDIA tool review', () => {
  const config: ChatConfig = { provider: 'nvidia', model: 'test-model', apiKey: 'test-only' };
  const call = { id: 'call1', type: 'function',
    function: { name: 'math_calculator', arguments: '{"a":7,"b":8,"operation":"multiply"}' } };
  const response = (message: unknown) => ({ ok: true, json: async () => ({ choices: [{ message }] }) });

  beforeEach(() => { mockedCallTool.mockReset(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('sends the approved result once and preserves the call ID', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response({ role: 'assistant', tool_calls: [call] }))
      .mockResolvedValueOnce(response({ content: '56' }));
    vi.stubGlobal('fetch', fetcher);
    mockedCallTool.mockResolvedValue({ content: [{ text: '56' }] });
    const approve = vi.fn().mockResolvedValue(true);
    const result = await ChatSandboxService.sendUserMessage('multiply', [], [mathTool], config, vi.fn(), { approve });
    expect(approve).toHaveBeenCalledTimes(1);
    expect(mockedCallTool).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('56');
    const body = JSON.parse(fetcher.mock.calls[1][1].body);
    expect(body.baseUrl).toBe('https://integrate.api.nvidia.com/v1');
    expect(body.payload.messages.at(-1)).toEqual({ role: 'tool', tool_call_id: 'call1', content: '56' });
  });

  it('declines without running the tool or submitting results', async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ tool_calls: [call] }));
    vi.stubGlobal('fetch', fetcher);
    await ChatSandboxService.sendUserMessage('multiply', [], [mathTool], config, vi.fn(), { approve: async () => false });
    expect(mockedCallTool).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('rejects oversized batches before the first call', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ tool_calls: Array(5).fill(call) })));
    await expect(ChatSandboxService.sendUserMessage('multiply', [], [mathTool], config, vi.fn())).rejects.toThrow(/Limit/);
    expect(mockedCallTool).not.toHaveBeenCalled();
  });

  it('does not submit an aborted turn', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    await expect(ChatSandboxService.sendUserMessage('hi', [], [], config, vi.fn(),
      { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
