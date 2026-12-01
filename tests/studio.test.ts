// @vitest-environment jsdom
// Controller tests here open the studio alongside the (DOMPurify-based) overlay code, so use jsdom.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { Controller } from '../src/engine/controller';
import { Studio } from '../src/engine/studio';
import { getCustomThemes, getSitePrefs } from '../src/storage/prefs';
import { contrastGrade, contrastRatio, toHex6 } from '../src/themes/contrast';
import { getPreset, rescopeExtraCss } from '../src/themes/presets';
import { setPage, testSiteHtml } from './helpers';

const shadow = () => document.querySelector('[data-reform-ui="studio"]')?.shadowRoot ?? null;
const attr = () => document.documentElement.getAttribute('data-reform-theme');
const css = () => document.getElementById('reform-style')?.textContent ?? '';

describe('contrast', () => {
  it('computes WCAG ratios and grades', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastGrade(contrastRatio('#e6e8ee', '#0f1115'))).toBe('AAA');
    expect(contrastGrade(3.2)).toBe('AA large');
    expect(contrastGrade(2)).toBe('Low');
  });

  it('normalises hex colours for <input type=color>', () => {
    expect(toHex6('#AbC')).toBe('#aabbcc');
    expect(toHex6('#11223344')).toBe('#112233');
    expect(toHex6('red')).toBeNull();
  });

  it('rescopes extraCss to a new theme id', () => {
    expect(rescopeExtraCss('html[data-reform-theme="ai"] h1 { color: #f00; }', 'ai', 'custom-1')).toBe(
      'html[data-reform-theme="custom-1"] h1 { color: #f00; }',
    );
  });
});

describe('Studio', () => {
  beforeEach(() => setPage('<main><p>hello</p></main>'));

  it('previews valid changes and rejects invalid ones', () => {
    const onChange = vi.fn();
    const studio = new Studio();
    studio.show({ doc: document, theme: getPreset('dark')!, canUpdate: false, onChange, onSave: vi.fn(), onCancel: vi.fn() });
    expect(shadow()).toBeTruthy();

    expect(studio.set('accent', '#ff7a00')).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ tokens: expect.objectContaining({ accent: '#ff7a00' }) }));
    expect(studio.set('size', '40px')).toBe(false);
    expect(studio.set('font', 'x; } body { background: url(evil)')).toBe(false);
    expect(studio.set('accent', 'javascript:alert(1)')).toBe(false);
    expect(studio.draft!.tokens.size).toBe('17px');
    studio.close();
  });

  it('drives tokens from its own controls and shows contrast', () => {
    const onChange = vi.fn();
    const studio = new Studio();
    studio.show({ doc: document, theme: getPreset('minimal')!, canUpdate: false, onChange, onSave: vi.fn(), onCancel: vi.fn() });
    const root = shadow()!;
    const size = root.querySelector('input[aria-label="Text size"]') as HTMLInputElement;
    size.value = '21';
    size.dispatchEvent(new Event('input'));
    expect(studio.draft!.tokens.size).toBe('21px');
    const bg = root.querySelector('input[aria-label="Background"]') as HTMLInputElement;
    bg.value = '#000000';
    bg.dispatchEvent(new Event('input'));
    expect(studio.draft!.tokens.bg).toBe('#000000');
    expect(root.querySelector('.contrast')!.textContent).toMatch(/Text \d+(\.\d)?:1/);
    const font = root.querySelector('select[aria-label="Text font"]') as HTMLSelectElement;
    font.selectedIndex = 3;
    font.dispatchEvent(new Event('change'));
    expect(studio.draft!.tokens.font).toContain('serif');
    studio.close();
  });

  it('loads a preset as a new starting point and keeps keystrokes away from the page', () => {
    const pageKeys = vi.fn();
    document.addEventListener('keydown', pageKeys);
    const studio = new Studio();
    const onCancel = vi.fn();
    studio.show({ doc: document, theme: getPreset('dark')!, canUpdate: false, onChange: vi.fn(), onSave: vi.fn(), onCancel });
    studio.loadPreset('sepia');
    expect(studio.draft!.tokens.bg).toBe(getPreset('sepia')!.tokens.bg);
    const input = shadow()!.querySelector('select')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, composed: true }));
    expect(pageKeys).not.toHaveBeenCalled();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    expect(onCancel).toHaveBeenCalled();
    expect(studio.open).toBe(false);
    document.removeEventListener('keydown', pageKeys);
  });
});

describe('Studio via controller', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    setPage(testSiteHtml());
  });

  const make = () => new Controller(document, new URL('https://learn.example.com/lesson/6'), vi.fn());

  it('previews live, saves a new custom theme and remembers it for the site', async () => {
    const c = make();
    expect(c.openStudio().ok).toBe(true);
    expect(attr()).toBe('minimal');
    c.studio.set('accent', '#ff00aa');
    expect(css()).toContain('--r-accent:#ff00aa;');
    (shadow()!.querySelector('input[aria-label="Theme name"]') as HTMLInputElement).value = 'Pink';
    await c.studio.save('new');
    const [saved] = await getCustomThemes();
    expect(saved).toMatchObject({ name: 'Pink', base: 'minimal' });
    expect(saved!.tokens.accent).toBe('#ff00aa');
    expect(attr()).toBe(saved!.id);
    expect((await getSitePrefs('learn.example.com')).themeId).toBe(saved!.id);
    expect(shadow()).toBeNull();
  });

  it('updates an existing custom theme in place', async () => {
    const c = make();
    c.openStudio();
    await c.studio.save('new');
    const [first] = await getCustomThemes();
    c.openStudio(); // now starting from the custom theme
    c.studio.set('size', '20px');
    await c.studio.save('update');
    const all = await getCustomThemes();
    expect(all).toHaveLength(1);
    expect(all[0]!.id).toBe(first!.id);
    expect(all[0]!.tokens.size).toBe('20px');
  });

  it('cancel restores the previous theme, or removes everything when there was none', async () => {
    const original = document.documentElement.outerHTML;
    const c = make();
    c.openStudio();
    c.studio.set('bg', '#123456');
    c.studio.cancel();
    expect(document.documentElement.outerHTML).toBe(original);

    await c.applyThemeById('sepia');
    c.openStudio();
    c.studio.set('bg', '#123456');
    c.studio.cancel();
    expect(attr()).toBe('sepia');
    expect(css()).toContain(`--r-bg:${getPreset('sepia')!.tokens.bg};`);
  });

  it('restore closes the studio', async () => {
    const c = make();
    c.openStudio();
    await c.restore();
    expect(shadow()).toBeNull();
    expect(c.state().studioOpen).toBe(false);
  });
});
