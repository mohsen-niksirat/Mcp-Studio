import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../ui/primitives';

const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

export function AppPreview({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (!open) return;
    let initialized = false;
    function receive(event: MessageEvent) {
      const source = frame.current?.contentWindow;
      if (!source || event.source !== source || event.origin !== 'null') return;
      const msg = event.data;
      if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string') return;
      if (msg.method === 'ui/notifications/initialized' && initialized) setReady(true);
      if (!['string', 'number'].includes(typeof msg.id)) return;
      const base = { jsonrpc: '2.0', id: msg.id };
      if (msg.method === 'ui/initialize') {
        initialized = true;
        source.postMessage({ ...base, result: {
          protocolVersion: '2026-01-26', hostInfo: { name: 'MCP Studio', version: '2.0.0' },
          hostCapabilities: {}, hostContext: { theme: 'dark', displayMode: 'inline' }
        } }, '*');
      } else {
        source.postMessage({ ...base, error: { code: -32601, message: 'Preview capability unavailable' } }, '*');
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [open]);
  if (html.length > 1000000) return <p>Resource too large for interactive preview.</p>;
  return <section className="space-y-2 text-xs">
    <p>Preview runs inline scripts in an isolated frame. No Studio tools or host actions are granted.</p>
    <Button size="sm" onClick={() => { setReady(false); setOpen(!open); }}>
      {open ? 'Close preview' : 'Run isolated preview'}
    </Button>
    {open && <>
      <span role="status" className="ml-3">{ready ? 'App initialized' : 'Waiting for app initialization'}</span>
      <iframe ref={frame} title="MCP App preview" className="w-full h-80 rounded border border-surface-700"
        sandbox="allow-scripts" referrerPolicy="no-referrer"
        srcDoc={'<meta http-equiv="Content-Security-Policy" content="' + policy + '">' + html} />
    </>}
  </section>;
}
