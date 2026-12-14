import { StudioDialog } from '../ui/StudioDialog';
import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowUpRight, Calculator, Cpu, Users, Braces, Workflow,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Key,
  RefreshCw,
  Send,
  Sliders,
  Trash2,
  Upload,
  User,
  Wrench
} from 'lucide-react';
import { AIProvider, ChatConfig, ChatMessage, ToolItem } from '../../types';
import { ChatSandboxService } from '../../lib/chat-service';
import { Button } from '../ui/primitives';
import { cn } from '../../lib/cn';

interface ChatSandboxViewProps {
  tools: ToolItem[];
  serverId?: string;
  serverName?: string;
}

const DEFAULT_CHAT_CONFIG: ChatConfig = {
  provider: 'mock' as AIProvider,
  apiKey: '',
  model: 'gemini-2.0-flash',
  endpoint: 'http://localhost:11434/v1',
  temperature: 0.7,
  systemPrompt:
    'You are an autonomous AI assistant powered by MCP-Studio. You have access to real-time tools. Use the provided tools whenever they help answer the user question accurately.'
};

const normalizeImportedMessages = (raw: any): ChatMessage[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && typeof m === 'object' && !Array.isArray(m))
    .map((m) => {
      const toolCalls = Array.isArray(m.toolCalls)
        ? m.toolCalls
            .filter((tc: any) => tc && typeof tc === 'object' && typeof tc.name === 'string')
            .map((tc: any) => ({
              ...tc,
              id: typeof tc.id === 'string' && tc.id ? tc.id : crypto.randomUUID(),
              args: tc.args && typeof tc.args === 'object' && !Array.isArray(tc.args) ? tc.args : {}
            }))
        : undefined;
      return {
        id: typeof m.id === 'string' && m.id ? m.id : crypto.randomUUID(),
        role: m.role === 'user' || m.role === 'system' ? m.role : 'assistant',
        content: typeof m.content === 'string' ? m.content : '',
        timestamp:
          typeof m.timestamp === 'number' && Number.isFinite(m.timestamp)
            ? m.timestamp
            : Date.now(),
        ...(toolCalls && toolCalls.length > 0 ? { toolCalls } : {})
      } as ChatMessage;
    });
};

export const ChatSandboxView: React.FC<ChatSandboxViewProps> = ({ tools, serverId, serverName }) => {
  const run = useRef<AbortController | null>(null);
  const [review, setReview] = useState<{
    name: string; args: Record<string, unknown>; resolve: (ok: boolean) => void
  }>();
  useEffect(() => () => run.current?.abort(), [serverId]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('mcp_studio_chat_history');
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) ? (parsed as ChatMessage[]) : [];
    } catch {
      return [];
    }
  });

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [expandedCalls, setExpandedCalls] = useState<Record<string, boolean>>({});

  const [config, setConfig] = useState<ChatConfig>(() => {
    try {
      const saved = localStorage.getItem('mcp_studio_chat_config');
      const parsed = saved ? JSON.parse(saved) : null;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...DEFAULT_CHAT_CONFIG, ...parsed, apiKey: '' };
      }
    } catch {
      // Corrupted config: fall through to the defaults below.
    }
    return DEFAULT_CHAT_CONFIG;
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const historySaveTimerRef = useRef<number | null>(null);
  const latestMessagesRef = useRef(messages);

  useEffect(() => {
    localStorage.setItem('mcp_studio_chat_config', JSON.stringify({ ...config, apiKey: undefined }));
  }, [config]);

  useEffect(() => {
    latestMessagesRef.current = messages;
    if (historySaveTimerRef.current !== null) {
      window.clearTimeout(historySaveTimerRef.current);
    }
    historySaveTimerRef.current = window.setTimeout(() => {
      historySaveTimerRef.current = null;
      localStorage.setItem('mcp_studio_chat_history', JSON.stringify(messages));
    }, 1000);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    return () => {
      if (historySaveTimerRef.current !== null) {
        window.clearTimeout(historySaveTimerRef.current);
      }
      localStorage.setItem(
        'mcp_studio_chat_history',
        JSON.stringify(latestMessagesRef.current)
      );
    };
  }, []);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || isLoading) return;

    setInput('');
    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now()
    };

    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    const controller = new AbortController();
    run.current = controller;
    setIsLoading(true);

    try {
      await ChatSandboxService.sendUserMessage(
        text,
        messages,
        tools,
        config,
        (partialAssistantMsg) => {
          if (controller.signal.aborted) return;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === 'assistant' && last.id === partialAssistantMsg.id) {
              return [...prev.slice(0, -1), partialAssistantMsg];
            }
            return [...prev, partialAssistantMsg];
          });
        },
        {
          signal: controller.signal,
          serverId,
          approve: (name, args) => new Promise<boolean>(resolve => {
            const cancel = () => resolve(false);
            controller.signal.addEventListener('abort', cancel, { once: true });
            setReview({ name, args, resolve: ok => {
              controller.signal.removeEventListener('abort', cancel);
              setReview(undefined);
              resolve(ok);
            } });
          })
        }
      );
      controller.signal.throwIfAborted();
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: controller.signal.aborted ? 'Stopped. Previously started tools may still finish.' : `⚠️ Error: ${err.message || 'Failed to process request.'}`,
          timestamp: Date.now()
        }
      ]);
    } finally {
      setReview(undefined);
      run.current = null;
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!e.nativeEvent.isComposing && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClear = () => {
    setMessages([]);
    localStorage.removeItem('mcp_studio_chat_history');
  };

  const handleExport = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' +
      encodeURIComponent(JSON.stringify(messages, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', 'mcp-studio-chat-history.json');
    dlAnchor.click();
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const imported = normalizeImportedMessages(JSON.parse(event.target?.result as string));
        if (imported.length === 0) {
          alert('No valid chat messages found in file');
          return;
        }
        setMessages(imported);
      } catch {
        alert('Invalid chat history JSON file');
      }
    };
    reader.readAsText(file);
  };

  const toggleCallExpand = (id: string) => {
    setExpandedCalls((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const providerLabel =
    config.provider === 'mock'
      ? 'Built-in Simulator'
      : config.provider === 'gemini'
      ? `Gemini (${config.model})`
      : config.provider === 'ollama'
      ? `Ollama (${config.model})`
      : config.provider === 'nvidia' ? `NVIDIA (${config.model})`
      : `OpenAI (${config.model})`;

  const composer = useRef<HTMLTextAreaElement>(null);
  const examples = new Map([
    ['math_calculator', { icon: Calculator, title: 'Run a calculation', prompt: 'Calculate 7 multiply 8 using math_calculator' }],
    ['system_monitor', { icon: Cpu, title: 'Inspect the system', prompt: 'What are the host CPU specs and available RAM?' }],
    ['generate_mock_users', { icon: Users, title: 'Generate test data', prompt: 'Generate 4 mock developer user profiles' }],
    ['json_transformer', { icon: Braces, title: 'Format JSON', prompt: 'Prettify this JSON: {"id":1,"status":"ok","count":42}' }]
  ]);
  const suggestions = tools
    .filter(({ name }) => config.provider !== 'mock' || (examples.has(name) && name !== 'json_transformer'))
    .slice(0, 4)
    .map(({ name }) => ({ name, ...(examples.get(name) ?? {
      icon: Wrench, title: 'Explore tool', prompt: 'What inputs does ' + name + ' need?'
    }) }));

  function draft(prompt: string) {
    setInput(value => value ? value + '\n' + prompt : prompt);
    composer.current?.focus();
  }

  return (
    <div className="flex-1 flex flex-col bg-surface-950 overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3 gap-2 flex-wrap border-b border-surface-800 bg-surface-900/40 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-brand-600/15 border border-brand-500/25 flex items-center justify-center">
            <Bot className="h-4 w-4 text-brand-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-100">
                AI Chat Sandbox
              </span>
              <span className="text-xs text-brand-300 truncate max-w-[32vw]" title={providerLabel}>{providerLabel}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Review each tool call before execution
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label
            className="p-2 bg-surface-900 border border-surface-800 hover:border-brand-500/30 text-slate-400 hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
            title="Import chat history JSON"
          >
            <Upload className="h-3.5 w-3.5" />
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>

          <Button
            size="icon"
            variant="ghost"
            onClick={handleExport}
            title="Export chat history as JSON"
            disabled={messages.length === 0}
          >
            <Download className="h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant={showSettings ? 'primary' : 'secondary'}
            onClick={() => setShowSettings(!showSettings)}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>AI Settings</span>
          </Button>

          <Button
            size="icon"
            variant="ghost"
            onClick={handleClear}
            title="Clear chat history"
            className="hover:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Settings */}
      {showSettings && (
        <div className="p-5 bg-surface-900/40 border-b border-surface-800 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-slate-300 font-medium mb-1.5">
                AI Provider
              </label>
              <select
                aria-label="AI Provider" disabled={isLoading}
                value={config.provider}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    provider: e.target.value as AIProvider,
                    apiKey: '',
                    endpoint: e.target.value === 'ollama' ? 'http://localhost:11434/v1' : undefined,
                    model:
                      e.target.value === 'nvidia'
                        ? 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning'
                        : e.target.value === 'gemini'
                        ? 'gemini-2.0-flash'
                        : e.target.value === 'ollama'
                        ? 'llama3.1'
                        : 'gpt-4o-mini'
                  })
                }
                className="w-full bg-surface-900 border border-surface-800 rounded-md px-3 py-2 text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/60"
              >
                <option value="mock">Built-in Simulator (no key)</option>
                <option value="gemini">Google Gemini</option>
                <option value="ollama">Ollama / Local LLM</option>
                <option value="nvidia">NVIDIA API</option>
                <option value="openai">OpenAI / Compatible</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1.5">
                Model Identifier
              </label>
              <input
                type="text"
                aria-label="Model Identifier" value={config.model}
                onChange={(e) => setConfig({ ...config, model: e.target.value })}
                placeholder={config.provider === 'gemini' ? 'gemini-2.0-flash' : 'llama3.1'}
                className="w-full bg-surface-900 border border-surface-800 rounded-md px-3 py-2 text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/60"
              />
            </div>

            {config.provider !== 'mock' && config.provider !== 'ollama' && (
              <div>
                <label className="flex items-center gap-1 text-slate-300 font-medium mb-1.5">
                  <Key className="h-3 w-3 text-brand-400" />
                  <span>API Key (memory only)</span>
                </label>
                <input
                  type="password" aria-label="API Key" autoComplete="off"
                  value={config.apiKey || ''}
                  onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                  placeholder="AIzaSy... or sk-..."
                  className="w-full bg-surface-900 border border-surface-800 rounded-md px-3 py-2 text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/60"
                />
              </div>
            )}

            {config.provider === 'ollama' && (
              <div>
                <label className="block text-slate-300 font-medium mb-1.5">
                  Ollama Base URL
                </label>
                <input
                  type="text"
                  value={config.endpoint || 'http://localhost:11434/v1'}
                  onChange={(e) => setConfig({ ...config, endpoint: e.target.value })}
                  placeholder="http://localhost:11434/v1"
                  className="w-full bg-surface-900 border border-surface-800 rounded-md px-3 py-2 text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/60"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 p-5 overflow-y-auto space-y-5 w-full max-w-4xl mx-auto">
        {messages.length === 0 ? (
          <div className="min-h-full flex flex-col justify-center max-w-2xl mx-auto py-4">
            <div className="flex items-center gap-2 text-brand-300 text-xs font-semibold tracking-wide">
              <Workflow className="h-5 w-5" /> {tools.length} tools available
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-3">What would you like to test?</h2>
            <p className="text-sm text-slate-400 mt-2 mb-6">
              {suggestions.length ? 'Choose a starting point, then edit your message before sending.'
                : tools.length ? 'Choose a model in AI Settings to work with these tools.' : 'Connect a server with tools to see suggested tasks.'}
            </p>
            <div className={cn("grid gap-3", suggestions.length === 3 ? "lg:grid-cols-3" : "sm:grid-cols-2")}>
              {suggestions.map(({ name, title, prompt, icon: Icon }) => (
                <button key={name} onClick={() => draft(prompt)} title={prompt}
                  className="group relative min-w-0 flex flex-col items-start gap-3 p-4 rounded-xl border border-surface-800 bg-surface-900 text-left hover:border-brand-400/50 hover:bg-surface-800 transition-colors">
                  <Icon className="w-5 h-5 shrink-0 text-brand-300" />
                  <span className="min-w-0 w-full">
                    <span className="block text-sm font-medium">{title}</span>
                    <span className="block truncate font-mono text-xs text-slate-400 mt-1">{name}</span>
                  </span>
                  <ArrowUpRight className="absolute top-4 right-4 w-4 h-4 text-slate-400 group-hover:text-brand-300" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div
                key={m.id}
                className={cn(
                  'flex gap-3 max-w-3xl',
                  isUser ? 'ml-auto justify-end' : 'mr-auto justify-start'
                )}
              >
                {!isUser && (
                  <div className="h-8 w-8 rounded-lg bg-brand-600/15 border border-brand-500/25 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="h-4 w-4 text-brand-400" />
                  </div>
                )}

                <div className={cn('space-y-2 max-w-[85%]', isUser ? 'items-end' : 'items-start')}>
                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <div className="space-y-2">
                      {m.toolCalls.map((tc) => {
                        const isExpanded = Boolean(expandedCalls[tc.id]);
                        return (
                          <div
                            key={tc.id}
                            className="bg-surface-900 border border-brand-500/25 rounded-lg overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => toggleCallExpand(tc.id)}
                              className="w-full flex items-center justify-between p-2.5 hover:bg-surface-800/60 text-left transition-colors"
                            >
                              <div className="flex items-center gap-2 text-xs">
                                <Wrench className="h-3.5 w-3.5 text-brand-400" />
                                <span className="font-medium text-slate-300">
                                  Tool call
                                </span>
                                <span className="font-mono text-brand-300 font-semibold bg-brand-600/15 px-2 py-0.5 rounded">
                                  {tc.name}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-[11px] font-mono">
                                {tc.latencyMs !== undefined && (
                                  <span className="text-emerald-400 flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    <span>{tc.latencyMs}ms</span>
                                  </span>
                                )}
                                {tc.status === 'calling' ? (
                                  <span className="text-amber-400 flex items-center gap-1">
                                    <RefreshCw className="h-3 w-3 animate-spin" />
                                    <span>Running</span>
                                  </span>
                                ) : tc.status === 'success' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                                )}
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                )}
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="p-3 border-t border-surface-800 space-y-2 bg-surface-950/60 font-mono text-xs">
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">
                                    Arguments
                                  </div>
                                  <pre className="p-2 bg-surface-900 rounded-md text-slate-300 overflow-x-auto text-[11px]">
                                    {JSON.stringify(tc.args, null, 2)}
                                  </pre>
                                </div>

                                {tc.result && (
                                  <div>
                                    <div className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">
                                      Result
                                    </div>
                                    <pre className="p-2 bg-surface-900 rounded-md text-brand-300 overflow-x-auto text-[11px]">
                                      {JSON.stringify(tc.result, null, 2)}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div
                    className={cn(
                      'rounded-2xl px-4 py-3 text-xs leading-relaxed',
                      isUser
                        ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                        : 'bg-surface-900 border border-surface-800 text-slate-200'
                    )}
                  >
                    <div dir="auto" className="whitespace-pre-wrap break-words text-sm leading-6">{m.content}</div>
                  </div>

                  <div className="text-[10px] text-slate-400 font-mono px-1">
                    {new Date(m.timestamp).toLocaleTimeString()}
                  </div>
                </div>

                {isUser && (
                  <div className="h-8 w-8 rounded-lg bg-surface-800 border border-surface-700 flex items-center justify-center shrink-0 mt-1">
                    <User className="h-4 w-4 text-slate-300" />
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {review && (
        <StudioDialog label="Review tool call" onClose={() => review.resolve(false)}>
          <div className="p-5 rounded-xl border space-y-4 overflow-auto">
            <h2 className="text-sm font-semibold">Run {review.name} on {serverName || 'the active server'}?</h2>
            <p className="text-xs text-slate-300">
              This can change server data. The result is shared with {providerLabel}.
            </p>
            <pre className="overflow-auto max-h-60 text-xs p-3 bg-surface-900 rounded-lg">{JSON.stringify(review.args, null, 2)}</pre>
            <div className="flex gap-2 justify-end">
              <Button data-initial-focus onClick={() => review.resolve(false)}>Decline</Button>
              <Button variant="primary" onClick={() => review.resolve(true)}>Allow once</Button>
            </div>
          </div>
        </StudioDialog>
      )}
      {isLoading && <Button size="sm" className="self-end mr-4" onClick={() => run.current?.abort()}>Stop response</Button>}
      {/* Input */}
      <div className="w-full max-w-4xl mx-auto px-5 pt-2 pb-4 space-y-2">
        <div className="relative">
          <textarea
            ref={composer}
            dir="auto"
            aria-label="Chat message"
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask the AI agent about your tools…"
            className="w-full bg-surface-900 border border-surface-800 rounded-xl px-4 py-2.5 pr-14 text-sm leading-6 text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/60 resize-none"
          />
          <Button
            size="icon"
            variant="primary"
            onClick={() => handleSend()}
            disabled={isLoading || !input.trim()}
            className="absolute right-2.5 bottom-4 h-9 w-9 rounded-lg"
            title="Send message"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span>Enter to send · Shift+Enter for newline</span>
          <span className="flex items-center gap-1">
            <Wrench className="h-3 w-3 text-brand-400" />
            <span>{tools.length} tools available</span>
          </span>
        </div>
      </div>
    </div>
  );
};
