import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { isRestrictedUrl } from '../src/config';
import { Controller } from '../src/engine/controller';
import { sendToBackground, type AiReply, type ContentMsg, type ProgressMsg } from '../src/messages';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  main() {
    const url = new URL(location.href);
    if (isRestrictedUrl(url)) return;

    const controller = new Controller(document, url, (mode, prompt, outline) =>
      sendToBackground<AiReply>({ type: 'AI_REQUEST', mode, prompt, outline }),
    );
    void controller.init();

    browser.runtime.onMessage.addListener((msg: unknown) => {
      const m = msg as ContentMsg | ProgressMsg;
      if (m.type === 'AI_PROGRESS') {
        if (controller.overlay.open) controller.overlay.status(`Generating… ${m.chars.toLocaleString()} chars`);
        return undefined;
      }
      return controller.handle(m);
    });

    // Single-page apps change the URL without reloading: re-check exclusions.
    let lastHref = location.href;
    const check = () => {
      if (location.href === lastHref) return;
      lastHref = location.href;
      void controller.onUrlChange(lastHref);
    };
    window.addEventListener('popstate', check);
    setInterval(check, 800);
  },
});
