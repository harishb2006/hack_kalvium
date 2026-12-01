import { describe, expect, it } from 'vitest';
import { parseJsonLoose, parseRebuild, restyleToTheme } from '../src/ai/schema';
import { scopeCss, scopeSelector } from '../src/ai/scoper';
import { getPreset } from '../src/themes/presets';

const AI = 'html[data-reform-theme="ai"]';
const restyle = (css: string, maxChars = 4000) => scopeCss(css, { scope: AI, maxChars, important: true, cosmeticOnly: true });

describe('scoper', () => {
  it('prefixes every selector', () => {
    expect(restyle('h1, [data-reform-role=heading] { color: #f00 }')).toBe(
      `${AI} h1, ${AI} [data-reform-role=heading] { color: #f00 !important; }`,
    );
  });

  it('maps html/:root/body onto the scope', () => {
    expect(scopeSelector(':root', AI)).toBe(AI);
    expect(scopeSelector('html .x', AI)).toBe(`${AI} .x`);
    expect(scopeSelector('body', AI)).toBe(`${AI} body`);
    expect(scopeSelector('body', ':host')).toBe(':host');
    expect(scopeSelector('html > .card', ':host')).toBe(':host .card');
    expect(scopeSelector('.card', ':host')).toBe(':host .card');
  });

  it('strips url(), @import, @font-face, expression and javascript:', () => {
    const out = restyle(`
      @import url("https://evil.example/x.css");
      @import "https://evil.example/y.css";
      @font-face { font-family: X; src: url(https://evil.example/f.woff); }
      p { background: url(https://evil.example/track.png); color: #123456; }
      a { background-image: URL( 'x' ); width: expression(alert(1)); }
      div { color: red; behavior: url(x.htc); -moz-binding: url(x.xml#b); }
      li { background: \\75 rl(https://evil.example); }
      .x { background: image-set("a.png" 1x); }
    `);
    expect(out).not.toMatch(/url|@import|font-face|expression|javascript|binding|behavior|evil|image-set|\\/i);
    expect(out).toContain(`${AI} p { color: #123456 !important; }`);
    expect(out).toContain(`${AI} div { color: red !important; }`);
  });

  it('cosmetic mode drops layout and visibility properties', () => {
    const out = restyle('button { display: none; position: absolute; visibility: hidden; opacity: 0; color: #fff; }');
    expect(out).toBe(`${AI} button { color: #fff !important; }`);
  });

  it('keeps @media but drops other at-rules and unscopable selectors', () => {
    const out = restyle(`
      @media (max-width: 600px) { h1 { font-size: 20px } }
      @supports (display: grid) { h1 { color: red } }
      @keyframes spin { from { opacity: 0 } }
      :host { color: red }
      h2 { color: blue }`);
    expect(out).toContain(`@media (max-width: 600px) { ${AI} h1 { font-size: 20px !important; } }`);
    expect(out).toContain(`${AI} h2 { color: blue !important; }`);
    expect(out).not.toMatch(/supports|keyframes|:host/);
  });

  it('caps output size on whole rules', () => {
    const css = Array.from({ length: 200 }, (_, i) => `.c${i} { color: #000 }`).join('\n');
    const out = restyle(css, 500);
    expect(out.length).toBeLessThanOrEqual(500);
    expect(out.trim().endsWith('}')).toBe(true);
  });

  it('survives garbage input', () => {
    expect(restyle('}}}{{{ not css <script>alert(1)</script>')).toBe('');
    expect(restyle('p { color: red')).toBe('');
  });
});

describe('schema', () => {
  it('parses JSON wrapped in prose and fences', () => {
    expect(parseJsonLoose('Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => parseJsonLoose('no json here')).toThrow();
  });

  it('builds an ai theme on top of the base preset', () => {
    const { theme, summary, rejected } = restyleToTheme(
      JSON.stringify({
        base: 'dark',
        name: 'Warm dark',
        tokens: { accent: '#ff7a59', size: '18px', font: 'Georgia, serif', line: 1.6 },
        extraCss: '[data-reform-role=heading] { letter-spacing: -0.01em; }',
        summary: 'Dark theme with a warm accent.',
      }),
    );
    expect(theme.id).toBe('ai');
    expect(theme.name).toBe('Warm dark');
    expect(theme.tokens.bg).toBe(getPreset('dark')!.tokens.bg);
    expect(theme.tokens.accent).toBe('#ff7a59');
    expect(theme.tokens.size).toBe('18px');
    expect(theme.tokens.line).toBe(1.6);
    expect(theme.extraCss).toContain(`${AI} [data-reform-role=heading]`);
    expect(summary).toBe('Dark theme with a warm accent.');
    expect(rejected).toEqual([]);
  });

  it('falls back to the base preset for invalid fields', () => {
    const { theme, rejected } = restyleToTheme(
      JSON.stringify({
        base: 'neon',
        tokens: {
          bg: 'red', accent: '#12', size: '40px', line: 5, width: '20ch',
          font: 'x; } body { background: url(evil)', radius: '8px', unknown: 1,
        },
      }),
    );
    const minimal = getPreset('minimal')!.tokens;
    expect(theme.base).toBe('minimal');
    expect(theme.tokens).toEqual({ ...minimal, radius: '8px' });
    expect(rejected.sort()).toEqual(['accent', 'bg', 'font', 'line', 'size', 'unknown', 'width'].sort());
  });

  it('strips markup from names and summaries', () => {
    const { theme } = restyleToTheme('{"name":"<img src=x onerror=alert(1)>Nice","summary":"<b>hi</b>"}');
    expect(theme.name).not.toMatch(/[<>]/);
  });

  it('validates rebuild output', () => {
    expect(parseRebuild('{"html":"<div data-ref=\\"r1\\"></div>","css":"div{}"}').html).toContain('data-ref');
    expect(() => parseRebuild('{"css":"x"}')).toThrow();
  });
});
