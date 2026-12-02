import { buildCss } from '../engine/apply';
import type { Theme } from '../themes/presets';
import { kalviumCss, kalviumReadingStyles, kalviumProfileCss, kalviumShadowDarkCss } from '../themes/kalvium';
import { kalviumAdapter } from './kalvium';

export class KalviumShadowStyles {
  private theme: Theme | null = null;
  private css = '';
  private readonly styles = new Map<ShadowRoot, HTMLStyleElement>();

  sync(doc: Document, theme: Theme): void {
    const roots = new Set<ShadowRoot>();
    for (const host of doc.querySelectorAll('.mdx-content, .mdx-content *')) {
      if (host.shadowRoot) roots.add(host.shadowRoot);
    }
    for (const [root, style] of this.styles) {
      if (roots.has(root)) continue;
      style.remove();
      this.styles.delete(root);
    }
    if (!roots.size) return;

    if (this.theme !== theme) {
      this.theme = theme;
      const dark = theme.preferences?.theme === 'dark' || theme.id === 'dark' || theme.base === 'dark';
      const reading = kalviumReadingStyles.get(theme.base ?? theme.id);
      const adapter = dark || reading
        ? { layoutSafeCss: kalviumCss, profileCss: () => theme.preferences
          ? kalviumProfileCss(theme.preferences.highlightImportantContent, theme.preferences.reduceAnimations)
          : '' }
        : kalviumAdapter;
      this.css = buildCss(theme, adapter)
        .replace(/html\[data-reform-theme[^\]]*\] \[data-reform-role="content"\]/g, ':host .prose')
        .replace(/html\[data-reform-theme[^\]]*\]/g, ':host') + (dark ? kalviumShadowDarkCss : reading?.(':host .prose') ?? '');
    }
    for (const root of roots) {
      let style = this.styles.get(root);
      if (!style) {
        style = doc.createElement('style');
        style.setAttribute('data-reform-kalvium-shadow', '');
        this.styles.set(root, style);
      }
      if (style.textContent !== this.css) style.textContent = this.css;
      if (style.parentNode !== root) root.append(style);
    }
  }

  clear(): void {
    for (const style of this.styles.values()) style.remove();
    this.styles.clear();
  }
}
