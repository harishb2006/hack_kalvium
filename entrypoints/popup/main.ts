import { browser } from 'wxt/browser';
import { isRestrictedUrl } from '../../src/config';
import { sendToTab, type ContentMsg, type PageState, type Result } from '../../src/messages';
import { defaultPreferences, PreferencesSchema, ProfileSchema, PROFILE_MODES, PROFILES, type Preferences } from '../../src/personalization/preferences';
import { getCustomThemes, getSitePrefs, hasAiKey } from '../../src/storage/prefs';
import { KALVIUM_PRESETS, MINIMAL_READER, PRESETS, type Theme } from '../../src/themes/presets';
import { WORLD_PRESETS } from '../../src/worlds/presets';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const field = (id: string) => $<HTMLInputElement>(id);
const chips = ['Make it easier to study', 'Remove distractions', 'Make it minimal', 'Improve readability'];

let tabId = -1;
let busy = false;
let draft = defaultPreferences('study');

function send<T>(msg: ContentMsg): Promise<T> {
  return sendToTab<T>(tabId, msg);
}

function status(text: string, kind = '') {
  $('status').textContent = text;
  $('status').className = `status ${kind}`;
}

function unavailable(text: string) {
  $('main').hidden = true;
  $('current').hidden = true;
  $('enabled').closest('label')!.hidden = true;
  $('unavailable').textContent = text;
  $('unavailable').hidden = false;
}

function preferencesFromControls(): Preferences | null {
  const result = PreferencesSchema.safeParse({
    ...draft,
    theme: field('palette').value,
    fontFamily: field('font').value,
    fontSize: field('size').valueAsNumber,
    lineHeight: field('spacing').valueAsNumber,
    contentWidth: field('width').valueAsNumber,
    paragraphSpacing: field('gap').valueAsNumber,
    contrast: field('contrast').value,
    hideDistractions: field('distractions').checked,
    highlightImportantContent: field('highlight').checked,
    reduceAnimations: field('animations').checked,
  });
  if (result.success) return result.data;
  $('customize').setAttribute('open', '');
  const invalid = $('customize').querySelector<HTMLInputElement>('input:invalid');
  invalid?.reportValidity();
  status('Check the customization values and try again.', 'error');
  return null;
}

function setControls(p: Preferences) {
  draft = p;
  $('custom-mode').textContent = `Editing ${PROFILES[p.mode].title}`;
  field('palette').value = p.theme;
  field('font').value = p.fontFamily;
  field('size').value = String(p.fontSize);
  field('spacing').value = String(p.lineHeight);
  field('width').value = String(p.contentWidth);
  field('gap').value = String(p.paragraphSpacing);
  field('contrast').value = p.contrast;
  field('distractions').checked = p.hideDistractions;
  field('highlight').checked = p.highlightImportantContent;
  field('animations').checked = p.reduceAnimations;
}

function themeButton(theme: Theme, active: string | null) {
  const button = document.createElement('button');
  button.className = 'theme';
  button.setAttribute('aria-pressed', String(theme.id === active));
  button.title = theme.name;
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.style.background = `linear-gradient(135deg, ${theme.tokens.bg} 50%, ${theme.tokens.accent} 50%)`;
  const name = document.createElement('span');
  name.textContent = theme.name;
  button.append(swatch, name);
  button.addEventListener('click', () => void run({ type: 'APPLY_THEME', themeId: theme.id }, `${theme.name} applied.`));
  return button;
}

async function refresh() {
  const state = await send<PageState>({ type: 'GET_STATE' });
  if (state.excluded) return unavailable('REFORM stays off on assessment and exam pages.');
  const [custom, site] = await Promise.all([getCustomThemes(), getSitePrefs(state.host)]);
  $('host').textContent = state.host;
  const presets = state.adapter === 'kalvium' ? [...KALVIUM_PRESETS, ...PRESETS] : PRESETS;
  $('mode').textContent = !state.enabled ? 'Paused' : state.preferences ? PROFILES[state.preferences.mode].title
    : [MINIMAL_READER, ...presets, ...custom, ...WORLD_PRESETS].find((theme) => theme.id === state.theme)?.name
      ?? (state.aiActive ? state.aiName || 'AI theme' : 'Original');
  $('mode').hidden = false;
  const readerActive = state.theme === MINIMAL_READER.id;
  $('reader-theme').setAttribute('aria-pressed', String(readerActive));
  field('enabled').checked = state.enabled;
  const selected = ProfileSchema.safeParse(site.selectedProfile);
  const mode = selected.success ? selected.data : draft.mode;
  const saved = PreferencesSchema.safeParse(site.profiles?.[mode]);
  setControls(state.preferences ?? (saved.success && saved.data.mode === mode ? saved.data : defaultPreferences(mode)));
  for (const button of $('profiles').querySelectorAll<HTMLButtonElement>('button')) {
    button.setAttribute('aria-pressed', String(button.value === state.preferences?.mode));
  }
  $('themes').replaceChildren(...[...presets, ...custom].map((theme) => themeButton(theme, state.theme)));
  const studio = document.createElement('button');
  studio.className = 'theme';
  studio.textContent = 'Theme Studio';
  studio.addEventListener('click', () => void run({ type: 'OPEN_STUDIO' }, '', true));
  $('themes').append(studio);
  $('worlds').hidden = state.adapter !== 'codeforces';
  if (state.adapter === 'codeforces') {
    $('world-list').replaceChildren(...WORLD_PRESETS.map((theme) => themeButton(theme, state.theme)));
  }
  $('save-theme').hidden = !state.aiActive;
}

async function run(msg: ContentMsg, success: string, close = false) {
  if (busy) return;
  busy = true;
  for (const el of document.querySelectorAll<HTMLButtonElement | HTMLInputElement>('main button, #enabled')) el.disabled = true;
  const generating = msg.type === 'PERSONALIZE' || msg.type === 'AI_REBUILD' || msg.type === 'AI_RESTYLE' || (msg.type === 'OPEN_ARTICLE' && msg.generate === true);
  status(generating ? 'Applying your request…' : 'Updating page…');
  try {
    const result = await send<Result & { source?: 'ai' | 'local'; summary?: string }>(msg);
    if (msg.type === 'OPEN_ARTICLE' && result?.needsConsent) {
      if (!(await hasAiKey())) {
        status('Connect an AI provider in Settings to create an article.', 'error');
        return;
      }
      status('');
      confirmOutline(() => void run({ type: 'OPEN_ARTICLE', generate: true }, 'Article ready.', true), true);
      return;
    }
    if (!result?.ok) {
      throw new Error(result?.error ?? 'Could not update this page.');
    }
    if (close) return window.close();
    status(result.source === 'local' ? 'Applied using local personalization.' : result.summary || success, 'ok');
    await refresh();
  } catch (error) {
    const message = (error as Error).message;
    const currentScriptRequired = msg.type === 'OPEN_FULL_ARTICLE' ||
      (msg.type === 'APPLY_THEME' && msg.themeId === 'kalvium-notes');
    const missingHandler = currentScriptRequired &&
      /receiving end|connection|message port|could not update this page/i.test(message);
    status(missingHandler
      ? 'This tab could not reach the current REFORM build. Load the Firefox build from .output/firefox-mv2, then reopen the lesson.'
      : message || 'Could not update this page.', 'error');
  } finally {
    busy = false;
    for (const el of document.querySelectorAll<HTMLButtonElement | HTMLInputElement>('main button, #enabled')) el.disabled = false;
  }
}

function personalize() {
  const prompt = $<HTMLTextAreaElement>('prompt').value.trim();
  if (!prompt) {
    status('Describe your preferred experience first.', 'error');
    $('prompt').focus();
    return;
  }
  const current = preferencesFromControls();
  if (current) void run({ type: 'PERSONALIZE', prompt, current }, 'AI preferences applied.');
}

function confirmOutline(onConfirm: () => void, reader = false) {
  const dialog = $<HTMLDialogElement>('outline-confirm');
  $('outline-title').textContent = reader ? 'Send reading text to create an article?' : 'Send page outline?';
  $('outline-description').textContent = reader
    ? 'Your configured AI provider will receive this page’s reading text. REFORM saves the resulting article in this browser.'
    : 'Your configured provider will receive headings, text snippets, and labels from this page.';
  dialog.returnValue = '';
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'send') onConfirm();
  }, { once: true });
  dialog.showModal();
}

function wire() {
  for (const mode of PROFILE_MODES) {
    const profile = PROFILES[mode];
    const button = document.createElement('button');
    button.className = `profile ${mode}`;
    button.value = mode;
    button.title = `${profile.name} profile`;
    const icon = document.createElement('span');
    icon.className = `profile-icon ${profile.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    const title = document.createElement('strong');
    title.textContent = profile.title;
    const desc = document.createElement('span');
    desc.textContent = profile.description;
    button.append(icon, title, desc);
    button.addEventListener('click', () => void run({ type: 'SELECT_PROFILE', mode }, `${profile.title} applied.`));
    $('profiles').append(button);
  }
  for (const example of chips) {
    const button = document.createElement('button');
    button.className = 'chip';
    button.textContent = example;
    button.addEventListener('click', () => {
      $<HTMLTextAreaElement>('prompt').value = example;
      $('prompt').focus();
    });
    $('chips').append(button);
  }
  $('personalize').addEventListener('click', personalize);
  $('prompt').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      personalize();
    }
  });
  $('enabled').addEventListener('change', () => void run(
    { type: 'SET_ENABLED', enabled: field('enabled').checked },
    field('enabled').checked ? 'REFORM enabled.' : 'REFORM paused.',
  ));
  $('reader-theme').addEventListener('click', () => void run(
    { type: 'APPLY_THEME', themeId: MINIMAL_READER.id }, 'Minimal Reader applied.',
  ));
  $('reader-full').addEventListener('click', () => void run(
    { type: 'OPEN_FULL_ARTICLE' }, 'Full article opened.', true,
  ));
  $('reader-article').addEventListener('click', () => void run({ type: 'OPEN_ARTICLE' }, 'Article ready.', true));
  $('restore').addEventListener('click', () => void run({ type: 'RESTORE' }, 'Original appearance restored.'));
  $('reset').addEventListener('click', () => void run({ type: 'RESET_PROFILE', mode: draft.mode }, 'Profile reset to defaults.'));
  for (const id of ['apply', 'save']) {
    $(id).addEventListener('click', () => {
      const preferences = preferencesFromControls();
      if (preferences) void run(
        { type: 'APPLY_PREFERENCES', preferences, save: id === 'save' },
        id === 'save' ? 'Preferences saved for this site.' : 'Customizations applied.',
      );
    });
  }
  for (const mode of ['restyle', 'rebuild'] as const) {
    $(mode).addEventListener('click', () => {
      const prompt = $<HTMLTextAreaElement>('legacy-prompt').value.trim();
      if (!prompt) {
        status('Describe the layout you want first.', 'error');
        $('legacy-prompt').focus();
        return;
      }
      confirmOutline(() => {
        void run(
          { type: mode === 'restyle' ? 'AI_RESTYLE' : 'AI_REBUILD', prompt },
          mode === 'restyle' ? 'Restyled.' : 'New layout opened.',
          mode === 'rebuild',
        );
      });
    });
  }
  $('save-theme').addEventListener('click', () => void run({ type: 'SAVE_AI_THEME' }, 'Saved to your themes.'));
}

async function main() {
  $('settings').addEventListener('click', () => void browser.runtime.openOptionsPage());
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || (tab.url && isRestrictedUrl(new URL(tab.url)))) {
      return unavailable('REFORM can’t run on this page.');
    }
    tabId = tab.id;
    wire();
    const ai = await hasAiKey();
    $('ai-note').textContent = ai
      ? 'AI receives your request and reading preferences only.'
      : 'Local personalization is on. Connect an AI provider in Settings.';
    $('legacy-ai').hidden = !ai;
    await refresh();
    $('main').hidden = !$('unavailable').hidden;
  } catch {
    unavailable('REFORM can’t reach this page. Reload a website tab and try again.');
  }
}

void main();
