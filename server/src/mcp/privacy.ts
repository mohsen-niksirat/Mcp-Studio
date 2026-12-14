import { randomUUID } from 'node:crypto';
import type { ServerConfig } from '../types.js';
import type { DetectedConfig } from './config-importer.js';

const mask = '********';

function hidden(record?: Record<string, string>) {
  return record && Object.fromEntries(Object.keys(record).map(key => [key, mask]));
}

export function publicConfig(config: ServerConfig): ServerConfig {
  let url = config.url;
  if (url) {
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
      if (parsed.username || parsed.password || parsed.search || parsed.hash) {
        url = parsed.origin + parsed.pathname + (parsed.search ? '?redacted' : '');
      }
    } catch {
      url = undefined;
    }
  }
  return { ...config, args: config.args?.map(() => mask), url, headers: hidden(config.headers), env: hidden(config.env) };
}

// Keep original values server-side. Never combine a preview's credentials
// with an endpoint or command supplied by the browser.
export class ImportPreviews {
  private records = new Map<string, { config: ServerConfig; expires: number }>();

  preview(groups: DetectedConfig[], now = Date.now()): DetectedConfig[] {
    for (const [id, record] of this.records) {
      if (record.expires <= now) this.records.delete(id);
    }
    const count = groups.reduce((total, group) => total + group.servers.length, 0);
    if (count > 2000) throw new Error('Too many servers to preview');
    while (this.records.size + count > 2000) {
      this.records.delete(this.records.keys().next().value!);
    }
    return groups.map(group => ({
      ...group,
      servers: group.servers.map(config => {
        const id = 'preview-' + randomUUID();
        this.records.set(id, { config, expires: now + 300000 });
        return { ...publicConfig(config), id };
      })
    }));
  }

  resolve(input: unknown, now = Date.now()): unknown {
    const id = (input as { id?: unknown })?.id;
    if (typeof id !== 'string' || !id.startsWith('preview-')) return input;
    const record = this.records.get(id);
    if (!record || record.expires <= now) {
      this.records.delete(id);
      throw new Error('Import preview expired. Detect servers again.');
    }
    return record.config;
  }

  consume(id: string) {
    this.records.delete(id);
  }
}

const sensitive = /^(authorization|proxyauthorization|cookie|setcookie|password|passwd|secret|token|accesstoken|refreshtoken|idtoken|apikey|xapikey|clientsecret|codeverifier|privatekey|headers|env)$/i;

// Only inspect JSON data. Leave operational RPC arguments and results intact.
export function publicTrace(value: unknown, depth = 0): unknown {
  if (depth > 40) return mask;
  if (Array.isArray(value)) return value.map(item => publicTrace(item, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key, sensitive.test(key.replace(/[-_ ]/g, '')) ? mask : publicTrace(item, depth + 1)
    ]));
  }
  if (typeof value === 'string') {
    return value.replace(/\bBearer\s+[^\s"',;]+/gi, 'Bearer ' + mask)
      .replace(/([?&](?:access_token|api_key|token|key|code)=)[^&#\s]*/gi, '$1' + mask);
  }
  return value;
}
