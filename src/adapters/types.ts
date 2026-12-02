import type { Theme } from '../themes/presets';

export interface Adapter {
  id: string;
  matches(url: URL): boolean;
  /** Returns null when the adapter isn't confident (then only page colours/fonts apply). */
  findContentRoot(doc: Document, url?: URL): Element | null;
  /** Add data-reform-role attributes inside (and including) `scope`. Idempotent. */
  mark(scope: Element): void;
  /** Mark page chrome (nav/aside) outside the content root. Idempotent. */
  markPage?(doc: Document): void;
  /** Site-specific tweaks; must be scoped under html[data-reform-theme]. */
  extraCss?: string;
  /** Replaces the structural theme on apps that manage their own layout. */
  layoutSafeCss?: string;
  profileCss?(theme: Theme): string;
  /**
   * Stop marking "frame" ancestors at the closest ancestor matching this selector
   * (inclusive). Used for app-like sites (split panes, editors) where theming the
   * whole layout would break the UI.
   */
  frameBoundary?: string;
}
