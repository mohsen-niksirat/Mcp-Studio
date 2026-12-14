import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/primitives';

type Remote = { type: 'streamable-http' | 'sse'; url: string };
interface Entry { name: string; description: string; version: string; remotes?: Remote[] }

function supported(remote: Remote) {
  try {
    const url = new URL(remote.url);
    return ['sse', 'streamable-http'].includes(remote.type) && url.protocol === 'https:' &&
      !url.username && !url.password && !/[{}]/.test(remote.url);
  } catch { return false; }
}

export function Registry({ choose }: { choose: (name: string, remote: Remote) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Entry[]>([]);
  const [status, setStatus] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function search() {
    active.current?.abort();
    const request = new AbortController();
    active.current = request;
    setStatus('Searching…');
    setResults([]);
    const params = new URLSearchParams({ search: query.trim(), limit: '20', version: 'latest' });
    try {
      const response = await fetch('https://registry.modelcontextprotocol.io/v0.1/servers?' + params,
        { credentials: 'omit', referrerPolicy: 'no-referrer', signal: request.signal });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (request.signal.aborted) return;
      const entries = data.servers.map((item: { server: Entry }) => item.server)
        .filter((entry: Entry) => typeof entry?.name === 'string');
      setResults(entries);
      setStatus(entries.length ? 'Showing ' + entries.length + ' results' : 'No matching servers');
    } catch {
      if (!request.signal.aborted) setStatus('Registry unavailable. Try again.');
    }
  }
  return <div className="space-y-3 text-xs">
    <p>Search the public MCP Registry. Review each publisher and endpoint before connecting.</p>
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void search(); }}>
      <input aria-label="Registry query" placeholder="Search server names" value={query}
        onChange={e => setQuery(e.target.value)} className="flex-1 min-w-0 rounded border border-surface-700 bg-surface-900 px-3" />
      <Button type="submit" disabled={!query.trim()}>Search registry</Button>
    </form>
    <div role="status">{status}</div>
    {results.map((entry, index) => {
      const remotes = Array.isArray(entry.remotes) ? entry.remotes.filter(supported) : [];
      return <article key={index} className="rounded-lg border border-surface-700 p-3 space-y-2 break-words">
        <strong>{entry.name}</strong> {String(entry.version || '')}
        <p className="text-slate-300">{String(entry.description || '')}</p>
        {remotes.length ? remotes.map(remote => <div key={remote.url} className="space-y-1">
          <code className="block break-all">{remote.url}</code>
          <Button size="sm" onClick={() => choose(entry.name, remote)}>Review {remote.type}</Button>
        </div>) : <p>No supported HTTPS endpoint. Packages are not installed automatically.</p>}
      </article>;
    })}
  </div>;
}
