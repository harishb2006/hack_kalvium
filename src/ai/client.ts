import { LIMITS } from '../config';
import type { AiSettings } from '../storage/prefs';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type StreamOptions = {
  settings: AiSettings;
  messages: ChatMessage[];
  onDelta?: (chunk: string, total: number) => void;
  maxTokens?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

/**
 * Incremental SSE parser for OpenAI-compatible streams.
 * Feed raw text; returns content deltas found in complete `data:` lines.
 */
export class SseParser {
  private buffer = '';
  done = false;

  push(chunk: string): string[] {
    this.buffer += chunk;
    const lines = this.buffer.split(/\r?\n/);
    this.buffer = lines.pop() ?? '';
    const out: string[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (data === '[DONE]') {
        this.done = true;
        continue;
      }
      try {
        const json = JSON.parse(data);
        if (json.error) throw new Error(json.error.message ?? 'Provider error');
        const delta = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content;
        if (typeof delta === 'string' && delta) out.push(delta);
      } catch (e) {
        if (e instanceof SyntaxError) continue; // keep-alive or partial noise
        throw e;
      }
    }
    return out;
  }
}

function endpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
}

async function errorFrom(res: Response): Promise<Error> {
  if (res.status === 429) {
    return new Error('The AI provider’s rate limit or quota was reached. Check your project’s limits and try again later.');
  }
  let detail = '';
  try {
    const body = await res.text();
    try {
      const json = JSON.parse(body);
      detail = json.error?.message ?? json.message ?? body;
    } catch {
      detail = body;
    }
  } catch {
    /* ignore */
  }
  const hint = res.status === 401 ? ' Check your API key in Settings.' : res.status === 404 ? ' Check the base URL and model.' : '';
  return new Error(`Provider returned ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}.${hint}`);
}

/** Streams a chat completion and resolves with the full text. Runs in the background script only. */
export async function streamChat(opts: StreamOptions): Promise<string> {
  const { settings, messages, onDelta } = opts;
  if (!settings.apiKey) throw new Error('No API key. Add one in REFORM Settings.');
  const doFetch = opts.fetchImpl ?? fetch;
  const ctrl = new AbortController();
  // Idle timeout: aborts if nothing arrives for timeoutMs (reset on every chunk).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? LIMITS.aiTimeoutMs);
  };
  arm();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${settings.apiKey}`,
  };
  if (/api\.anthropic\.com/.test(settings.baseUrl)) headers['anthropic-dangerous-direct-browser-access'] = 'true';

  try {
    const res = await doFetch(endpoint(settings.baseUrl), {
      method: 'POST',
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model: settings.model,
        messages,
        stream: true,
        temperature: 0.4,
        max_tokens: opts.maxTokens ?? 4096,
      }),
    });
    if (!res.ok) throw await errorFrom(res);
    if (!res.body) throw new Error('Provider returned an empty response.');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      arm();
      for (const delta of parser.push(decoder.decode(value, { stream: true }))) {
        text += delta;
        onDelta?.(delta, text.length);
      }
      if (parser.done) break;
    }
    for (const delta of parser.push('\n')) text += delta;
    if (!text.trim()) throw new Error('The AI returned no text.');
    return text;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      throw new Error(`The AI took longer than ${Math.round((opts.timeoutMs ?? LIMITS.aiTimeoutMs) / 1000)} s. Try again or use a faster model.`);
    }
    if (e instanceof TypeError) throw new Error(`Couldn't reach ${settings.baseUrl}. Check the URL, your connection, and that REFORM has permission for this host.`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
