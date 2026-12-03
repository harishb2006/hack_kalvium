import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { isRestrictedUrl } from '../src/config';
import { siteKey } from '../src/storage/prefs';
import { Controller } from '../src/engine/controller';
import { sendToBackground, type AiReply, type ContentMsg, type CurrentThemeRequest, type FullArticleRequest, type ProgressMsg } from '../src/messages';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  main() {
    const url = new URL(location.href);
    if (isRestrictedUrl(url)) return;

    const controller = new Controller(document, url, (mode, prompt, outline) =>
      sendToBackground<AiReply>({ type: 'AI_REQUEST', mode, prompt, outline }),
    );
    const initialized = controller.init();
    const rendered = document.readyState === 'loading'
      ? new Promise<void>((resolve) => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }))
      : Promise.resolve();
    const ready = Promise.allSettled([initialized, rendered]);

    browser.runtime.onMessage.addListener((msg: unknown) => {
      if ((msg as FullArticleRequest | null)?.reformFullArticle === true) {
        return ready.then(() => controller.handle({ type: 'OPEN_FULL_ARTICLE' }));
      }
      const request = (msg as CurrentThemeRequest | null)?.reformThemeRequest;
      if (request?.type === 'APPLY_THEME' && request.themeId === 'kalvium-notes') {
        return ready.then(() => controller.handle(request));
      }
      const m = msg as ContentMsg | ProgressMsg;
      if (m?.type === 'AI_PROGRESS') {
        if (controller.overlay.open) controller.overlay.status(`Generating… ${m.chars.toLocaleString()} chars`);
        return undefined;
      }
      if (!m?.type) return undefined;
      return ready.then(() => controller.handle(m));
    });

    if (controller.adapter.id === 'kalvium') {
      browser.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && Object.hasOwn(changes, siteKey(controller.host))) {
          void ready.then(() => controller.syncSavedKalviumTheme()).catch(() => {});
        }
      });
    }

    // Single-page apps change the URL without reloading: re-check exclusions.
    let lastHref = location.href;
    const check = () => {
      if (location.href === lastHref) {
        // A shadow root can be attached after the host enters the DOM.
        controller.syncKalviumShadows();
        return;
      }
      lastHref = location.href;
      void controller.onUrlChange(lastHref);
    };
    window.addEventListener('popstate', check);
    setInterval(check, 800);
  },
});
