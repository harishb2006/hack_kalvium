import readerCss from '../themes/reader.css?inline';
import baseCss from '../themes/base.css?inline';
import focusCss from '../themes/focus.css?inline';
import { MINIMAL_READER, safeThemeId, tokensToCss, type Theme } from '../themes/presets';
import { worldCss } from '../worlds/css';
import { buildExperienceCss } from '../personalization/css';
import type { Adapter } from '../adapters/types';

export const STYLE_ID = 'reform-style';
export const THEME_ATTR = 'data-reform-theme';
export const WORLD_ATTR = 'data-reform-world';

type ThemeAdapter = Pick<Adapter, 'extraCss' | 'layoutSafeCss' | 'profileCss'>;

export function buildCss(theme: Theme, adapter: ThemeAdapter = {}): string {
  if (adapter.layoutSafeCss) {
    const profileCss = adapter.profileCss?.(theme);
    return [tokensToCss(theme), adapter.layoutSafeCss, profileCss].filter(Boolean).join('\n');
  }
  if (theme.preferences) return [tokensToCss(theme), buildExperienceCss(theme)].join('\n');
  return [baseCss, theme.id === MINIMAL_READER.id ? readerCss : '', theme.focus ? focusCss : '', tokensToCss(theme), adapter.extraCss, theme.world ? worldCss(theme.world) : '', theme.extraCss ?? '']
    .filter(Boolean)
    .join('\n');
}

/** Sets the theme. Idempotent: reuses the single <style id="reform-style">. */
export function applyTheme(doc: Document, theme: Theme, adapter?: ThemeAdapter): void {
  let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement('style');
    style.id = STYLE_ID;
    (doc.head ?? doc.documentElement).appendChild(style);
  }
  const css = buildCss(theme, adapter);
  if (style.textContent !== css) style.textContent = css;
  const html = doc.documentElement;
  html.setAttribute(THEME_ATTR, safeThemeId(theme.id));
  if (theme.world) html.setAttribute(WORLD_ATTR, theme.world);
  else html.removeAttribute(WORLD_ATTR);
}

export function hasStyle(doc: Document): boolean {
  return !!doc.getElementById(STYLE_ID);
}
