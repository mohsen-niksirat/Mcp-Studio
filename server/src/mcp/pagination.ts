export const catalogs = {
  'tools/list': 'tools',
  'prompts/list': 'prompts',
  'resources/list': 'resources',
  'resources/templates/list': 'resourceTemplates'
} as const;

export type Catalog = keyof typeof catalogs;
export type PageParams = { cursor?: string };

export async function collectPages<T>(
  method: Catalog,
  fetchPage: (params: PageParams) => Promise<unknown>,
  isCurrent: () => boolean
): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let params: PageParams = {};
  for (let index = 0; index < 100; index++) {
    if (!isCurrent()) throw new Error('Connection changed during ' + method);
    let result: unknown;
    try {
      result = await fetchPage(params);
    } catch (err) {
      // Legacy servers may implement only one of the resource methods.
      if (index === 0 && method.startsWith('resources/') && isCurrent()
          && (err as { code?: number })?.code === -32601) return [];
      throw err;
    }
    if (!isCurrent()) throw new Error('Connection changed during ' + method);
    const page = result as Record<string, unknown>;
    const batch = page?.[catalogs[method]];
    if (!Array.isArray(batch)) throw new Error('Invalid page for ' + method);
    if (items.length + batch.length > 10000) throw new Error(method + ' exceeded 10000 items');
    for (const item of batch) items.push(item);
    const cursor = page.nextCursor;
    if (cursor == null) return items;
    if (typeof cursor !== 'string') throw new Error('Invalid cursor for ' + method);
    if (seen.has(cursor)) throw new Error('Repeated cursor for ' + method);
    seen.add(cursor);
    params = { cursor };
  }
  throw new Error(method + ' exceeded 100 pages');
}
