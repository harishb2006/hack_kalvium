import { pickAdapter } from '../adapters';
import { markFrame } from '../adapters/generic';
import type { Adapter } from '../adapters/types';
import { extractOutline } from '../ai/extractor';
import { Overlay } from '../ai/overlay';
import { parseRebuild, restyleToTheme } from '../ai/schema';
import { LIMITS, isExcludedUrl } from '../config';
import type { AiMode, AiReply, ContentMsg, PageState, Result } from '../messages';
import {
  cacheKey, getCached, getSitePrefs, resolveTheme, saveCustomTheme, setCached, setSitePrefs,
} from '../storage/prefs';
import { getPreset, isPreset, rescopeExtraCss, safeThemeId, type Theme } from '../themes/presets';
import { Studio } from './studio';
import { WorldRuntime } from '../worlds/runtime';
import { analyze } from './analyzer';
import { applyTheme, hasStyle } from './apply';
import { clearRefs, markEl } from './marker';
import { PageObserver } from './observer';
import { restoreAll } from './restore';
import { Toc } from './toc';

export type AiCall = (mode: AiMode, prompt: string, outline: string) => Promise<AiReply>;

export class Controller {
  adapter: Adapter;
  root: Element | null = null;
  theme: Theme | null = null;
  aiTheme: Theme | null = null;
  enabled = true;
  excluded: boolean;
  private marked = false;
  private observer: PageObserver;
  private toc = new Toc();
  readonly overlay = new Overlay();
  readonly studio = new Studio();
  readonly worlds = new WorldRuntime();
  private url: URL;

  constructor(
    private doc: Document,
    url: URL,
    private ai: AiCall,
  ) {
    this.url = url;
    this.adapter = pickAdapter(url);
    this.excluded = isExcludedUrl(url);
    this.observer = new PageObserver(doc, (added) => this.onAdded(added));
  }

  get host(): string {
    return this.url.hostname || this.url.protocol.replace(':', '');
  }

  async init(): Promise<void> {
    if (this.excluded) return;
    const prefs = await getSitePrefs(this.host);
    this.enabled = prefs.enabled;
    if (!this.enabled || !prefs.themeId) return;
    const theme = await resolveTheme(prefs.themeId);
    if (theme && !this.excluded) this.setTheme(theme);
  }

  private whenReady(fn: () => void): void {
    if (this.doc.readyState === 'loading') this.doc.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  /** Finds the content root and adds role markers. Safe to call repeatedly. */
  ensureMarked(): void {
    if (this.marked || !this.doc.body) return;
    this.root = this.adapter.findContentRoot(this.doc);
    if (this.root) {
      markEl(this.root, 'content');
      markFrame(this.root, this.adapter.frameBoundary);
      this.adapter.mark(this.root);
    }
    this.adapter.markPage?.(this.doc);
    this.marked = true;
  }

  setTheme(theme: Theme): number {
    const t0 = performance.now();
    this.theme = theme;
    applyTheme(this.doc, theme, this.adapter.extraCss);
    this.whenReady(() => {
      if (this.theme !== theme) return;
      this.ensureMarked();
      this.observer.start();
      if (!theme.focus) this.toc.destroy();
      else if (this.root && !this.toc.mounted) this.toc.mount(this.doc, this.root);
      this.worlds.sync(this.doc, this.url, theme.world, this.adapter.id);
    });
    return performance.now() - t0;
  }

  private onAdded(added: Element[]): void {
    if (!this.theme) return;
    if (!hasStyle(this.doc)) applyTheme(this.doc, this.theme, this.adapter.extraCss);
    // SPAs (e.g. LeetCode switching problems) replace the content: find it again.
    if (!this.root || !this.root.isConnected) {
      this.root = null;
      this.marked = false;
      this.ensureMarked();
      if (this.theme.focus && this.root) this.toc.mount(this.doc, this.root);
    } else {
      for (const el of added) if (this.root.contains(el)) this.adapter.mark(el);
      this.adapter.markPage?.(this.doc);
    }
    if (this.theme.focus && this.root && !this.toc.mounted) this.toc.mount(this.doc, this.root);
    this.worlds.onAdded(added);
  }

  /** Removes everything REFORM added, without touching saved prefs. */
  teardown(): void {
    this.observer.stop();
    this.toc.destroy();
    this.overlay.close();
    this.studio.close();
    this.worlds.stop();
    restoreAll(this.doc);
    this.theme = null;
    this.root = null;
    this.marked = false;
  }

  /** SPA navigation: re-check exclusions whenever the URL changes. */
  async onUrlChange(href: string): Promise<void> {
    const next = new URL(href);
    if (next.href === this.url.href) return;
    this.url = next;
    const wasExcluded = this.excluded;
    this.excluded = isExcludedUrl(next);
    if (this.excluded) return this.teardown();
    this.adapter = pickAdapter(next);
    if (wasExcluded) return this.init();
    this.marked = false;
    this.root = null;
    if (this.theme) this.setTheme(this.theme);
  }

  state(): PageState {
    if (!this.excluded) this.ensureMarked();
    const win = this.doc.defaultView;
    return {
      host: this.host,
      excluded: this.excluded,
      enabled: this.enabled,
      theme: this.theme?.id ?? null,
      adapter: this.excluded ? 'excluded' : this.root ? this.adapter.id : 'none',
      aiActive: this.theme?.id === 'ai',
      aiName: this.aiTheme?.name ?? null,
      overlayOpen: this.overlay.open,
      studioOpen: this.studio.open,
      stats: !this.excluded && win && this.doc.body ? analyze(this.doc, win) : null,
    };
  }

  async applyThemeById(id: string): Promise<Result> {
    const theme = id === 'ai' ? this.aiTheme : await resolveTheme(id);
    if (!theme) return { ok: false, error: `Unknown theme "${id}".` };
    this.overlay.close();
    const ms = this.setTheme(theme);
    this.enabled = true;
    if (id !== 'ai') await setSitePrefs(this.host, { enabled: true, themeId: id });
    return { ok: true, ms };
  }

  async restore(): Promise<Result> {
    const t0 = performance.now();
    this.teardown();
    await setSitePrefs(this.host, { themeId: null });
    return { ok: true, ms: performance.now() - t0 };
  }

  async setEnabled(enabled: boolean): Promise<Result> {
    this.enabled = enabled;
    const prefs = await setSitePrefs(this.host, { enabled });
    if (!enabled) this.teardown();
    else if (prefs.themeId) {
      const theme = await resolveTheme(prefs.themeId);
      if (theme) this.setTheme(theme);
    }
    return { ok: true };
  }

  private cacheUrl(): string {
    return `${this.url.origin}${this.url.pathname}`;
  }

  private async generate(mode: AiMode, prompt: string, outline: string, skipCache = false): Promise<string> {
    const key = cacheKey(this.cacheUrl(), mode, prompt);
    const cached = skipCache ? null : await getCached(key);
    if (cached) return cached;
    const reply = await this.ai(mode, prompt, outline);
    if (!reply.ok || !reply.text) throw new Error(reply.error ?? 'The AI request failed.');
    return reply.text;
  }

  private async remember(mode: AiMode, prompt: string, text: string): Promise<void> {
    await setCached(cacheKey(this.cacheUrl(), mode, prompt), text);
  }

  private contentScope(): Element {
    this.ensureMarked();
    return this.root ?? this.doc.body;
  }

  async aiRestyle(prompt: string, skipCache = false): Promise<Result & { summary?: string }> {
    if (this.excluded) return { ok: false, error: 'REFORM is off on assessment pages.' };
    try {
      const outline = extractOutline(this.contentScope(), LIMITS.restyleOutlineChars).json;
      clearRefs(this.doc); // restyle doesn't need refs on the page
      const text = await this.generate('restyle', prompt, outline, skipCache);
      const { theme, summary } = restyleToTheme(text); // throws on bad output → current theme kept
      await this.remember('restyle', prompt, text);
      this.aiTheme = theme;
      this.overlay.close();
      const ms = this.setTheme(theme);
      this.enabled = true;
      return { ok: true, ms, summary };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }

  async aiRebuild(prompt: string, skipCache = false): Promise<Result> {
    if (this.excluded) return { ok: false, error: 'REFORM is off on assessment pages.' };
    try {
      const outline = extractOutline(this.contentScope()).json;
      const text = await this.generate('rebuild', prompt, outline, skipCache);
      const rebuild = parseRebuild(text);
      await this.remember('rebuild', prompt, text);
      this.overlay.show({
        doc: this.doc,
        html: rebuild.html,
        css: rebuild.css,
        prompt,
        onBack: () => this.closeOverlay(),
        onRegenerate: () => {
          this.overlay.status('Regenerating…');
          void this.aiRebuild(prompt, true).then((r) => {
            if (!r.ok) this.overlay.status(`Error: ${r.error}`);
          });
        },
      });
      return { ok: true };
    } catch (e) {
      clearRefs(this.doc);
      return { ok: false, error: (e as Error).message };
    }
  }

  closeOverlay(): void {
    this.overlay.close();
    clearRefs(this.doc);
  }

  async saveAiTheme(): Promise<Result & { themeId?: string }> {
    if (!this.aiTheme) return { ok: false, error: 'No AI theme to save yet.' };
    const id = safeThemeId(`custom-${Date.now().toString(36)}`);
    const extraCss = rescopeExtraCss(this.aiTheme.extraCss, 'ai', id);
    const saved = await saveCustomTheme({ ...this.aiTheme, id, extraCss });
    await this.applyThemeById(saved.id);
    return { ok: true, themeId: saved.id };
  }

  /** Opens the in-page Theme Studio, starting from the current theme (or Minimal). */
  openStudio(): Result {
    if (this.excluded) return { ok: false, error: 'REFORM is off on assessment pages.' };
    const previous = this.theme;
    const start = previous ?? getPreset('minimal')!;
    const originId = start.id;
    const canUpdate = originId.startsWith('custom-');
    this.overlay.close();
    this.studio.show({
      doc: this.doc,
      theme: start,
      canUpdate,
      onChange: (draft) => this.setTheme(draft),
      onSave: async (draft, mode) => {
        const id = mode === 'update' ? originId : safeThemeId(`custom-${Date.now().toString(36)}`);
        const extraCss = rescopeExtraCss(draft.extraCss, draft.id, id);
        const saved = await saveCustomTheme({ ...draft, id, base: draft.base ?? (isPreset(draft.id) ? draft.id : undefined), extraCss });
        await this.applyThemeById(saved.id);
      },
      onCancel: () => {
        if (previous) this.setTheme(previous);
        else this.teardown();
      },
    });
    this.setTheme(this.studio.draft!);
    return { ok: true };
  }

  async handle(msg: ContentMsg): Promise<unknown> {
    if (this.excluded && msg.type !== 'GET_STATE') return { ok: false, error: 'REFORM is off on assessment and exam pages.' };
    switch (msg.type) {
      case 'GET_STATE': return this.state();
      case 'APPLY_THEME': return this.applyThemeById(msg.themeId);
      case 'RESTORE': return this.restore();
      case 'SET_ENABLED': return this.setEnabled(msg.enabled);
      case 'AI_RESTYLE': return this.aiRestyle(msg.prompt);
      case 'AI_REBUILD': return this.aiRebuild(msg.prompt);
      case 'SAVE_AI_THEME': return this.saveAiTheme();
      case 'OPEN_STUDIO': return this.openStudio();
    }
  }
}
