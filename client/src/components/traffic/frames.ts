import type { JsonRpcMessageLog as Frame } from '../../types';

export function counterpart(frames: Frame[], selected: Frame | null) {
  if (selected?.rpcId == null) return;
  const matches = frames.filter(frame =>
    frame.serverId === selected.serverId && frame.source === selected.source &&
    frame.rpcId != null && String(frame.rpcId) === String(selected.rpcId) &&
    frame.method === selected.method && frame.direction !== selected.direction);
  return matches.length === 1 ? matches[0] : undefined;
}

export function reviewDraft(frame: Frame | undefined, serverId: string | undefined, tools: string[]) {
  if (!serverId || frame?.serverId !== serverId || frame.direction !== 'outgoing' ||
      frame.method !== 'tools/call') return;
  const params = frame.source === 'mock' ? frame.data : frame.data?.params;
  if (!params || !tools.includes(params.name)) return;
  const args = params.arguments ?? {};
  if (typeof args !== 'object' || Array.isArray(args) || JSON.stringify(args).includes('********')) return;
  return { name: params.name as string, args };
}

export function gaps(frames: Frame[]) {
  let last: number | undefined;
  let missing = 0;
  for (const frame of frames) {
    if (frame.sequence == null) continue;
    if (last != null) missing += Math.max(0, frame.sequence - last - 1);
    last = frame.sequence;
  }
  return missing;
}
