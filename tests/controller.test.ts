// @vitest-environment jsdom
// Uses the AI Rebuild overlay, whose sanitizer (DOMPurify) needs jsdom rather than happy-dom.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { Controller } from '../src/engine/controller';
import type { AiReply } from '../src/messages';
import { getCustomThemes, getSitePrefs, setSitePrefs } from '../src/storage/prefs';
import { setPage, testSiteHtml } from './helpers';

const URL_OK = new URL('https://learn.example.com/lesson/6');

type AiFn = (mode: string, prompt: string, outline: string) => Promise<AiReply>;

function make(ai: AiFn = vi.fn(async (): Promise<AiReply> => ({ ok: false, error: 'offline' }))) {
  return { c: new Controller(document, URL_OK, ai), ai };
}

describe('controller', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    setPage(testSiteHtml());
  });

  it('applies presets, saves per-site prefs and restores exactly', async () => {
    const original = document.documentElement.outerHTML;
    const { c } = make();
    for (const id of ['minimal', 'dark', 'focus', 'big-text', 'sepia', 'focus', 'dark']) {
      expect((await c.applyThemeById(id)).ok).toBe(true);
    }
    expect(document.querySelectorAll('style#reform-style').length).toBe(1);
    expect(document.documentElement.getAttribute('data-reform-theme')).toBe('dark');
    expect(document.querySelector('[data-reform-ui="toc"]')).toBeNull(); // only in focus
    expect((await getSitePrefs('learn.example.com')).themeId).toBe('dark');

    await c.applyThemeById('focus');
    expect(document.querySelector('[data-reform-ui="toc"]')).not.toBeNull();

    const r = await c.restore();
    expect(r.ok).toBe(true);
    expect(document.documentElement.outerHTML).toBe(original);
    expect((await getSitePrefs('learn.example.com')).themeId).toBeNull();
  });

  it('auto-applies the saved theme on init and respects OFF', async () => {
    await setSitePrefs('learn.example.com', { themeId: 'sepia' });
    const { c } = make();
    await c.init();
    expect(document.documentElement.getAttribute('data-reform-theme')).toBe('sepia');
    await c.setEnabled(false);
    expect(document.documentElement.hasAttribute('data-reform-theme')).toBe(false);
    const again = make().c;
    await again.init();
    expect(document.documentElement.hasAttribute('data-reform-theme')).toBe(false);
    expect((await getSitePrefs('other.com')).enabled).toBe(true);
  });

  it('never touches excluded URLs', async () => {
    await setSitePrefs('learn.example.com', { themeId: 'dark' });
    const original = document.documentElement.outerHTML;
    const c = new Controller(document, new URL('https://learn.example.com/assessment/9'), vi.fn());
    await c.init();
    expect(await c.handle({ type: 'APPLY_THEME', themeId: 'dark' })).toMatchObject({ ok: false });
    expect(c.state().excluded).toBe(true);
    expect(document.documentElement.outerHTML).toBe(original);
  });

  it('tears down when an SPA navigates to an excluded URL', async () => {
    const { c } = make();
    await c.applyThemeById('dark');
    await c.onUrlChange('https://learn.example.com/exam/1');
    expect(document.documentElement.hasAttribute('data-reform-theme')).toBe(false);
    expect((await getSitePrefs('learn.example.com')).themeId).toBe('dark'); // pref kept for normal pages
  });

  it('reports state with adapter and stats', () => {
    const s = make().c.state();
    expect(s.adapter).toBe('generic');
    expect(s.stats!.roles.heading).toBeGreaterThan(3);
    expect(s.stats!.roles.code).toBe(2);
  });

  it('AI restyle applies, caches, saves as a theme; errors keep the current theme', async () => {
    const reply = JSON.stringify({ base: 'dark', name: 'Ember', tokens: { accent: '#ff7a00', font: 'Georgia, serif' }, extraCss: 'h2 { color: #ff7a00 }' });
    const ai = vi.fn(async (): Promise<AiReply> => ({ ok: true, text: reply }));
    const { c } = make(ai);
    await c.applyThemeById('minimal');

    const r = await c.aiRestyle('dark with orange accent and serif font');
    expect(r.ok).toBe(true);
    expect(document.documentElement.getAttribute('data-reform-theme')).toBe('ai');
    expect(document.getElementById('reform-style')!.textContent).toContain('html[data-reform-theme="ai"] h2 { color: #ff7a00 !important; }');
    expect(document.querySelector('[data-reform-ref]')).toBeNull();
    const outlineSent = (ai.mock.calls[0] as unknown as [string, string, string])[2];
    expect(outlineSent.length).toBeLessThanOrEqual(4000);

    await c.aiRestyle('dark with orange accent and serif font');
    expect(ai).toHaveBeenCalledTimes(1); // second call served from cache

    const saved = await c.saveAiTheme();
    expect(saved.ok).toBe(true);
    const [custom] = await getCustomThemes();
    expect(custom!.extraCss).toContain(`html[data-reform-theme="${custom!.id}"] h2`);
    expect(document.documentElement.getAttribute('data-reform-theme')).toBe(custom!.id);

    ai.mockResolvedValueOnce({ ok: true, text: 'not json at all' });
    const bad = await c.aiRestyle('something new');
    expect(bad.ok).toBe(false);
    expect(document.documentElement.getAttribute('data-reform-theme')).toBe(custom!.id);
  });

  it('AI rebuild opens an overlay and Back removes it and the refs', async () => {
    const ai = vi.fn(async (_m: string, _p: string, outline: string): Promise<AiReply> => {
      const refs = (JSON.parse(outline) as { ref: string }[]).map((n) => `<div data-ref="${n.ref}"></div>`).join('');
      return { ok: true, text: JSON.stringify({ html: `<section class="card">${refs}</section>`, css: '.card{padding:8px}' }) };
    });
    const { c } = make(ai);
    const original = document.documentElement.outerHTML;
    const r = await c.aiRebuild('card layout with a sidebar table of contents');
    expect(r.ok).toBe(true);
    expect(c.overlay.open).toBe(true);
    c.closeOverlay();
    c.teardown();
    expect(document.documentElement.outerHTML).toBe(original);
  });

  it('works with no network: AI errors are reported, presets still work', async () => {
    const { c } = make();
    const r = await c.aiRestyle('anything');
    expect(r).toMatchObject({ ok: false, error: 'offline' });
    expect((await c.applyThemeById('sepia')).ok).toBe(true);
  });
});
