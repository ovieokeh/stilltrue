export async function readLimitedBody(
  message: Request | Response,
  maxBytes: number,
  oversized: Error,
  signal: AbortSignal,
): Promise<string> {
  const reader = message.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    signal.throwIfAborted();
    if (Number(message.headers.get('content-length')) > maxBytes) throw oversized;
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) throw oversized;
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    cancel();
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

export const contentType = (request: Request) => request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();

export class InvalidBody extends Error {
  constructor(readonly status: number) {
    super(status === 413 ? 'The request is too large.' : status === 415 ? 'Unsupported request content type.' : 'The request body is invalid.');
  }
}

export async function requestText(request: Request, maxBytes: number, types: readonly string[]) {
  const type = contentType(request);
  if (!type || !types.includes(type)) throw new InvalidBody(415);
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    return await readLimitedBody(request, maxBytes, new InvalidBody(413), signal);
  } catch (error) {
    if (error instanceof InvalidBody) throw error;
    throw new InvalidBody(400);
  }
}

export async function requestJson(request: Request, maxBytes: number): Promise<unknown> {
  const text = await requestText(request, maxBytes, ['application/json']);
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidBody(400);
  }
}
