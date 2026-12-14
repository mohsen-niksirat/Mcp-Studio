export type TransportType = 'stdio' | 'sse' | 'streamable-http' | 'mock';

export interface ServerConfig {
  id: string;
  name: string;
  transport: TransportType;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  oauth?: boolean;
  headers?: Record<string, string>;
  isBuiltIn?: boolean;
  source?: 'manual' | 'claude' | 'cursor' | 'antigravity';
  createdAt: number;
}

export type ServerStatusType = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface ServerState {
  config: ServerConfig;
  status: ServerStatusType;
  error?: string;
  serverInfo?: {
    name: string;
    version: string;
    protocolVersion?: string;
  };
  connectedAt?: number;
  lastPingMs?: number;
}

export interface JsonRpcMessageLog {
  serverId?: string;
  sequence?: number;
  source?: 'sdk' | 'mock' | 'stdio';
  id: string;
  timestamp: number;
  direction: 'outgoing' | 'incoming';
  method?: string;
  rpcId?: string | number;
  data: any;
  latencyMs?: number;
  isError?: boolean;
}

export interface ToolInputSchema {
  type: string;
  properties?: Record<string, any>;
  required?: string[];
  [key: string]: any;
}

export interface ToolItem {
  name: string;
  description?: string;
  inputSchema: ToolInputSchema;
}

export interface ResourceItem {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface ResourceTemplateItem {
  uriTemplate: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface PromptArgument {
  name: string;
  description?: string;
  required?: boolean;
}

export interface PromptItem {
  name: string;
  description?: string;
  arguments?: PromptArgument[];
}

export interface BenchmarkStats {
  p50?: number | null;
  p95?: number | null;
  p99?: number | null;
  warmup?: number;
  warmupFailures?: number;
  failures?: number;
  concurrency?: number;
  elapsedMs?: number;
  iterations: number;
  avgLatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  successRate: number;
  results: {
    toolName?: string;
    latencyMs: number;
    success: boolean;
    error?: string;
    timestamp: number;
  }[];
}

export type ActiveTab = 'chat' | 'tools' | 'resources' | 'prompts' | 'collections' | 'traffic' | 'benchmark';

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

export interface ChatToolCall {
  id: string;
  name: string;
  args: Record<string, any>;
  result?: any;
  status: 'calling' | 'success' | 'error';
  latencyMs?: number;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: ChatToolCall[];
  timestamp: number;
}

export type AIProvider = 'mock' | 'gemini' | 'ollama' | 'openai' | 'nvidia';

export interface ChatConfig {
  provider: AIProvider;
  apiKey?: string;
  model: string;
  endpoint?: string;
  systemPrompt?: string;
  temperature?: number;
}
