import { browser } from 'wxt/browser';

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
};

export type AiMode = 'restyle' | 'rebuild';
export type Result = { ok: boolean; ms?: number; error?: string };

/** popup → content */
export type ContentMsg =
  | { type: 'GET_STATE' }
  | { type: 'APPLY_THEME'; themeId: string }
  | { type: 'RESTORE' }
  | { type: 'SET_ENABLED'; enabled: boolean }
  | { type: 'AI_RESTYLE'; prompt: string }
  | { type: 'AI_REBUILD'; prompt: string }
  | { type: 'SAVE_AI_THEME' }
  | { type: 'OPEN_STUDIO' };

/** content/options → background */
export type BackgroundMsg =
  | { type: 'AI_REQUEST'; mode: AiMode; prompt: string; outline: string }
  | { type: 'AI_TEST' };

/** background → popup/content */
export type ProgressMsg = { type: 'AI_PROGRESS'; chars: number };

export type AiReply = { ok: boolean; text?: string; error?: string };

export async function sendToTab<T>(tabId: number, msg: ContentMsg): Promise<T> {
  return (await browser.tabs.sendMessage(tabId, msg)) as T;
}

export async function sendToBackground<T>(msg: BackgroundMsg): Promise<T> {
  return (await browser.runtime.sendMessage(msg)) as T;
}
