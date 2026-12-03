import { browser } from 'wxt/browser';
import type { Preferences, Profile } from '../personalization/preferences';
import { DEFAULT_AI, LIMITS } from '../config';
import { getPreset, safeThemeId, type Theme } from '../themes/presets';
import { getWorldPreset } from '../worlds/presets';

export type SitePrefs = {
  enabled: boolean;
  themeId: string | null;
  selectedProfile?: Profile;
  profiles?: Partial<Record<Profile, Preferences>>;
};
export type AiSettings = { baseUrl: string; apiKey: string; model: string };
type CacheEntry = { text: string; createdAt: number };

const area = () => browser.storage.local;

async function get<T>(key: string): Promise<T | undefined> {
  const res = await area().get(key);
  return res[key] as T | undefined;
}
const set = (key: string, value: unknown) => area().set({ [key]: value });

// ---- per-site ----
export const siteKey = (host: string) => `site:${host}`;

export async function getSitePrefs(host: string): Promise<SitePrefs> {
  return { enabled: true, themeId: null, ...(await get<SitePrefs>(siteKey(host))) };
}

export async function setSitePrefs(host: string, patch: Partial<SitePrefs>): Promise<SitePrefs> {
  const next = { ...(await getSitePrefs(host)), ...patch };
  await set(siteKey(host), next);
  return next;
}

// ---- custom themes ----
const THEMES_KEY = 'themes:custom';

export async function getCustomThemes(): Promise<Theme[]> {
  return (await get<Theme[]>(THEMES_KEY)) ?? [];
}

export async function saveCustomTheme(theme: Omit<Theme, 'id'> & { id?: string }): Promise<Theme> {
  const list = await getCustomThemes();
  const id = theme.id ?? `custom-${Date.now().toString(36)}`;
  const saved: Theme = { ...theme, id: safeThemeId(id) };
  await set(THEMES_KEY, [...list.filter((t) => t.id !== saved.id), saved]);
  return saved;
}

export async function renameCustomTheme(id: string, name: string): Promise<void> {
  const list = await getCustomThemes();
  await set(THEMES_KEY, list.map((t) => (t.id === id ? { ...t, name: name.slice(0, 40) } : t)));
}

export async function deleteCustomTheme(id: string): Promise<void> {
  await set(THEMES_KEY, (await getCustomThemes()).filter((t) => t.id !== id));
}

export async function resolveTheme(id: string): Promise<Theme | undefined> {
  return getPreset(id) ?? getWorldPreset(id) ?? (await getCustomThemes()).find((t) => t.id === id);
}

// ---- AI settings ----
export async function getAiSettings(): Promise<AiSettings> {
  return { ...DEFAULT_AI, apiKey: '', ...(await get<AiSettings>('ai')) };
}

export async function setAiSettings(s: AiSettings): Promise<void> {
  await set('ai', { baseUrl: s.baseUrl.trim().replace(/\/+$/, ''), apiKey: s.apiKey.trim(), model: s.model.trim() });
}

export async function hasAiKey(): Promise<boolean> {
  return !!(await getAiSettings()).apiKey;
}

// ---- AI cache ----
/** FNV-1a, 32-bit, hex. Only used as a cache key. */
export function hash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export const cacheKey = (url: string, mode: string, prompt: string) => `cache:${hash(`${url}\n${mode}\n${prompt.trim().toLowerCase()}`)}`;

export async function getCached(key: string, now = Date.now()): Promise<string | null> {
  const entry = await get<CacheEntry>(key);
  if (!entry) return null;
  if (now - entry.createdAt > LIMITS.cacheTtlMs) {
    await area().remove(key);
    return null;
  }
  return entry.text;
}

export async function setCached(key: string, text: string, now = Date.now()): Promise<void> {
  await set(key, { text, createdAt: now } satisfies CacheEntry);
}

// Article adaptations are saved separately from the short-lived AI prompt cache.
export const getSavedArticle = (key: string) => get<string>(`article:v1:${key}`);
export const saveArticle = (key: string, article: string) => set(`article:v1:${key}`, article);
