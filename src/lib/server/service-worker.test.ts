import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const origin = 'https://stilltrue.example.test';
const script = readFileSync(resolve('public/sw.js'), 'utf8');

interface WorkerEvent {
  request?: Request;
  waitUntil?: (result: Promise<unknown>) => void;
  respondWith?: (result: Promise<Response>) => void;
}

function createWorker() {
  const listeners = new Map<string, (event: WorkerEvent) => void>();
  const storage = new Map([
    ['stilltrue-pages-v1', new Map([[`${origin}/api/backup`, new Response('synthetic old snapshot')]])],
    ['stilltrue-assets-v1', new Map<string, Response>()],
    ['other-app', new Map<string, Response>()],
  ]);
  const requests: RequestInit[] = [];
  let fetchPage = () => new Response('public map shell');

  runInNewContext(script, {
    Request,
    URL,
    self: {
      location: { origin },
      addEventListener: (name: string, listener: (event: WorkerEvent) => void) => listeners.set(name, listener),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      keys: async () => [...storage.keys()],
      delete: async (name: string) => storage.delete(name),
      open: async (name: string) => {
        const entries = storage.get(name) ?? new Map<string, Response>();
        storage.set(name, entries);
        return {
          match: async (request: Request | string) => entries.get(typeof request === 'string' ? origin + request : request.url)?.clone(),
          put: async (request: Request, response: Response) => entries.set(request.url, response),
        };
      },
    },
    fetch: async (_request: Request, options: RequestInit) => {
      requests.push(options);
      return fetchPage();
    },
  });

  return {
    storage,
    requests,
    setFetchPage: (next: () => Response) => { fetchPage = next; },
    lifecycle: (name: 'install' | 'activate') => new Promise((resolve) => listeners.get(name)!({ waitUntil: resolve })),
    navigate(path: string, headers?: HeadersInit) {
      const request = new Request(origin + path, { headers });
      Object.defineProperty(request, 'mode', { value: 'navigate' });
      let result: Promise<Response> | undefined;
      listeners.get('fetch')!({ request, respondWith: (value) => { result = value; } });
      return result;
    },
  };
}

test('the worker clears old StillTrue caches and keeps the public map shell available offline', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  await worker.lifecycle('activate');
  assert.equal(worker.storage.has('stilltrue-pages-v1'), false);
  assert.equal(worker.storage.has('stilltrue-assets-v1'), false);
  assert.equal(worker.storage.has('other-app'), true);
  assert.equal(worker.requests[0].credentials, 'omit');

  worker.setFetchPage(() => { throw new Error('offline'); });
  assert.equal(await (await worker.navigate('/map'))?.text(), 'public map shell');
  assert.equal(await (await worker.navigate('/map?example'))?.text(), 'public map shell');
});

test('the worker skips private navigations and honors private response directives on public paths', async () => {
  const worker = createWorker();
  for (const path of ['/api/backup', '/api/sync', '/connect', '/connect/allow', '/nudges/off?u=example', '/map?extra=example']) {
    assert.equal(worker.navigate(path), undefined, path);
  }
  assert.equal(worker.navigate('/map', { authorization: 'Bearer example' }), undefined);
  assert.equal(worker.requests.length, 0);

  for (const directive of ['private', 'max-age=60, no-store']) {
    worker.setFetchPage(() => new Response('private fixture', { headers: { 'Cache-Control': directive } }));
    const response = await worker.navigate('/map');
    assert.equal(response?.status, 200);
    assert.equal(worker.storage.get('stilltrue-pages-v2')?.size, 0);
  }
});
