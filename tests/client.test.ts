import { describe, expect, it, vi } from 'vitest';
import { SseParser, streamChat } from '../src/ai/client';

const settings = { baseUrl: 'https://api.example.com/v1/', apiKey: 'k', model: 'm' };

function sseResponse(chunks: string[], status = 200): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(ctrl) {
      chunks.forEach((c) => ctrl.enqueue(enc.encode(c)));
      ctrl.close();
    },
  });
  return new Response(body, { status });
}

const delta = (s: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: s } }] })}\n\n`;

describe('SseParser', () => {
  it('handles lines split across chunks and [DONE]', () => {
    const p = new SseParser();
    const line = delta('Hello');
    expect(p.push(line.slice(0, 10))).toEqual([]);
    expect(p.push(line.slice(10) + ': keep-alive\n' + delta(' world'))).toEqual(['Hello', ' world']);
    p.push('data: [DONE]\n');
    expect(p.done).toBe(true);
  });

  it('throws provider errors sent in-stream', () => {
    expect(() => new SseParser().push('data: {"error":{"message":"quota"}}\n')).toThrow('quota');
  });
});

describe('streamChat', () => {
  it('streams text, reports progress and posts the right request', async () => {
    const fetchImpl = vi.fn(async () => sseResponse([delta('{"a":'), delta('1}'), 'data: [DONE]\n\n']));
    const progress: number[] = [];
    const text = await streamChat({
      settings,
      messages: [{ role: 'user', content: 'hi' }],
      onDelta: (_c, total) => progress.push(total),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe('{"a":1}');
    expect(progress).toEqual([5, 7]);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer k');
    expect(JSON.parse(init.body as string)).toMatchObject({ model: 'm', stream: true });
  });

  it('turns HTTP errors into readable messages', async () => {
    const fetchImpl = async () => new Response('{"error":{"message":"bad key"}}', { status: 401 });
    await expect(streamChat({ settings, messages: [], fetchImpl })).rejects.toThrow(/401: bad key.*API key/);
  });

  it('fails without a key and on timeout', async () => {
    await expect(streamChat({ settings: { ...settings, apiKey: '' }, messages: [] })).rejects.toThrow(/No API key/);
    const hanging = (_u: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError'))));
    await expect(streamChat({ settings, messages: [], timeoutMs: 20, fetchImpl: hanging as typeof fetch })).rejects.toThrow(/longer than/);
  });
});
