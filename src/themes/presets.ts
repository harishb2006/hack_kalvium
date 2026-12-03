import type { Preferences } from '../personalization/preferences';

export type Tokens = {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
  codeBg: string;
  font: string;
  monoFont: string;
  size: string;
  line: number;
  width: string;
  radius: string;
  space: string;
};

export type WorldId = 'leetcode' | 'pixel' | 'arcade';

export type Theme = {
  id: string;
  name: string;
  base?: string;
  tokens: Tokens;
  focus?: boolean;
  preferences?: Preferences;
  /** A Codeforces "world": extra CSS + REFORM UI (editor, HUD, 3D scene). See src/worlds. */
  world?: WorldId;
  /** Must already be scoped (via scoper.ts) before it reaches a Theme. */
  extraCss?: string;
};

const SANS = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif';
const SERIF = 'Charter, "Iowan Old Style", Georgia, Cambria, serif';
const MONO = '"JetBrains Mono", "Cascadia Code", ui-monospace, Consolas, monospace';

const minimal: Tokens = {
  bg: '#ffffff', surface: '#f6f8fb', text: '#1e293b', muted: '#64748b', accent: '#2563eb',
  border: '#e2e8f0', codeBg: '#f1f5f9', font: SANS, monoFont: MONO,
  size: '17px', line: 1.7, width: '72ch', radius: '10px', space: '8px',
};

export const PRESETS: Theme[] = [
  { id: 'minimal', name: 'Minimal', tokens: minimal },
  {
    id: 'dark',
    name: 'Dark',
    tokens: {
      ...minimal,
      bg: '#0f1115', surface: '#171a21', text: '#e6e8ee', muted: '#9aa3b2', accent: '#7aa2ff',
      border: '#2a2f3a', codeBg: '#11141a',
    },
  },
  { id: 'focus', name: 'Focus', focus: true, tokens: { ...minimal, width: '66ch', size: '18px', line: 1.75 } },
  {
    id: 'big-text',
    name: 'Big text',
    tokens: {
      ...minimal,
      text: '#0b0f19', muted: '#334155', accent: '#1d4ed8', border: '#94a3b8',
      size: '20px', line: 1.8, width: '70ch', space: '10px',
    },
  },
  {
    id: 'sepia',
    name: 'Sepia',
    tokens: {
      ...minimal,
      bg: '#f4ecd8', surface: '#efe4c9', text: '#433422', muted: '#7a6650', accent: '#9c4a1a',
      border: '#dccfb0', codeBg: '#ebe0c4', font: SERIF, size: '18px', line: 1.75, width: '68ch',
    },
  },
];

export const MINIMAL_READER: Theme = {
  id: 'minimal-reader',
  name: 'Minimal Reader',
  tokens: {
    ...minimal, bg: '#fcfbf8', surface: '#f4f4ef', text: '#232829', accent: '#245b64',
    size: '18px', line: 1.75, width: '70ch',
  },
};

const KALVIUM_PAPER: Theme = {
  id: 'kalvium-paper',
  name: 'Paper',
  tokens: {
    ...minimal,
    bg: '#f5f2e9', surface: '#fffcf5', text: '#25312e', muted: '#475b53', accent: '#176258',
    border: '#c9d1c2', codeBg: '#e9eee3', size: '18px', line: 1.75, width: '78ch',
  },
};

const KALVIUM_NOTES: Theme = {
  id: 'kalvium-notes',
  name: 'Notion Style',
  tokens: {
    ...minimal,
    bg: '#fcfbf8', surface: '#fcfbf8', text: '#292d30', muted: '#536067', accent: '#235b6b',
    border: '#d6d9d8', codeBg: '#fcfbf8', size: '17px', line: 1.7, width: '76ch',
  },
};

export const KALVIUM_PRESETS = [KALVIUM_PAPER, KALVIUM_NOTES];

export const PRESET_IDS = PRESETS.map((t) => t.id);

export function getPreset(id: string): Theme | undefined {
  if (id === MINIMAL_READER.id) return MINIMAL_READER;
  return PRESETS.find((t) => t.id === id) ?? KALVIUM_PRESETS.find((t) => t.id === id);
}

export function isPreset(id: string): boolean {
  return !!getPreset(id);
}

/** A theme's extraCss is scoped to its own id; re-point it when the theme is saved under a new id. */
export function rescopeExtraCss(css: string | undefined, fromId: string, toId: string): string {
  if (!css) return '';
  return css.split(`html[data-reform-theme="${safeThemeId(fromId)}"]`).join(`html[data-reform-theme="${safeThemeId(toId)}"]`);
}

/** Theme ids end up inside a CSS attribute selector, so keep them boring. */
export function safeThemeId(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 40) || 'custom';
}

export function tokensToCss(theme: Theme): string {
  const t = theme.tokens;
  const vars: [string, string | number][] = [
    ['bg', t.bg], ['surface', t.surface], ['text', t.text], ['muted', t.muted], ['accent', t.accent],
    ['border', t.border], ['code-bg', t.codeBg], ['font', t.font], ['mono', t.monoFont],
    ['size', t.size], ['line', t.line], ['width', t.width], ['radius', t.radius], ['space', t.space],
  ];
  const body = vars.map(([k, v]) => `--r-${k}:${v};`).join(' ');
  return `html[data-reform-theme="${safeThemeId(theme.id)}"] { ${body} }`;
}
