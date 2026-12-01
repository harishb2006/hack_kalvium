import { browser } from 'wxt/browser';
import { isRestrictedUrl } from '../../src/config';
import { sendToTab, type ContentMsg, type PageState, type ProgressMsg, type Result } from '../../src/messages';
import { getCustomThemes, hasAiKey } from '../../src/storage/prefs';
import { PRESETS, type Theme } from '../../src/themes/presets';
import { WORLD_PRESETS } from '../../src/worlds/presets';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const CHIPS: { label: string; mode: 'restyle' | 'rebuild' }[] = [
  { label: 'Dark editorial', mode: 'restyle' },
  { label: 'Study mode with big headings', mode: 'restyle' },
  { label: 'Calm sepia for long reading', mode: 'restyle' },
  { label: 'High contrast, large text', mode: 'restyle' },
  { label: 'Card layout with sidebar contents', mode: 'rebuild' },
];

let tabId = -1;
let state: PageState | null = null;
let busy = false;

function send<T>(msg: ContentMsg): Promise<T> {
  return sendToTab<T>(tabId, msg);
}

function setStatus(text: string, kind: '' | 'error' | 'ok' = '') {
  const el = $('ai-status');
  el.textContent = text;
  el.className = `status ${kind}`;
}

function unavailable(text: string) {
  $('meta').textContent = '';
  $('main').hidden = true;
  $('enabled').closest('label')!.hidden = true;
  const n = $('unavailable');
  n.textContent = text;
  n.hidden = false;
}

const ADAPTER_NAMES: Record<string, string> = {
  none: 'Colours only', generic: 'Generic', kalvium: 'Kalvium', leetcode: 'LeetCode', codeforces: 'Codeforces',
};

function renderMeta(s: PageState) {
  const adapter = ADAPTER_NAMES[s.adapter] ?? s.adapter;
  const parts = [`Adapter: ${adapter}`];
  if (s.stats) {
    parts.push(`${s.stats.roles.heading} headings`);
    if (s.stats.smallText) parts.push(`${s.stats.smallText} tiny text`);
  }
  $('meta').textContent = parts.join(' · ');
}

function themeButton(t: Theme, active: string | null): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'theme';
  b.setAttribute('aria-pressed', String(active === t.id));
  b.title = t.name;
  const sw = document.createElement('span');
  sw.className = 'swatch';
  sw.style.background = `linear-gradient(135deg, ${t.tokens.bg} 50%, ${t.tokens.accent} 50%)`;
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = t.name;
  b.append(sw, name);
  b.addEventListener('click', () => applyTheme(t.id));
  return b;
}

async function renderThemes() {
  const box = $('themes');
  const custom = await getCustomThemes();
  const active = state?.theme ?? null;
  box.replaceChildren(...[...PRESETS, ...custom].map((t) => themeButton(t, active)));
  const studio = document.createElement('button');
  studio.className = 'theme add';
  studio.textContent = '✎ Studio';
  studio.title = 'Design your own theme live on this page';
  studio.addEventListener('click', openStudio);
  box.append(studio);
}

async function openStudio() {
  const r = await send<Result>({ type: 'OPEN_STUDIO' });
  if (r.ok) window.close(); // get out of the way so the page and studio are visible
  else setStatus(r.error ?? 'Could not open the studio.', 'error');
}

function renderWorlds() {
  const onCodeforces = state?.adapter === 'codeforces';
  $('worlds').hidden = !onCodeforces;
  if (!onCodeforces) return;
  $('world-list').replaceChildren(...WORLD_PRESETS.map((t) => themeButton(t, state?.theme ?? null)));
}

function renderAi() {
  $('save-theme').hidden = !state?.aiActive;
}

async function refresh() {
  state = await send<PageState>({ type: 'GET_STATE' });
  if (state.excluded) return unavailable('REFORM stays off on assessment and exam pages.');
  ($('enabled') as HTMLInputElement).checked = state.enabled;
  renderMeta(state);
  await renderThemes();
  renderWorlds();
  renderAi();
}

async function applyTheme(themeId: string) {
  const r = await send<Result>({ type: 'APPLY_THEME', themeId });
  if (!r.ok) setStatus(r.error ?? 'Could not apply theme.', 'error');
  await refresh();
}

async function runAi(mode: 'restyle' | 'rebuild') {
  if (busy) return;
  const prompt = ($('prompt') as HTMLTextAreaElement).value.trim();
  if (!prompt) {
    setStatus('Describe the look you want first.', 'error');
    $('prompt').focus();
    return;
  }
  busy = true;
  ($('restyle') as HTMLButtonElement).disabled = true;
  ($('rebuild') as HTMLButtonElement).disabled = true;
  setStatus('Generating…');
  try {
    const r = await send<Result & { summary?: string }>({ type: mode === 'restyle' ? 'AI_RESTYLE' : 'AI_REBUILD', prompt });
    if (r.ok) setStatus(mode === 'restyle' ? r.summary || 'Restyled.' : 'New layout open. Use “Back to original” to close it.', 'ok');
    else setStatus(r.error ?? 'Something went wrong.', 'error');
  } catch (e) {
    setStatus((e as Error).message, 'error');
  } finally {
    busy = false;
    ($('restyle') as HTMLButtonElement).disabled = false;
    ($('rebuild') as HTMLButtonElement).disabled = false;
    await refresh();
  }
}

function wire() {
  $('enabled').addEventListener('change', async (e) => {
    await send<Result>({ type: 'SET_ENABLED', enabled: (e.target as HTMLInputElement).checked });
    await refresh();
  });
  $('restore').addEventListener('click', async () => {
    const r = await send<Result>({ type: 'RESTORE' });
    setStatus(r.ok ? `Original restored in ${Math.round(r.ms ?? 0)} ms.` : (r.error ?? ''), r.ok ? 'ok' : 'error');
    await refresh();
  });
  $('restyle').addEventListener('click', () => runAi('restyle'));
  $('rebuild').addEventListener('click', () => runAi('rebuild'));
  $('open-settings').addEventListener('click', () => browser.runtime.openOptionsPage());
  $('footer-settings').addEventListener('click', () => browser.runtime.openOptionsPage());
  $('save-theme').addEventListener('click', async () => {
    const r = await send<Result>({ type: 'SAVE_AI_THEME' });
    setStatus(r.ok ? 'Saved to your themes.' : (r.error ?? ''), r.ok ? 'ok' : 'error');
    await refresh();
  });
  const chips = $('chips');
  for (const c of CHIPS) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = c.label;
    b.title = c.mode === 'rebuild' ? 'Rebuild layout' : 'Restyle';
    b.addEventListener('click', () => {
      ($('prompt') as HTMLTextAreaElement).value = c.label;
      void runAi(c.mode);
    });
    chips.append(b);
  }
  browser.runtime.onMessage.addListener((msg: unknown) => {
    const m = msg as ProgressMsg;
    if (m.type === 'AI_PROGRESS' && busy) setStatus(`Generating… ${m.chars.toLocaleString()} chars`);
    return undefined;
  });
}

async function main() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return unavailable("REFORM can't run on this page.");
  tabId = tab.id;
  if (tab.url && isRestrictedUrl(new URL(tab.url))) return unavailable("REFORM can't run on this page.");
  wire();
  try {
    await refresh();
  } catch {
    return unavailable("REFORM can't run on this page. (If you just installed REFORM, reload the tab.)");
  }
  $('main').hidden = false;
  const keyed = await hasAiKey();
  $('ai-nokey').hidden = keyed;
  $('ai-body').hidden = !keyed;
}

void main();
