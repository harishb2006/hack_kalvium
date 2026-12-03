import { browser } from 'wxt/browser';
import type { Preferences, Profile } from './personalization/preferences';

export type Role = 'content' | 'frame' | 'heading' | 'code' | 'table' | 'nav' | 'aside' | 'callout' | 'interactive';
export const ROLES: Role[] = ['content', 'frame', 'heading', 'code', 'table', 'nav', 'aside', 'callout', 'interactive'];

export type PageStats = {
  roles: Record<Role, number>;
  smallText: number; // text elements rendered under 14px
  overflow: number; // elements wider than the viewport
};

export type PageState = {
  host: string;
  excluded: boolean;
  enabled: boolean;
  theme: string | null;
  adapter: string;
  aiActive: boolean;
  aiName: string | null;
  overlayOpen: boolean;
  studioOpen: boolean;
  stats: PageStats | null;
  preferences: Preferences | null;
};

export type AiMode = 'restyle' | 'rebuild' | 'reader-article';
export type Result = { ok: boolean; needsConsent?: boolean; ms?: number; error?: string };

/** popup → content */
export type ContentMsg =
  | { type: 'GET_STATE' }
  | { type: 'APPLY_THEME'; themeId: string }
  | { type: 'SELECT_PROFILE'; mode: Profile }
  | { type: 'APPLY_PREFERENCES'; preferences: Preferences; save?: boolean }
  | { type: 'RESET_PROFILE'; mode: Profile }
  | { type: 'PERSONALIZE'; prompt: string; current: Preferences }
  | { type: 'RESTORE' }
  | { type: 'SET_ENABLED'; enabled: boolean }
  | { type: 'AI_RESTYLE'; prompt: string }
  | { type: 'OPEN_FULL_ARTICLE' }
  | { type: 'OPEN_ARTICLE'; generate?: boolean }
  | { type: 'AI_REBUILD'; prompt: string }
  | { type: 'SAVE_AI_THEME' }
  | { type: 'OPEN_STUDIO' };

/** content/options → background */
export type BackgroundMsg =
  | { type: 'AI_REQUEST'; mode: AiMode; prompt: string; outline: string }
  | { type: 'AI_INTENT'; prompt: string; current: Preferences }
  | { type: 'AI_TEST' };

/** background → popup/content */
export type ProgressMsg = { type: 'AI_PROGRESS'; chars: number };

export type AiReply = { ok: boolean; text?: string; error?: string };

export type CurrentThemeRequest = {
  reformThemeRequest: Extract<ContentMsg, { type: 'APPLY_THEME' }>;
};

export type FullArticleRequest = { reformFullArticle: true };

export async function sendToTab<T>(tabId: number, msg: ContentMsg): Promise<T> {
  // Older listeners ignore messages without a top-level type.
  const message: ContentMsg | CurrentThemeRequest | FullArticleRequest = msg.type === 'OPEN_FULL_ARTICLE'
    ? { reformFullArticle: true }
    : msg.type === 'APPLY_THEME' && msg.themeId === 'kalvium-notes'
    ? { reformThemeRequest: msg }
    : msg;
  return (await browser.tabs.sendMessage(tabId, message, { frameId: 0 })) as T;
}

export async function sendToBackground<T>(msg: BackgroundMsg): Promise<T> {
  return (await browser.runtime.sendMessage(msg)) as T;
}
