import { KalviumShadowStyles } from '../adapters/kalvium-shadow';
import { isKalviumLessonPath } from '../adapters/kalvium';
import { pickAdapter } from '../adapters';
import { markFrame } from '../adapters/generic';
import type { Adapter } from '../adapters/types';
import { extractOutline } from '../ai/extractor';
import { Overlay } from '../ai/overlay';
import { getArticleSource, parseReaderArticle } from '../ai/reader';
import { ArticleView } from './article-view';
import { parseRebuild, restyleToTheme } from '../ai/schema';
import { LIMITS, isExcludedUrl } from '../config';
import { sendToBackground, type AiMode, type AiReply, type ContentMsg, type PageState, type Result } from '../messages';
import { parseIntent } from '../personalization/intent';
import { defaultPreferences, experienceTheme, interpretLocally, PreferencesSchema, ProfileSchema, type Preferences } from '../personalization/preferences';
import {
  cacheKey, getCached, getSavedArticle, getSitePrefs, hash, resolveTheme, saveArticle, saveCustomTheme, setCached, setSitePrefs,
} from '../storage/prefs';
import { getPreset, MINIMAL_READER, isPreset, rescopeExtraCss, safeThemeId, type Theme } from '../themes/presets';
import { Studio } from './studio';
import { WorldRuntime } from '../worlds/runtime';
import { analyze } from './analyzer';
import { applyTheme, hasStyle } from './apply';
import { clearMarks, clearRefs, markEl } from './marker';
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
  private revision = 0;
  private savedThemeRequest = 0;
  private readonly articleView = new ArticleView();
  private embeddedDocument: Document | null = null;
  private readonly kalviumShadows = new KalviumShadowStyles();
  private readonly onEmbeddedLoad = (event: Event) => {
    if ((event.target as Element | null)?.tagName !== 'IFRAME' || !this.theme) return;
    this.clearEmbedded();
    clearMarks(this.doc);
    this.root = null;
    this.marked = false;
    this.ensureMarked();
    this.syncKalviumShadows();
  };

  constructor(
    private doc: Document,
    url: URL,
    private ai: AiCall,
    private intent = (prompt: string, current: Preferences) =>
      sendToBackground<AiReply>({ type: 'AI_INTENT', prompt, current }),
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
    const theme = await this.resolveSelection(prefs);
    if (theme && !this.excluded) this.setTheme(theme);
  }

  /** Keep open Livebooks tabs aligned with the single saved Kalvium preference. */
  async syncSavedKalviumTheme(): Promise<void> {
    if (this.excluded || this.adapter.id !== 'kalvium' || !isKalviumLessonPath(this.url)) return;
    const request = ++this.savedThemeRequest;
    const revision = this.revision;
    const prefs = await getSitePrefs(this.host);
    const theme = prefs.enabled ? await this.resolveSelection(prefs) : undefined;
    if (request !== this.savedThemeRequest || revision !== this.revision) return;
    this.enabled = prefs.enabled;
    if (!theme) {
      if (this.theme) this.teardown();
    } else if (this.theme?.id !== theme.id ||
      JSON.stringify(this.theme.preferences) !== JSON.stringify(theme.preferences)) {
      this.setTheme(theme);
    }
  }

  private async resolveSelection(prefs: Awaited<ReturnType<typeof getSitePrefs>>): Promise<Theme | undefined> {
    if (!prefs.themeId) return;
    const mode = ProfileSchema.safeParse(prefs.themeId.match(/^experience-(.+)$/)?.[1]);
    if (!mode.success) return resolveTheme(prefs.themeId);
    const stored = PreferencesSchema.safeParse(prefs.profiles?.[mode.data]);
    return experienceTheme(stored.success && stored.data.mode === mode.data ? stored.data : defaultPreferences(mode.data));
  }

  private whenReady(fn: () => void): void {
    if (this.doc.readyState === 'loading') this.doc.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  /** Finds the content root and adds role markers. Safe to call repeatedly. */
  ensureMarked(): void {
    if (this.marked || !this.doc.body) return;
    this.root = this.adapter.findContentRoot(this.doc, this.url);
    if (this.root) {
      if (!this.adapter.layoutSafeCss) {
        markEl(this.root, 'content');
        markFrame(this.root, this.adapter.frameBoundary);
      }
      this.adapter.mark(this.root);
      if (this.theme && this.root.ownerDocument !== this.doc) {
        this.embeddedDocument = this.root.ownerDocument;
        applyTheme(this.embeddedDocument, this.theme, this.adapter);
      }
    }
    this.adapter.markPage?.(this.doc);
    this.marked = true;
  }

  setTheme(theme: Theme): number {
    const t0 = performance.now();
    this.revision++;
    this.articleView.close();
    this.theme = theme;
    applyTheme(this.doc, theme, this.adapter);
    this.whenReady(() => {
      if (this.theme !== theme) return;
      this.ensureMarked();
      if (this.embeddedDocument) applyTheme(this.embeddedDocument, theme, this.adapter);
      if (this.adapter.id === 'kalvium' && isKalviumLessonPath(this.url)) {
        this.doc.addEventListener('load', this.onEmbeddedLoad, true);
        this.syncKalviumShadows();
      }
      this.observer.start();
      if (!theme.focus || this.adapter.layoutSafeCss) this.toc.destroy();
      else if (this.root && !this.toc.mounted) this.toc.mount(this.doc, this.root);
      this.worlds.sync(this.doc, this.url, theme.world, this.adapter.id);
    });
    return performance.now() - t0;
  }

  private onAdded(added: Element[]): void {
    if (!this.theme) return;
    if (!hasStyle(this.doc)) applyTheme(this.doc, this.theme, this.adapter);
    // SPAs (e.g. LeetCode switching problems) replace the content: find it again.
    if (!this.root || !this.root.isConnected || (this.embeddedDocument && !this.embeddedDocument.defaultView?.frameElement?.isConnected)) {
      this.clearEmbedded();
      if (this.root) clearMarks(this.doc);
      this.root = null;
      this.marked = false;
      this.ensureMarked();
      this.toc.destroy();
    } else {
      if (!this.adapter.layoutSafeCss) {
        for (const el of added) if (this.root.contains(el)) this.adapter.mark(el);
      }
      if (!this.theme.preferences || this.adapter.layoutSafeCss) this.adapter.markPage?.(this.doc);
    }
    if (this.theme.focus && !this.adapter.layoutSafeCss && this.root && !this.toc.mounted) {
      this.toc.mount(this.doc, this.root);
    }
    this.syncKalviumShadows();
    this.worlds.onAdded(added);
  }

  syncKalviumShadows(): void {
    if (this.theme && this.adapter.id === 'kalvium' && isKalviumLessonPath(this.url)) {
      this.kalviumShadows.sync(this.embeddedDocument ?? this.doc, this.theme);
    }
  }

  private clearEmbedded(): void {
    this.kalviumShadows.clear();
    if (!this.embeddedDocument) return;
    restoreAll(this.embeddedDocument);
    this.embeddedDocument = null;
  }

  /** Removes everything REFORM added, without touching saved prefs. */
  teardown(): void {
    this.revision++;
    this.observer.stop();
    this.articleView.close();
    this.doc.removeEventListener('load', this.onEmbeddedLoad, true);
    this.clearEmbedded();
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
    this.revision++;
    this.articleView.close();
    this.url = next;
    const wasExcluded = this.excluded;
    this.excluded = isExcludedUrl(next);
    if (this.excluded) return this.teardown();
    this.closeOverlay();
    this.doc.removeEventListener('load', this.onEmbeddedLoad, true);
    this.clearEmbedded();
    clearMarks(this.doc);
    this.toc.destroy();
    this.adapter = pickAdapter(next);
    if (wasExcluded) return this.init();
    this.marked = false;
    this.root = null;
    if (this.theme) this.setTheme(this.theme);
  }

  state(diagnostics = true): PageState {
    if (diagnostics && !this.excluded) this.ensureMarked();
    const root = this.root?.isConnected ? this.root : !this.excluded ? this.adapter.findContentRoot(this.doc, this.url) : null;
    const win = this.doc.defaultView;
    return {
      host: this.host,
      excluded: this.excluded,
      enabled: this.enabled,
      theme: this.theme?.id ?? null,
      adapter: this.excluded ? 'excluded' : root || this.adapter.layoutSafeCss ? this.adapter.id : 'none',
      aiActive: this.theme?.id === 'ai',
      aiName: this.aiTheme?.name ?? null,
      overlayOpen: this.overlay.open,
      studioOpen: this.studio.open,
      preferences: this.theme?.preferences ?? null,
      stats: diagnostics && !this.excluded && win && this.doc.body ? analyze(this.doc, win) : null,
    };
  }

  async applyThemeById(id: string): Promise<Result> {
    const theme = id === 'ai' ? this.aiTheme : await resolveTheme(id);
    if (!theme) return { ok: false, error: `Unknown theme "${id}".` };
    if (id === MINIMAL_READER.id && !this.hasReadingArea()) {
      return { ok: false, error: 'REFORM couldn’t find readable article or lesson content on this page.' };
    }
    this.closeOverlay();
    const ms = this.setTheme(theme);
    this.enabled = true;
    if (id !== 'ai') await setSitePrefs(this.host, { enabled: true, themeId: id });
    return { ok: true, ms };
  }

  private hasReadingArea(): boolean {
    return !!(this.root?.isConnected || this.adapter.findContentRoot(this.doc, this.url));
  }

  private async applyExperience(value: unknown, action: 'preview' | 'select' | 'save' | 'reset'): Promise<Result> {
    const parsed = PreferencesSchema.safeParse(value);
    if (!parsed.success) return { ok: false, error: 'These reading preferences are invalid.' };
    const p = parsed.data;
    if (!this.hasReadingArea()) {
      return { ok: false, error: 'REFORM couldn’t find a reading area on this page.' };
    }
    const revision = ++this.revision;
    const prefs = action === 'preview' ? null : await getSitePrefs(this.host);
    if (revision !== this.revision || this.excluded) return { ok: false, error: 'The page changed. Apply again.' };
    const theme = action === 'select' && prefs
      ? (await this.resolveSelection({ ...prefs, themeId: `experience-${p.mode}` }))!
      : experienceTheme(p);
    if (revision !== this.revision || this.excluded) return { ok: false, error: 'The page changed. Apply again.' };
    this.closeOverlay();
    this.studio.close();
    const ms = this.setTheme(theme);
    this.enabled = true;
    if (prefs) {
      const profiles = { ...prefs.profiles };
      if (action === 'save') profiles[p.mode] = p;
      if (action === 'reset') delete profiles[p.mode];
      await setSitePrefs(this.host, { enabled: true, themeId: theme.id, selectedProfile: p.mode, profiles });
    }
    return { ok: true, ms };
  }

  private async personalize(prompt: string, current: unknown): Promise<Result & { source?: 'ai' | 'local' }> {
    const parsed = PreferencesSchema.safeParse(current);
    const request = typeof prompt === 'string' ? prompt.trim().slice(0, 500) : '';
    if (!request || !parsed.success) return { ok: false, error: 'Describe your preferred experience first.' };
    if (!this.hasReadingArea()) return { ok: false, error: 'REFORM couldn’t find a reading area on this page.' };
    const revision = ++this.revision;
    let source: 'ai' | 'local' = 'ai';
    let preferences: Preferences;
    try {
      const reply = await this.intent(request, parsed.data);
      if (!reply.ok || !reply.text) throw new Error('No AI reply');
      preferences = parseIntent(reply.text);
    } catch {
      source = 'local';
      preferences = interpretLocally(request, parsed.data);
    }
    if (revision !== this.revision || this.excluded) {
      return { ok: false, error: 'The page or selected experience changed. Apply again.' };
    }
    return { ...await this.applyExperience(preferences, 'preview'), source };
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
      const theme = await this.resolveSelection(prefs);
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
    return this.root?.ownerDocument === this.doc ? this.root : this.doc.body;
  }

  private async openArticle(generate: boolean, full: boolean): Promise<Result & { summary?: string }> {
    const root = this.root?.isConnected ? this.root : this.adapter.findContentRoot(this.doc, this.url) ??
      (full && this.adapter.id === 'generic' ? this.doc.querySelector('article, main, [role="main"]') : null);
    if (!root) return { ok: false, error: 'REFORM couldn’t find an article or lesson on this page.' };

    const lessonRoots: Element[] = [];
    if (this.adapter.id === 'kalvium' && isKalviumLessonPath(this.url)) {
      for (const host of root.ownerDocument.querySelectorAll('.mdx-content, .mdx-content *')) {
        if (host.closest('[hidden], [aria-hidden="true"]') || host.checkVisibility?.({ visibilityProperty: true }) === false) continue;
        const lesson = host.shadowRoot?.querySelector('.prose');
        if (lesson) lessonRoots.push(lesson);
      }
    }
    const articleRoot = root.closest('article, [role="article"]');
    const readingRoot = articleRoot ?? (full && this.adapter.id === 'generic'
      ? root.closest('main, [role="main"]') ?? root : root);
    const roots = lessonRoots.length ? lessonRoots : [readingRoot];
    if (full) {
      const viewer = root.closest('div[class~="fixed"][class~="inset-0"]') ?? root.ownerDocument;
      const units = this.adapter.id === 'kalvium' && isKalviumLessonPath(this.url)
        ? Array.from(viewer.querySelectorAll('[id^="lesson-"]:has(.mdx-content)')).filter((unit) =>
          !unit.parentElement?.closest('[id^="lesson-"]:has(.mdx-content)'))
        : [];
      this.revision++;
      return this.articleView.showFull(this.doc, units.length ? units : roots)
        ? { ok: true }
        : { ok: false, error: 'There isn’t readable text on this page.' };
    }
    const { text, figures, tooLong } = getArticleSource(roots);
    if (tooLong) return { ok: false, error: 'This page exceeds the 120,000-character Article View limit.' };
    if (text.length < 120) return { ok: false, error: 'There isn’t enough readable text to create an article.' };

    const revision = ++this.revision;
    const page = this.url.href;
    const key = `${hash(page)}:${text.length}:${hash(text)}`;
    try {
      const saved = await getSavedArticle(key);
      if (revision !== this.revision || !root.isConnected) {
        return { ok: false, error: 'The page changed. Open Article View again.' };
      }
      if (saved) {
        this.articleView.show(this.doc, parseReaderArticle(saved), figures);
        return { ok: true };
      }
      if (!generate) return { ok: false, needsConsent: true };
      const reply = await this.ai('reader-article', '', text);
      if (!reply.ok || !reply.text) throw new Error(reply.error ?? 'The AI request failed.');
      const article = parseReaderArticle(reply.text);
      if (revision !== this.revision || !root.isConnected) {
        return { ok: false, error: 'The page changed while the article was being generated.' };
      }
      this.articleView.show(this.doc, article, figures);
      try {
        await saveArticle(key, JSON.stringify(article));
      } catch {
        return { ok: true, summary: 'Article opened. Browser storage could not save it.' };
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  }

  async aiRestyle(prompt: string, skipCache = false): Promise<Result & { summary?: string }> {
    if (this.excluded) return { ok: false, error: 'REFORM is off on assessment pages.' };
    const revision = ++this.revision;
    try {
      const outline = extractOutline(this.contentScope(), LIMITS.restyleOutlineChars).json;
      clearRefs(this.doc); // restyle doesn't need refs on the page
      const text = await this.generate('restyle', prompt, outline, skipCache);
      const { theme, summary } = restyleToTheme(text); // throws on bad output → current theme kept
      await this.remember('restyle', prompt, text);
      if (revision !== this.revision) return { ok: false, error: 'The page or selected experience changed.' };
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
    const revision = ++this.revision;
    try {
      const outline = extractOutline(this.contentScope()).json;
      const text = await this.generate('rebuild', prompt, outline, skipCache);
      const rebuild = parseRebuild(text);
      await this.remember('rebuild', prompt, text);
      if (revision !== this.revision) return { ok: false, error: 'The page or selected experience changed.' };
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
      if (revision === this.revision) clearRefs(this.doc);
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
    const start = previous && !previous.preferences ? previous : getPreset('minimal')!;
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
      case 'GET_STATE': return this.state(false);
      case 'APPLY_THEME': return this.applyThemeById(msg.themeId);
      case 'SELECT_PROFILE':
      case 'RESET_PROFILE': {
        const mode = ProfileSchema.safeParse(msg.mode);
        return mode.success
          ? this.applyExperience(defaultPreferences(mode.data), msg.type === 'SELECT_PROFILE' ? 'select' : 'reset')
          : { ok: false, error: 'Unknown profile.' };
      }
      case 'APPLY_PREFERENCES': return this.applyExperience(msg.preferences, msg.save === true ? 'save' : 'preview');
      case 'PERSONALIZE': return this.personalize(msg.prompt, msg.current);
      case 'RESTORE': return this.restore();
      case 'SET_ENABLED': return this.setEnabled(msg.enabled);
      case 'AI_RESTYLE': return this.aiRestyle(msg.prompt);
      case 'OPEN_FULL_ARTICLE': return this.openArticle(false, true);
      case 'OPEN_ARTICLE': return this.openArticle(msg.generate === true, false);
      case 'AI_REBUILD': return this.aiRebuild(msg.prompt);
      case 'SAVE_AI_THEME': return this.saveAiTheme();
      case 'OPEN_STUDIO': return this.openStudio();
    }
  }
}
