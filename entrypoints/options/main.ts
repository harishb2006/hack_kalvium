import { browser } from 'wxt/browser';
import { sendToBackground, type AiReply } from '../../src/messages';
import {
  deleteCustomTheme, getAiSettings, getCustomThemes, renameCustomTheme, setAiSettings,
} from '../../src/storage/prefs';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const PROVIDERS: Record<string, { baseUrl: string; model: string }> = {
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.1-flash-lite' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-sonnet-5-5' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.1' },
};

function status(text: string, kind: '' | 'ok' | 'error' = '') {
  const el = $('ai-status');
  el.textContent = text;
  el.className = `status ${kind}`;
}

function originPattern(baseUrl: string): string {
  const u = new URL(baseUrl);
  return `${u.protocol}//${u.hostname}/*`;
}

/**
 * Ask for permission to reach the provider. Firefox only allows this synchronously
 * inside a user-input handler, so nothing may be awaited before calling it.
 */
function requestHost(baseUrl: string): Promise<boolean> {
  const origins = [originPattern(baseUrl)];
  try {
    // Includes Firefox's data-collection consent for sending page content to the provider.
    return browser.permissions.request({ origins, data_collection: ['websiteContent'] } as never);
  } catch {
    // Older Firefox rejects the unknown key synchronously.
    return browser.permissions.request({ origins });
  }
}

function detectProvider(baseUrl: string): string {
  return Object.entries(PROVIDERS).find(([, p]) => p.baseUrl === baseUrl)?.[0] ?? 'custom';
}

async function loadAi() {
  const s = await getAiSettings();
  ($('baseUrl') as HTMLInputElement).value = s.baseUrl;
  ($('model') as HTMLInputElement).value = s.model;
  ($('apiKey') as HTMLInputElement).value = s.apiKey;
  ($('provider') as HTMLSelectElement).value = detectProvider(s.baseUrl);
}

async function renderThemes() {
  const list = await getCustomThemes();
  $('no-themes').hidden = list.length > 0;
  const ul = $('themes');
  ul.replaceChildren(
    ...list.map((t) => {
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = `linear-gradient(135deg, ${t.tokens.bg} 50%, ${t.tokens.accent} 50%)`;
      const name = document.createElement('input');
      name.value = t.name;
      name.maxLength = 40;
      name.setAttribute('aria-label', 'Theme name');
      name.addEventListener('change', () => renameCustomTheme(t.id, name.value.trim() || t.name));
      const del = document.createElement('button');
      del.className = 'danger';
      del.textContent = 'Delete';
      del.addEventListener('click', async () => {
        await deleteCustomTheme(t.id);
        await renderThemes();
      });
      li.append(sw, name, del);
      return li;
    }),
  );
}

function readForm() {
  return {
    baseUrl: ($('baseUrl') as HTMLInputElement).value.trim(),
    model: ($('model') as HTMLInputElement).value.trim(),
    apiKey: ($('apiKey') as HTMLInputElement).value.trim(),
  };
}

async function save(): Promise<boolean> {
  const s = readForm();
  if (!s.apiKey) {
    status('Add an API key first (for local Ollama, any text works).', 'error');
    return false;
  }
  try {
    new URL(s.baseUrl);
  } catch {
    status('Base URL is not a valid URL.', 'error');
    return false;
  }
  const granted = requestHost(s.baseUrl); // must be the first call: no await before it
  if (!(await granted)) {
    status(`REFORM needs permission to reach ${new URL(s.baseUrl).hostname}.`, 'error');
    return false;
  }
  await setAiSettings(s);
  return true;
}

$('provider').addEventListener('change', (e) => {
  const p = PROVIDERS[(e.target as HTMLSelectElement).value];
  if (!p) return;
  ($('baseUrl') as HTMLInputElement).value = p.baseUrl;
  ($('model') as HTMLInputElement).value = p.model;
});

$('ai-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (await save()) status('Saved.', 'ok');
});

$('test').addEventListener('click', async () => {
  if (!(await save())) return;
  status('Testing…');
  const r = await sendToBackground<AiReply>({ type: 'AI_TEST' });
  status(r.ok ? `Model replied: ${r.text}` : (r.error ?? 'Failed.'), r.ok ? 'ok' : 'error');
});

browser.storage.onChanged.addListener((changes) => {
  if ('themes:custom' in changes) void renderThemes();
});

void loadAi();
void renderThemes();
