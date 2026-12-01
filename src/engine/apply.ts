import baseCss from '../themes/base.css?inline';
import focusCss from '../themes/focus.css?inline';
import { safeThemeId, tokensToCss, type Theme } from '../themes/presets';
import { worldCss } from '../worlds/css';

export const STYLE_ID = 'reform-style';
export const THEME_ATTR = 'data-reform-theme';
export const WORLD_ATTR = 'data-reform-world';

export function buildCss(theme: Theme, adapterCss = ''): string {
  return [baseCss, theme.focus ? focusCss : '', tokensToCss(theme), adapterCss, theme.world ? worldCss(theme.world) : '', theme.extraCss ?? '']
    .filter(Boolean)
    .join('\n');
}

/** Sets the theme. Idempotent: reuses the single <style id="reform-style">. */
export function applyTheme(doc: Document, theme: Theme, adapterCss = ''): void {
  let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement('style');
    style.id = STYLE_ID;
    (doc.head ?? doc.documentElement).appendChild(style);
  }
  const css = buildCss(theme, adapterCss);
  if (style.textContent !== css) style.textContent = css;
  const html = doc.documentElement;
  html.setAttribute(THEME_ATTR, safeThemeId(theme.id));
  if (theme.world) html.setAttribute(WORLD_ATTR, theme.world);
  else html.removeAttribute(WORLD_ATTR);
}

export function hasStyle(doc: Document): boolean {
  return !!doc.getElementById(STYLE_ID);
}
