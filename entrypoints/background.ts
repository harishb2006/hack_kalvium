import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { ARTICLE_SOURCE_LIMIT } from '../src/ai/reader';
import { streamChat } from '../src/ai/client';
import { buildUserMessage, systemPrompt } from '../src/ai/prompts';
import type { AiReply, BackgroundMsg, ProgressMsg } from '../src/messages';
import { INTENT_SYSTEM, parseIntent } from '../src/personalization/intent';
import { PreferencesSchema } from '../src/personalization/preferences';
import { cacheKey, getAiSettings, getCached, setCached } from '../src/storage/prefs';

/** Throttled progress updates to the popup (runtime) and the requesting tab. */
function progressSender(tabId?: number) {
  let last = 0;
  return (chars: number) => {
    const now = Date.now();
    if (now - last < 150) return;
    last = now;
    const msg: ProgressMsg = { type: 'AI_PROGRESS', chars };
    browser.runtime.sendMessage(msg).catch(() => {}); // popup may be closed
    if (tabId !== undefined) browser.tabs.sendMessage(tabId, msg).catch(() => {});
  };
}

async function handle(msg: BackgroundMsg, tabId?: number): Promise<AiReply> {
  const settings = await getAiSettings();
  if (!settings.apiKey) return { ok: false, error: 'No API key yet. Add one in REFORM Settings.' };
  try {
    if (msg.type === 'AI_TEST') {
      const text = await streamChat({
        settings,
        maxTokens: 40,
        messages: [{ role: 'user', content: 'Reply with exactly: REFORM connection OK' }],
      });
      return { ok: true, text: text.trim() };
    }
    if (msg.type === 'AI_INTENT') {
      const prompt = typeof msg.prompt === 'string' ? msg.prompt.trim().slice(0, 500) : '';
      if (!prompt) return { ok: false, error: 'Describe your preferred experience first.' };
      const current = PreferencesSchema.parse(msg.current);
      const content = JSON.stringify({ request: prompt, current });
      const key = cacheKey(`${settings.baseUrl}/${settings.model}`, 'intent-v1', content);
      const cached = await getCached(key);
      if (cached) return { ok: true, text: cached };
      const text = await streamChat({
        settings,
        maxTokens: 500,
        timeoutMs: 12_000,
        messages: [
          { role: 'system', content: INTENT_SYSTEM },
          { role: 'user', content },
        ],
      });
      const validated = JSON.stringify(parseIntent(text));
      await setCached(key, validated);
      return { ok: true, text: validated };
    }
    if (msg.mode === 'reader-article' && (typeof msg.outline !== 'string' || msg.outline.length > ARTICLE_SOURCE_LIMIT)) {
      return { ok: false, error: 'This page is too long to adapt in a single request.' };
    }
    const progress = progressSender(tabId);
    const text = await streamChat({
      settings,
      maxTokens: msg.mode === 'rebuild' ? 8000 : msg.mode === 'reader-article' ? 7000 : 1500,
      messages: [
        { role: 'system', content: systemPrompt(msg.mode) },
        { role: 'user', content: buildUserMessage(msg.mode, msg.prompt, msg.outline) },
      ],
      onDelta: (_chunk, total) => progress(total),
    });
    return { ok: true, text };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((msg: unknown, sender) => {
    const m = msg as BackgroundMsg;
    if (m?.type !== 'AI_REQUEST' && m?.type !== 'AI_INTENT' && m?.type !== 'AI_TEST') return undefined;
    return handle(m, sender.tab?.id);
  });
});
