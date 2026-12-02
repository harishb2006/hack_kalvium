import { beforeEach, describe, expect, it } from 'vitest';
import { kalviumAdapter } from '../src/adapters/kalvium';
import { STYLE_ID, THEME_ATTR, applyTheme, buildCss } from '../src/engine/apply';
import { markEl } from '../src/engine/marker';
import { restoreAll } from '../src/engine/restore';
import baseCss from '../src/themes/base.css?inline';
import focusCss from '../src/themes/focus.css?inline';
import { PRESETS, getPreset, safeThemeId, tokensToCss } from '../src/themes/presets';
import { ARTICLE_FIXTURE, setPage } from './helpers';

/** Every selector in a stylesheet must start with html[data-reform-theme...] (hard rule 3). */
function unscopedSelectors(css: string): string[] {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const bad: string[] = [];
  for (const m of noComments.matchAll(/([^{}]+)\{/g)) {
    const prelude = (m[1] ?? '').trim();
    if (!prelude || prelude.startsWith('@')) continue;
    let depth = 0;
    let start = 0;
    const selectors = [];
    for (const token of prelude.matchAll(/[(),]/g)) {
      if (token[0] === '(') depth++;
      else if (token[0] === ')') depth--;
      else if (depth === 0) {
        selectors.push(prelude.slice(start, token.index));
        start = token.index + 1;
      }
    }
    selectors.push(prelude.slice(start));
    for (const selector of selectors) {
      if (!selector.trim().startsWith('html[data-reform-theme')) bad.push(selector.trim());
    }
  }
  return bad;
}

describe('presets', () => {
  it('has the five presets', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['minimal', 'dark', 'focus', 'big-text', 'sepia']);
  });

  it('tokensToCss emits scoped variables', () => {
    const css = tokensToCss(getPreset('dark')!);
    expect(css.startsWith('html[data-reform-theme="dark"] {')).toBe(true);
    expect(css).toContain('--r-bg:#0f1115;');
    expect(css).toContain('--r-code-bg:#11141a;');
    expect(css).toContain('--r-line:1.7;');
  });

  it('base.css and focus.css only contain scoped selectors', () => {
    expect(unscopedSelectors(baseCss)).toEqual([]);
    expect(unscopedSelectors(focusCss)).toEqual([]);
    for (const p of PRESETS) expect(unscopedSelectors(buildCss(p))).toEqual([]);
  });

  it('never changes display/position of interactive elements in base.css', () => {
    const rules = baseCss.replace(/\/\*[\s\S]*?\*\//g, '').split('}');
    for (const rule of rules) {
      const [sel, body = ''] = rule.split('{');
      if (sel?.includes('interactive')) expect(body).not.toMatch(/\b(display|position)\s*:/);
    }
  });

  it('scopes Kalvium reading controls without applying the structural theme', () => {
    for (const preset of PRESETS) {
      const css = buildCss({ ...preset, extraCss: 'article { display: none }' }, kalviumAdapter);
      expect(unscopedSelectors(css)).toEqual([]);
      expect(css).toContain(':focus-visible');
      expect(css).toContain('[data-reform-role="content"]');
      expect(css).toContain('font-size: var(--r-size)');
      expect(css).toContain('max-inline-size: min(100%, var(--r-width))');
      if (preset.id !== 'dark') expect(css).not.toMatch(/\b(?:iframe|h1|h2|h3)\b|text-decoration/);
      expect(css).not.toMatch(/(?:^|[;{])\s*(?:display|position|(?:min-|max-)?width|margin[\w-]*)\s*:/);
    }
  });

  it('safeThemeId keeps ids safe for attribute selectors', () => {
    expect(safeThemeId('My "Theme"]{x}')).toBe('my--theme---x-');
  });
});

describe('apply + restore', () => {
  beforeEach(() => setPage(ARTICLE_FIXTURE));

  it('applying twice keeps exactly one style element', () => {
    applyTheme(document, getPreset('minimal')!);
    applyTheme(document, getPreset('dark')!);
    applyTheme(document, getPreset('dark')!);
    expect(document.querySelectorAll(`#${STYLE_ID}`).length).toBe(1);
    expect(document.documentElement.getAttribute(THEME_ATTR)).toBe('dark');
  });

  it('switching themes 20 times leaves no leftovers', () => {
    for (let i = 0; i < 20; i++) applyTheme(document, PRESETS[i % PRESETS.length]!);
    expect(document.querySelectorAll('style').length).toBe(1);
  });

  it('restore returns the DOM to its exact original markup', () => {
    const original = document.documentElement.outerHTML;
    applyTheme(document, getPreset('sepia')!);
    markEl(document.querySelector('h1')!, 'heading');
    document.querySelector('p')!.setAttribute('data-reform-ref', 'r1');
    const ui = document.createElement('div');
    ui.setAttribute('data-reform-ui', 'toc');
    document.body.append(ui);
    restoreAll(document);
    expect(document.documentElement.outerHTML).toBe(original);
  });
});
