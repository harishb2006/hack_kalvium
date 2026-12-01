import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { streamChat } from '../src/ai/client';
import { buildUserMessage, systemPrompt } from '../src/ai/prompts';
import type { AiReply, BackgroundMsg, ProgressMsg } from '../src/messages';
import { getAiSettings } from '../src/storage/prefs';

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
    const progress = progressSender(tabId);
    const text = await streamChat({
      settings,
      maxTokens: msg.mode === 'rebuild' ? 8000 : 1500,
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
    if (m.type !== 'AI_REQUEST' && m.type !== 'AI_TEST') return undefined;
    return handle(m, sender.tab?.id);
  });
});
