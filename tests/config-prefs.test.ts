import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { LIMITS, isExcludedUrl, isRestrictedUrl } from '../src/config';
import {
  cacheKey, deleteCustomTheme, getCached, getCustomThemes, getSitePrefs, hash, renameCustomTheme, resolveTheme,
  saveCustomTheme, setCached, setSitePrefs,
} from '../src/storage/prefs';
import { getPreset } from '../src/themes/presets';

describe('config', () => {
  it('excludes assessment/exam/test paths but not lookalikes', () => {
    for (const p of ['/assessment/1', '/assessments', '/exam/final', '/course/test/3', '/quiz-submit?id=1', '/proctored/x']) {
      expect(isExcludedUrl(new URL(`https://kalvium.community${p}`)), p).toBe(true);
    }
    for (const p of ['/lesson/attestation', '/testimonials', '/test-site/index.html', '/latest/']) {
      expect(isExcludedUrl(new URL(`https://example.com${p}`)), p).toBe(false);
    }
  });

  it('detects restricted pages', () => {
    expect(isRestrictedUrl(new URL('about:addons'))).toBe(true);
    expect(isRestrictedUrl(new URL('https://addons.mozilla.org/en-US/firefox/'))).toBe(true);
    expect(isRestrictedUrl(new URL('https://en.wikipedia.org/'))).toBe(false);
  });
});

describe('prefs', () => {
  beforeEach(() => fakeBrowser.reset());

  it('stores per-site prefs independently', async () => {
    expect(await getSitePrefs('a.com')).toEqual({ enabled: true, themeId: null });
    await setSitePrefs('a.com', { themeId: 'dark' });
    await setSitePrefs('b.com', { enabled: false });
    expect(await getSitePrefs('a.com')).toEqual({ enabled: true, themeId: 'dark' });
    expect(await getSitePrefs('b.com')).toEqual({ enabled: false, themeId: null });
  });

  it('saves, renames, resolves and deletes custom themes', async () => {
    const saved = await saveCustomTheme({ name: 'Mine', tokens: getPreset('dark')!.tokens });
    expect(saved.id).toMatch(/^custom-/);
    await renameCustomTheme(saved.id, 'Renamed');
    expect((await resolveTheme(saved.id))?.name).toBe('Renamed');
    expect((await resolveTheme('sepia'))?.name).toBe('Sepia');
    await deleteCustomTheme(saved.id);
    expect(await getCustomThemes()).toEqual([]);
  });

  it('caches AI results for 24 h', async () => {
    const key = cacheKey('https://x.com/a', 'restyle', 'Dark please');
    expect(key).toBe(cacheKey('https://x.com/a', 'restyle', '  dark please '));
    expect(key).not.toBe(cacheKey('https://x.com/a', 'rebuild', 'Dark please'));
    await setCached(key, '{"base":"dark"}', 1000);
    expect(await getCached(key, 1000 + LIMITS.cacheTtlMs - 1)).toBe('{"base":"dark"}');
    expect(await getCached(key, 1000 + LIMITS.cacheTtlMs + 1)).toBeNull();
    expect(await getCached(key, 1000)).toBeNull(); // expired entry was removed
  });

  it('hash is stable', () => {
    expect(hash('abc')).toBe(hash('abc'));
    expect(hash('abc')).not.toBe(hash('abd'));
    expect(hash('')).toMatch(/^[0-9a-f]{8}$/);
  });
});
