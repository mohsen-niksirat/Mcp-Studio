import { ToolItem, ChatConfig, ChatMessage, ChatToolCall } from '../types';
import { api } from './api';

interface RunOptions {
  signal?: AbortSignal;
  approve?: (name: string, args: Record<string, unknown>) => Promise<boolean>;
  serverId?: string;
}

export class ChatSandboxService {
  private calls = 0;

  private constructor(private tools: ToolItem[], private options: RunOptions) {}

  private async invoke(name: string, args: Record<string, unknown>) {
    const { signal, approve, serverId } = this.options;
    signal?.throwIfAborted();
    if (!this.tools.some(tool => tool.name === name)) throw new Error('Unknown tool');
    if (++this.calls > 4) throw new Error('Tool limit reached');
    if (approve && !(await approve(name, args))) throw new Error('Tool call declined');
    signal?.throwIfAborted();
    const result = await (signal || serverId
      ? api.callTool(name, args, { signal, serverId })
      : api.callTool(name, args));
    signal?.throwIfAborted();
    return result;
  }

  static async sendUserMessage(
    userText: string,
    history: ChatMessage[],
    tools: ToolItem[],
    config: ChatConfig,
    onProgress: (partialAssistantMsg: ChatMessage) => void,
    options: RunOptions = {}
  ): Promise<ChatMessage> {
    options.signal?.throwIfAborted();
    return new ChatSandboxService(tools, options).run(userText, history, tools, config, onProgress);
  }

  private async run(
    userText: string,
    history: ChatMessage[],
    tools: ToolItem[],
    config: ChatConfig,
    onProgress: (partialAssistantMsg: ChatMessage) => void
  ): Promise<ChatMessage> {
    const assistantId = `msg-${Date.now()}-ai`;
    let assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      toolCalls: [],
      timestamp: Date.now()
    };

    if (config.provider === 'mock') {
      return this.handleMockChat(userText, tools, assistantMsg, onProgress);
    }

    if (config.provider === 'gemini') {
      return this.handleGeminiChat(userText, history, tools, config, assistantMsg, onProgress);
    }

    if (config.provider === 'nvidia' || config.provider === 'ollama' || config.provider === 'openai') {
      return this.handleOpenAIChat(userText, history, tools, config, assistantMsg, onProgress);
    }

    throw new Error(`Unsupported AI provider: ${config.provider}`);
  }

  // --- Provider: Mock / Heuristic Simulator (Zero Keys Required) ---

  /**
   * Heuristic intent patterns for the built-in simulator. Each entry maps a
   * tool category to a regex tested against the lowercased user message;
   * the first matching category with an available tool wins.
   */
  private readonly MOCK_INTENT_PATTERNS: { category: 'math' | 'system' | 'users'; pattern: RegExp }[] = [
    {
      category: 'math',
      // calc/math words, arithmetic operators, and common operation names.
      // Note: '-' is listed plainly (no escape needed inside a character
      // class when placed last) to keep the intent explicit.
      pattern: /calc|math|power|add|\+|\*|\/|-|multiply|divide|square|\^/i
    },
    {
      category: 'system',
      pattern: /system|cpu|ram|memory|spec|hardware|os|host|platform/i
    },
    {
      category: 'users',
      pattern: /generate|mock|users|profiles|records|fake/i
    }
  ];

  private async handleMockChat(
    userText: string,
    tools: ToolItem[],
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage> {
    const lower = userText.toLowerCase();

    const toolByCategory: Record<string, (t: ToolItem) => boolean> = {
      math: (t) => t.name.includes('calc') || t.name.includes('math'),
      system: (t) => t.name.includes('system') || t.name.includes('monitor'),
      users: (t) => t.name.includes('user') || t.name.includes('data')
    };

    for (const { category, pattern } of this.MOCK_INTENT_PATTERNS) {
      if (!pattern.test(lower)) continue;
      const tool = tools.find(toolByCategory[category]);
      if (!tool) continue;

      if (category === 'math') {
        return this.handleMathRequest(lower, userText, tool, assistantMsg, onProgress);
      }
      if (category === 'system') {
        return this.executeAndSynthesize(
          assistantMsg,
          tool.name,
          { unit: 'GB', includeNetwork: true },
          `I queried the current system metrics using the \`${tool.name}\` MCP tool.`,
          onProgress
        );
      }
      const countMatch = userText.match(/\d+/);
      const count = countMatch ? Number(countMatch[0]) : 4;
      return this.executeAndSynthesize(
        assistantMsg,
        tool.name,
        { count, role: 'developer' },
        `I invoked \`${tool.name}\` to generate ${count} mock developer records.`,
        onProgress
      );
    }

    // Default response if no tool matched
    assistantMsg.content = `I understand you said: "${userText}".\n\nI have access to ${tools.length} MCP tools: ${tools.map((t) => `\`${t.name}\``).join(', ')}. Ask me to calculate numbers, inspect system health, or generate test records!`;
    onProgress({ ...assistantMsg });
    return assistantMsg;
  }

  private async handleMathRequest(
    lower: string,
    userText: string,
    tool: ToolItem,
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage> {
    let op = 'multiply';
    let a = 12;
    let b = 8;

    if (lower.includes('power') || lower.includes('^')) {
      op = 'power';
      a = 2;
      b = 10;
    } else if (lower.includes('divide') || lower.includes('/')) {
      op = 'divide';
      a = 100;
      b = 4;
    } else if (lower.includes('add') || lower.includes('+')) {
      op = 'add';
      a = 45;
      b = 55;
    }

    // Extract numbers if present
    const numbers = userText.match(/\d+(\.\d+)?/g);
    if (numbers && numbers.length >= 2) {
      a = Number(numbers[0]);
      b = Number(numbers[1]);
    }

    return this.executeAndSynthesize(
      assistantMsg,
      tool.name,
      { operation: op, a, b },
      `I called the \`${tool.name}\` tool to evaluate your expression.`,
      onProgress
    );
  }

  // --- Helper: Execute Tool and synthesize response ---
  private async executeAndSynthesize(
    assistantMsg: ChatMessage,
    toolName: string,
    args: Record<string, any>,
    summaryPrefix: string,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage> {
    const toolCallId = `call-${Date.now()}`;
    const toolCall: ChatToolCall = {
      id: toolCallId,
      name: toolName,
      args,
      status: 'calling'
    };

    assistantMsg.toolCalls = [toolCall];
    assistantMsg.content = `Analyzing request and executing MCP tool: \`${toolName}\`...`;
    onProgress({ ...assistantMsg });

    const start = Date.now();
    try {
      const result = await this.invoke(toolName, args);
      const latencyMs = result.latencyMs !== undefined ? result.latencyMs : Date.now() - start;

      toolCall.status = 'success';
      toolCall.result = result;
      toolCall.latencyMs = latencyMs;

      let resultText = '';
      if (result.content?.[0]?.text) {
        resultText = result.content[0].text;
      } else if (result.structuredData) {
        resultText = JSON.stringify(result.structuredData, null, 2);
      } else {
        resultText = JSON.stringify(result, null, 2);
      }

      assistantMsg.content = `${summaryPrefix}\n\n${resultText}`;
      onProgress({ ...assistantMsg });
    } catch (err: any) {
      toolCall.status = 'error';
      toolCall.error = err.message || 'Execution error';
      assistantMsg.content = `Attempted to call \`${toolName}\`, but encountered an error: ${toolCall.error}`;
      onProgress({ ...assistantMsg });
    }

    return assistantMsg;
  }

  // --- Provider: Google Gemini with Function Calling ---
  private async handleGeminiChat(
    userText: string,
    history: ChatMessage[],
    tools: ToolItem[],
    config: ChatConfig,
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage> {
    if (!config.apiKey) {
      throw new Error('Please provide a Google Gemini API Key in Chat Settings.');
    }

    // Format tools for Gemini API
    const functionDeclarations = tools.map((t) => {
      // Clean schema properties for Gemini
      const cleanProps: Record<string, any> = {};
      const props = t.inputSchema?.properties || {};
      for (const [key, val] of Object.entries<any>(props)) {
        cleanProps[key] = {
          type: val.type?.toUpperCase() || 'STRING',
          description: val.description || ''
        };
        if (val.enum) cleanProps[key].enum = val.enum;
      }

      return {
        name: t.name,
        description: t.description || `Tool ${t.name}`,
        parameters: {
          type: 'OBJECT',
          properties: cleanProps,
          required: t.inputSchema?.required || []
        }
      };
    });

    const modelName = config.model || 'gemini-2.0-flash';

    // Build contents
    const contents: any[] = [];
    history.forEach((m) => {
      contents.push({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      });
    });
    contents.push({
      role: 'user',
      parts: [{ text: userText }]
    });

    const reqBody: any = {
      contents,
      tools: functionDeclarations.length > 0 ? [{ functionDeclarations }] : undefined,
      generationConfig: {
        temperature: config.temperature ?? 0.7
      }
    };

    if (config.systemPrompt) {
      reqBody.systemInstruction = {
        parts: [{ text: config.systemPrompt }]
      };
    }

    assistantMsg.content = 'Thinking with Gemini...';
    onProgress({ ...assistantMsg });

    // Streaming first: the proxy passes `alt=sse` payloads straight through,
    // so we render text chunks token by token. Returns null when the stream
    // cannot be used (function call detected, no text, or a mid-stream
    // failure) and the classic non-streaming request below takes over.
    const streamRes = await this.postToChatProxy('/api/chat/gemini', {
      apiKey: config.apiKey,
      model: modelName,
      payload: { ...reqBody, generationConfig: { ...reqBody.generationConfig } },
      stream: true
    });

    if (streamRes.status === 401 || streamRes.status === 403) throw new Error('Provider rejected authorization.');
    if (streamRes.ok && streamRes.body) {
      const streamed = await this.consumeGeminiStream(streamRes, assistantMsg, onProgress);
      if (streamed !== null) {
        return streamed;
      }
    }

    // Key travels in the request body to our server-side proxy, never in a URL.
    const res = await this.postToChatProxy('/api/chat/gemini', {
      apiKey: config.apiKey,
      model: modelName,
      payload: reqBody
    });

    if (!res.ok) {
      throw await this.extractProxyError(res, `Gemini API error (${res.status})`);
    }

    const data = await res.json();
    const candidate = data.candidates?.[0];
    const parts = candidate?.content?.parts || [];

    // Check for Function Call
    const callPart = parts.find((p: any) => p.functionCall);
    if (callPart) {
      const fn = callPart.functionCall;
      const toolName = fn.name;
      const args = fn.args || {};

      const toolCall: ChatToolCall = {
        id: `call-${Date.now()}`,
        name: toolName,
        args,
        status: 'calling'
      };
      assistantMsg.toolCalls = [toolCall];
      assistantMsg.content = `Calling MCP Tool: \`${toolName}\`...`;
      onProgress({ ...assistantMsg });

      // Execute via MCP
      const start = Date.now();
      try {
        const toolResult = await this.invoke(toolName, args);
        toolCall.status = 'success';
        toolCall.result = toolResult;
        toolCall.latencyMs = toolResult.latencyMs || Date.now() - start;

        // Send tool response back to Gemini for final answer
        contents.push(candidate.content);
        contents.push({
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: toolName,
                response: {
                  output: toolResult.content?.[0]?.text || toolResult.structuredData || toolResult
                }
              }
            }
          ]
        });

        const secondRes = await this.postToChatProxy('/api/chat/gemini', {
          apiKey: config.apiKey,
          model: modelName,
          payload: { contents }
        });

        if (secondRes.ok) {
          const secondData = await secondRes.json();
          const finalCandidate = secondData.candidates?.[0];
          const textPart = finalCandidate?.content?.parts?.find((p: any) => p.text);
          assistantMsg.content = textPart?.text || 'Tool executed successfully.';
        } else {
          assistantMsg.content = `Tool executed: ${toolResult.content?.[0]?.text || JSON.stringify(toolResult.structuredData)}`;
        }
      } catch (err: any) {
        toolCall.status = 'error';
        toolCall.error = err.message;
        assistantMsg.content = `Error executing tool: ${err.message}`;
      }
    } else {
      const textPart = parts.find((p: any) => p.text);
      assistantMsg.content = textPart?.text || 'No response returned from model.';
    }

    onProgress({ ...assistantMsg });
    return assistantMsg;
  }

  // --- Provider: OpenAI / Ollama compatible endpoint ---
  private async handleOpenAIChat(
    userText: string,
    history: ChatMessage[],
    tools: ToolItem[],
    config: ChatConfig,
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage> {
    const isOllama = config.provider === 'ollama';
    const nvidia = config.provider === 'nvidia';
    if (nvidia && !config.apiKey?.trim()) throw new Error('Enter your NVIDIA API key in chat settings.');
    const baseUrl = nvidia ? 'https://integrate.api.nvidia.com/v1'
      : isOllama ? config.endpoint || 'http://localhost:11434/v1' : undefined;
    const model = config.model || (isOllama ? 'llama3.1' : 'gpt-4o-mini');

    const formattedTools = tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description || '',
        parameters: t.inputSchema
      }
    }));

    const messages: any[] = [];
    if (config.systemPrompt) {
      messages.push({ role: 'system', content: config.systemPrompt });
    }
    history.forEach((m) => {
      messages.push({ role: m.role, content: m.content });
    });
    messages.push({ role: 'user', content: userText });

    assistantMsg.content = `Connecting to ${nvidia ? 'NVIDIA' : isOllama ? 'Ollama' : 'OpenAI'} (${model})...`;
    onProgress({ ...assistantMsg });

    // Key travels in the request body to our server-side proxy, never in a URL.
    // Streaming first: the proxy passes `stream: true` through and pipes the
    // SSE frames back; we render token by token. Any failure falls back to the
    // non-streaming request below.
    const streamBody = {
      apiKey: config.apiKey,
      baseUrl,
      payload: {
        model,
        messages,
        tools: formattedTools.length > 0 ? formattedTools : undefined,
        temperature: config.temperature ?? 0.7,
        stream: true
      }
    };

    // When tools are advertised, preserve the provider's original call IDs.
    // A second generation could produce a different action.
    if (!formattedTools.length) {
      const streamRes = await this.postToChatProxy('/api/chat/openai', streamBody);
      if (streamRes.status === 401 || streamRes.status === 403) throw new Error('Provider rejected authorization.');
      if (streamRes.ok && streamRes.body) {
        const streamed = await this.consumeOpenAiStream(streamRes, assistantMsg, onProgress);
        if (streamed !== null) {
          return streamed;
        }
      }

    }

    // Fallback: non-streaming request (streaming unsupported upstream, tool
    // calls pending, or the stream failed mid-flight).
    const res = await this.postToChatProxy('/api/chat/openai', {
      apiKey: config.apiKey,
      baseUrl,
      payload: {
        model,
        messages,
        tools: formattedTools.length > 0 ? formattedTools : undefined,
        temperature: config.temperature ?? 0.7
      }
    });

    if (!res.ok) {
      throw await this.extractProxyError(res, `API error (${res.status})`);
    }

    const data = await res.json();
    const choice = data.choices?.[0];
    const message = choice?.message;

    if (message?.tool_calls?.length > 0) {
      return this.handleOpenAiToolCalls(message, messages, model, config, assistantMsg, onProgress, baseUrl);
    }

    assistantMsg.content = message?.content || 'No text response received.';
    onProgress({ ...assistantMsg });
    return assistantMsg;
  }

  /**
   * Consume an OpenAI-compatible SSE stream from the proxy, appending deltas
   * to the assistant message token by token. Returns the finished message,
   * or null when the stream cannot be used (non-SSE content type, tool-call
   * deltas present, or an empty stream) so the caller can fall back to the
   * non-streaming request.
   */
  private async consumeOpenAiStream(
    res: Response,
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage | null> {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      return null;
    }

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let sawTextDelta = false;
    let sawToolCall = false;
    assistantMsg.content = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          const dataLines = frame
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim());
          for (const data of dataLines) {
            if (data === '[DONE]') continue;
            let parsed: any;
            try {
              parsed = JSON.parse(data);
            } catch {
              continue;
            }
            const delta = parsed.choices?.[0]?.delta;
            if (!delta) continue;
            if (delta.tool_calls) {
              sawToolCall = true;
            }
            if (delta.content) {
              sawTextDelta = true;
              assistantMsg.content += delta.content;
              onProgress({ ...assistantMsg });
            }
          }
        }
      }
    } catch {
      // Mid-stream failure: fall back to the non-streaming request.
      return null;
    }

    if (sawToolCall || !sawTextDelta) {
      return null;
    }
    return assistantMsg;
  }

  /**
   * Consume a Gemini SSE stream (`streamGenerateContent?alt=sse` frames
   * relayed by the proxy). Each `data:` frame carries a partial
   * GenerateContentResponse whose text parts are appended token by token.
   * Returns null to trigger the non-streaming fallback when the stream
   * is not SSE, when a function call is detected (the classic tool-call path
   * owns those), or when no text was produced.
   */
  private async consumeGeminiStream(
    res: Response,
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void
  ): Promise<ChatMessage | null> {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      return null;
    }

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let sawText = false;
    let sawFunctionCall = false;
    assistantMsg.content = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';
        for (const frame of frames) {
          const dataLines = frame
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.slice(5).trim());
          for (const data of dataLines) {
            if (!data) continue;
            let parsed: any;
            try {
              parsed = JSON.parse(data);
            } catch {
              continue;
            }
            const parts = parsed.candidates?.[0]?.content?.parts || [];
            for (const part of parts) {
              if (part.functionCall) {
                sawFunctionCall = true;
              }
              if (part.text) {
                sawText = true;
                assistantMsg.content += part.text;
                onProgress({ ...assistantMsg });
              }
            }
          }
        }
      }
    } catch {
      // Mid-stream failure: fall back to the non-streaming request.
      return null;
    }

    // Flush any final frame that arrived without a trailing blank line.
    if (buffer.trim()) {
      for (const data of buffer
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())) {
        if (!data) continue;
        try {
          const parsed = JSON.parse(data);
          const parts = parsed.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part.functionCall) sawFunctionCall = true;
            if (part.text) {
              sawText = true;
              assistantMsg.content += part.text;
              onProgress({ ...assistantMsg });
            }
          }
        } catch {
          // ignore malformed trailing frame
        }
      }
    }

    if (sawFunctionCall || !sawText) {
      return null;
    }
    return assistantMsg;
  }

  private async handleOpenAiToolCalls(
    message: any,
    messages: any[],
    model: string,
    config: ChatConfig,
    assistantMsg: ChatMessage,
    onProgress: (msg: ChatMessage) => void,
    baseUrl?: string
  ): Promise<ChatMessage> {
    const rawCalls: any[] = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    if (rawCalls.length > 4) throw new Error('Too many tool calls. Limit is four per turn.');
    // Normalize ids up front so the role:'tool' replies reference the exact
    // tool_call ids present in the assistant message pushed to history.
    rawCalls.forEach((tc, i) => {
      if (!tc.id) tc.id = `call-${Date.now()}-${i}`;
    });

    const toolCalls: ChatToolCall[] = rawCalls.map((tc) => {
      let args: Record<string, any> = {};
      try {
        args = JSON.parse(tc.function?.arguments ?? '{}');
      } catch {
        throw new Error('Invalid tool arguments');
      }
      if (!args || Array.isArray(args) || typeof args !== 'object') throw new Error('Invalid tool arguments');
      return {
        id: tc.id,
        name: tc.function?.name || '',
        args,
        status: 'calling'
      };
    });

    assistantMsg.toolCalls = toolCalls;
    assistantMsg.content =
      toolCalls.length === 1
        ? `Calling tool: \`${toolCalls[0].name}\`...`
        : `Calling ${toolCalls.length} tools: ${toolCalls
            .map((c) => `\`${c.name}\``)
            .join(', ')}...`;
    onProgress({ ...assistantMsg });

    try {
      const outputs: string[] = [];
      for (const toolCall of toolCalls) {
        const toolResult = await this.invoke(toolCall.name, toolCall.args);
        toolCall.status = 'success';
        toolCall.result = toolResult;
        outputs.push(
          toolResult.content?.[0]?.text ||
            JSON.stringify(toolResult.structuredData || toolResult)
        );
      }

      const combinedOutput = outputs.join('\n\n');
      messages.push(message);
      rawCalls.forEach((tc, i) => {
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: outputs[i]
        });
      });

      // Second turn
      const secondRes = await this.postToChatProxy('/api/chat/openai', {
        apiKey: config.apiKey,
        baseUrl,
        payload: { model, messages }
      });

      if (secondRes.ok) {
        const secondData = await secondRes.json();
        assistantMsg.content = secondData.choices?.[0]?.message?.content || combinedOutput;
      } else {
        assistantMsg.content = combinedOutput;
      }
    } catch (err: any) {
      toolCalls.forEach((toolCall) => {
        if (toolCall.status === 'calling') {
          toolCall.status = 'error';
          toolCall.error = err.message;
        }
      });
      assistantMsg.content = `Tool execution failed: ${err.message}`;
    }

    onProgress({ ...assistantMsg });
    return assistantMsg;
  }

  // --- Helper: talk to the server-side chat proxy (keys stay in the body) ---
  private async postToChatProxy(path: string, body: Record<string, unknown>): Promise<Response> {
    this.options.signal?.throwIfAborted();
    return fetch(path, {
      signal: this.options.signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }

  private async extractProxyError(res: Response, fallback: string): Promise<Error> {
    const err = await res.json().catch(() => ({}));
    const message = typeof err.error === 'string' ? err.error : err.error?.message;
    return new Error(message || fallback);
  }
}
