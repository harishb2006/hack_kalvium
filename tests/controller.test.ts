// @vitest-environment jsdom
// Uses the AI Rebuild overlay, whose sanitizer (DOMPurify) needs jsdom rather than happy-dom.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { Controller } from '../src/engine/controller';
import type { AiReply } from '../src/messages';
import { defaultPreferences } from '../src/personalization/preferences';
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

  it('preserves Kalvium dashboard and lesson controls across themes and navigation', async () => {
    setPage(`
      <main><section id="dashboard"><h1>Livebooks</h1>
        <article><p>${'Dashboard card description. '.repeat(30)}</p></article>
      </section></main>
    `);
    const c = new Controller(document, new URL('https://kalvium.community/livebooks'), vi.fn());
    await c.applyThemeById('sepia');
    expect(c.state().adapter).toBe('kalvium');
    expect(c.root).toBeNull();
    expect(document.getElementById('reform-style')!.textContent).not.toContain('max-width: var(--r-width)');

    const main = document.querySelector('main')!;
    main.innerHTML = '<article><h1>Lesson</h1><p>Read both answers.</p><blockquote><p>A sample answer.</p></blockquote><button>Choose answer</button><iframe title="Lesson activity"></iframe></article>';
    const original = main.innerHTML;
    const answer = main.querySelector('button')!;
    const clicked = vi.fn();
    answer.addEventListener('click', clicked);
    await c.onUrlChange('https://kalvium.community/livebooks/lesson/1');
    expect(c.root).toBe(main.querySelector('article'));
    await c.applyThemeById('focus');
    expect(document.getElementById('reform-style')!.textContent).toContain('line-height: var(--r-line)');
    expect(document.querySelector('[data-reform-ui="toc"]')).toBeNull();
    expect(c.root?.getAttribute('data-reform-role')).toBe('content');
    expect(main.querySelector('button')).toBe(answer);
    answer.click();
    expect(clicked).toHaveBeenCalledOnce();
    await c.onUrlChange('https://kalvium.community/assessment/1');
    expect(document.getElementById('reform-style')).toBeNull();
    expect(main.innerHTML).toBe(original);
    await c.onUrlChange('https://kalvium.community/livebooks/lesson/1');
    expect(document.documentElement.getAttribute('data-reform-theme')).toBe('focus');
    await c.restore();
    expect(document.getElementById('reform-style')).toBeNull();
    expect(main.innerHTML).toBe(original);
  });

  it('styles the shared Livebooks route when a lesson uses nested blocks', async () => {
    const url = new URL('https://app.kalvium.community/livebooks/2493/68c0ea48-9305-4e48-ae07-7490c97c79b2/lessons');
    setPage(`<header><h1>Kalvium</h1></header><main>
      <div id="lesson"><h1>Reading between the lines</h1><section>
        <h2>Introduction</h2><p>A long opening paragraph introduces the subject of this reading exercise.</p>
        <table><tr><td>Said</td><td>What the speaker meant</td></tr></table>
      </section><section><h2>Worked example</h2>
        <div id="plain-prose">A second paragraph explains the reasoning with an example from the lesson.</div>
        <form><label>Write your answer <textarea></textarea></label><button>Check answer</button></form>
      </section></div></main>`);
    const original = document.documentElement.outerHTML;
    const controller = new Controller(document, url, vi.fn());
    for (const mode of ['study', 'focus', 'research'] as const) {
      expect(await controller.handle({ type: 'SELECT_PROFILE', mode })).toMatchObject({ ok: true });
      expect(controller.root?.id).toBe('lesson');
      expect(document.documentElement.dataset.reformTheme).toBe(`experience-${mode}`);
      expect(document.getElementById('reform-style')?.textContent).toContain('html[data-reform-theme^="experience-"]');
      expect(document.getElementById('plain-prose')?.hasAttribute('data-reform-kalvium-prose')).toBe(true);
      expect(document.querySelector('form')?.hasAttribute('data-reform-role')).toBe(false);
    }
    await controller.handle({ type: 'APPLY_THEME', themeId: 'dark' });
    expect(document.getElementById('reform-style')?.textContent).toContain('background-color: var(--r-bg) !important');
    await controller.handle({ type: 'APPLY_PREFERENCES', preferences: { ...defaultPreferences('study'), theme: 'dark' } });
    expect(document.getElementById('reform-style')?.textContent).toContain('background-color: var(--r-surface) !important');
    await controller.restore();
    expect(document.documentElement.outerHTML).toBe(original);
  });

  it('styles a Kalvium MDX shadow root and restores only the injected stylesheet', async () => {
    const url = new URL('https://app.kalvium.community/livebooks/2493/lesson/lessons');
    setPage('<main class="mdx-content"><div id="lesson-host"></div></main>');
    const root = document.getElementById('lesson-host')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<style id="reform-style">p { color: red }</style><div class="prose"><h1>Lesson</h1><p>Lesson text</p></div>';
    const original = root.innerHTML;
    const controller = new Controller(document, url, vi.fn());
    expect(await controller.handle({ type: 'APPLY_THEME', themeId: 'dark' })).toMatchObject({ ok: true });
    const style = root.querySelector('[data-reform-kalvium-shadow]');
    expect(style?.textContent).toContain(':host .prose');
    expect(style?.textContent).toContain('--r-bg:#0f1115');
    expect(style?.textContent).not.toContain('html[data-reform-theme');
    expect(await controller.handle({ type: 'SELECT_PROFILE', mode: 'study' })).toMatchObject({ ok: true });
    expect(root.querySelectorAll('[data-reform-kalvium-shadow]')).toHaveLength(1);
    await controller.restore();
    expect(root.innerHTML).toBe(original);
  });

  it('applies the Notes palette inside Kalvium lessons and saves it for the site', async () => {
    const url = new URL('https://app.kalvium.community/livebooks/2496/lesson/lessons');
    setPage('<div class="mdx-content"><div id="host"></div></div>');
    const shadow = document.getElementById('host')!.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div class="prose"><h1>Lesson</h1><p>Text</p><button>Check answer</button></div>';
    const controller = new Controller(document, url, vi.fn());
    expect(await controller.handle({ type: 'APPLY_THEME', themeId: 'kalvium-notes' })).toMatchObject({ ok: true });
    expect(shadow.querySelector('style')?.textContent).toContain('--r-bg:#fcfbf8');
    expect(shadow.querySelector('style')?.textContent).toContain('box-shadow: none !important');
    expect((await getSitePrefs(url.hostname)).themeId).toBe('kalvium-notes');
    await controller.handle({ type: 'APPLY_THEME', themeId: 'kalvium-paper' });
    expect(shadow.querySelector('style')?.textContent).toContain('--r-bg:#f5f2e9');
    expect(shadow.querySelector('style')?.textContent).toContain('Georgia, Cambria, serif');
    await controller.restore();
    expect(shadow.querySelector('style')).toBeNull();
  });

  it('shares one saved theme across different Kalvium Livebooks pages', async () => {
    const first = new URL('https://app.kalvium.community/livebooks/2493/68c0ea48-9305-4e48-ae07-7490c97c79b2/lessons');
    const second = new URL('https://app.kalvium.community/livebooks/2496/39d22608-8905-43d7-85c9-ad6cd4fbcbff/lessons');
    function unit() {
      setPage('<main class="mdx-content"><div id="lesson-host"></div></main>');
      const shadow = document.getElementById('lesson-host')!.attachShadow({ mode: 'open' });
      shadow.innerHTML = '<div class="prose"><p>Lesson text</p></div>';
      return shadow;
    }

    const firstUnit = unit();
    const firstPage = new Controller(document, first, vi.fn());
    await firstPage.handle({ type: 'APPLY_THEME', themeId: 'dark' });
    expect(firstUnit.querySelector('[data-reform-kalvium-shadow]')).not.toBeNull();
    firstPage.teardown();

    const secondUnit = unit();
    const secondPage = new Controller(document, second, vi.fn());
    await secondPage.init();
    expect(secondPage.theme?.id).toBe('dark');
    expect(secondUnit.querySelector('style')?.textContent).toContain('--r-bg:#0f1115');
    await setSitePrefs(first.hostname, { themeId: 'sepia' });
    await secondPage.syncSavedKalviumTheme();
    expect(secondPage.theme?.id).toBe('sepia');
    expect(secondUnit.querySelectorAll('[data-reform-kalvium-shadow]')).toHaveLength(1);
    await secondPage.restore();
    expect(secondUnit.querySelector('[data-reform-kalvium-shadow]')).toBeNull();
  });

  it('opens the full text locally and preserves readable structure', async () => {
    setPage(`<article><h1>Original title</h1>
      <p style="background:red">The first paragraph.</p><h2>Examples</h2>
      <ul><li>One example</li><li>Another example</li></ul>
      <pre><code>const value = 42;</code></pre>
      <figure><img src="https://example.com/figure.png" alt="Original figure"><figcaption>Original caption</figcaption></figure>
      <a href="javascript:alert(1)">Example link</a>
      <form><textarea>PRIVATE_FORM</textarea></form><p>The final paragraph.</p></article>`);
    const original = document.documentElement.outerHTML;
    const ai = vi.fn();
    const controller = new Controller(document, URL_OK, ai);
    expect(await controller.handle({ type: 'OPEN_FULL_ARTICLE' })).toMatchObject({ ok: true });
    expect(ai).not.toHaveBeenCalled();
    const article = document.querySelector('[data-reform-ui="article-view"]')?.shadowRoot?.querySelector('article');
    expect(article?.querySelector('h1')?.textContent).toBe('Original title');
    expect(article?.querySelectorAll('li')).toHaveLength(2);
    expect(article?.querySelector('code')?.textContent).toBe('const value = 42;');
    expect(article?.querySelector('img')?.alt).toBe('Original figure');
    expect(article?.querySelector('a')?.hasAttribute('href')).toBe(false);
    expect(article?.querySelector('[style]')).toBeNull();
    expect(article?.textContent).toContain('The final paragraph.');
    expect(article?.textContent).not.toContain('PRIVATE_FORM');
    await controller.restore();
    expect(document.documentElement.outerHTML).toBe(original);
  });

  it('includes the whole reading area when theming picked only the opening section', async () => {
    setPage(`<main><div><h1>Article title</h1>
      <p>${'Most of the article is in this opening paragraph. '.repeat(30)}</p></div>
      <section><h2>Final section</h2><p>The remainder of the article.</p></section></main>`);
    const ai = vi.fn();
    const controller = new Controller(document, URL_OK, ai);
    expect(await controller.handle({ type: 'OPEN_FULL_ARTICLE' })).toMatchObject({ ok: true });
    const article = document.querySelector('[data-reform-ui="article-view"]')?.shadowRoot;
    expect(article?.textContent).toContain('The remainder of the article.');
    expect(ai).not.toHaveBeenCalled();
    await controller.restore();
  });

  it('generates a full-page article only after consent and reopens the saved copy', async () => {
    setPage(`<main><h1>Reading fixture</h1>
      <p>${'The article provides readable content and context for a summary. '.repeat(10)}
        <span hidden>PRIVATE_HIDDEN</span><button>PRIVATE_BUTTON</button></p>
      <form><textarea>PRIVATE_FORM</textarea></form>
      <p>The second paragraph remains on the original page.</p></main>`);
    const original = document.documentElement.outerHTML;
    const ai = vi.fn(async (): Promise<AiReply> => ({
      ok: true,
      text: JSON.stringify({
        title: 'The reading fixture',
        intro: '<img src="https://example.com/pixel">Plain text only.',
        sections: [{ heading: 'The main idea', paragraphs: ['A shorter version of the original text.'] }],
      }),
    }));
    const controller = new Controller(document, URL_OK, ai);
    expect(await controller.handle({ type: 'APPLY_THEME', themeId: 'minimal-reader' })).toMatchObject({ ok: true });
    expect(ai).not.toHaveBeenCalled();
    expect(await controller.handle({ type: 'OPEN_ARTICLE' })).toMatchObject({ ok: false, needsConsent: true });
    expect(ai).not.toHaveBeenCalled();
    expect(await controller.handle({ type: 'OPEN_ARTICLE', generate: true })).toMatchObject({ ok: true });
    const [mode, prompt, source] = (ai.mock.calls[0] as unknown as [string, string, string]);
    expect(mode).toBe('reader-article');
    expect(prompt).toBe('');
    expect(source).toContain('The second paragraph');
    expect(source).not.toContain('PRIVATE_');
    const summary = document.querySelector('[data-reform-ui="article-view"]')?.shadowRoot;
    expect(summary?.textContent).toContain('<img src=');
    expect(summary?.querySelector('img')).toBeNull();
    await controller.restore();
    expect(document.documentElement.outerHTML).toBe(original);
    const reopened = new Controller(document, URL_OK, ai);
    expect(await reopened.handle({ type: 'OPEN_ARTICLE' })).toMatchObject({ ok: true });
    expect(ai).toHaveBeenCalledTimes(1);
    await reopened.restore();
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

describe('reading profile workflow', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    setPage(testSiteHtml());
  });

  it('saves per-profile settings, restores the original, and resets a saved profile', async () => {
    const c = make().c;
    const original = document.documentElement.outerHTML;
    await c.handle({ type: 'SELECT_PROFILE', mode: 'study' });
    const study = c.state().preferences!;
    await c.handle({ type: 'APPLY_PREFERENCES', preferences: { ...study, fontSize: 24 }, save: true });
    await c.handle({ type: 'SELECT_PROFILE', mode: 'research' });
    expect(c.state().preferences?.mode).toBe('research');
    await c.handle({ type: 'SELECT_PROFILE', mode: 'study' });
    expect(c.state().preferences?.fontSize).toBe(24);
    c.teardown();

    const reloaded = make().c;
    await reloaded.init();
    expect(reloaded.state().preferences?.fontSize).toBe(24);
    await reloaded.handle({ type: 'RESET_PROFILE', mode: 'study' });
    expect(reloaded.state().preferences?.fontSize).toBe(study.fontSize);
    await reloaded.handle({ type: 'RESTORE' });
    expect(await reloaded.handle({ type: 'GET_STATE' })).toMatchObject({ theme: null, preferences: null });
    expect(document.documentElement.outerHTML).toBe(original);
  });

  it('sends only the user request and preferences, then falls back for unsafe AI output', async () => {
    const current = defaultPreferences('study');
    const intent = vi.fn(async () => ({
      ok: true,
      text: JSON.stringify({ ...defaultPreferences('research'), theme: 'dark' }),
    }));
    const c = new Controller(document, URL_OK, vi.fn(), intent);
    const prompt = 'Dark research layout';
    expect(await c.handle({ type: 'PERSONALIZE', prompt, current })).toMatchObject({ ok: true, source: 'ai' });
    expect(intent).toHaveBeenCalledExactlyOnceWith(prompt, current);
    expect(c.state().preferences).toMatchObject({ mode: 'research', theme: 'dark' });

    intent.mockResolvedValueOnce({ ok: true, text: JSON.stringify({ ...current, extraCss: '* { display: none }' }) });
    expect(await c.handle({ type: 'PERSONALIZE', prompt: 'Remove distractions', current }))
      .toMatchObject({ ok: true, source: 'local' });
    expect(c.state().preferences?.mode).toBe('focus');
    c.teardown();
  });

  it('skips the provider when no reading area is available', async () => {
    setPage('<main><form><label>Search <input></label></form></main>');
    const intent = vi.fn();
    const c = new Controller(document, URL_OK, vi.fn(), intent);
    expect(await c.handle({ type: 'PERSONALIZE', prompt: 'Study mode', current: defaultPreferences('study') }))
      .toMatchObject({ ok: false, error: expect.stringContaining('reading area') });
    expect(intent).not.toHaveBeenCalled();
    expect(document.getElementById('reform-style')).toBeNull();
  });

  it('does not apply a late AI result after restore', async () => {
    const current = defaultPreferences('study');
    let reply!: (value: AiReply) => void;
    const pending = new Promise<AiReply>((resolve) => { reply = resolve; });
    const c = new Controller(document, URL_OK, vi.fn(), () => pending);
    const request = c.handle({ type: 'PERSONALIZE', prompt: 'Use research mode', current });
    await c.restore();
    reply({ ok: true, text: JSON.stringify(defaultPreferences('research')) });
    expect(await request).toMatchObject({ ok: false });
    expect(document.getElementById('reform-style')).toBeNull();
  });
});
