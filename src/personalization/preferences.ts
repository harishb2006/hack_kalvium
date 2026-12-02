import { z } from 'zod';
import { getPreset, type Theme } from '../themes/presets';

z.config({ jitless: true });

export const ProfileSchema = z.enum(['study', 'focus', 'research']);
export type Profile = z.infer<typeof ProfileSchema>;

export const PreferencesSchema = z.strictObject({
  mode: ProfileSchema,
  theme: z.enum(['light', 'warm', 'dark']),
  fontFamily: z.enum(['system', 'serif', 'readable', 'mono']),
  fontSize: z.number().int().min(14).max(26),
  lineHeight: z.number().min(1.4).max(2.2),
  contentWidth: z.number().int().min(480).max(1040),
  paragraphSpacing: z.number().int().min(8).max(32),
  contrast: z.enum(['standard', 'high']),
  hideDistractions: z.boolean(),
  highlightImportantContent: z.boolean(),
  reduceAnimations: z.boolean(),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const PROFILES = {
  study: { title: 'Study', name: 'Student', description: 'Textbook layout', icon: 'book' },
  focus: { title: 'Focus', name: 'Minimalist', description: 'Quiet reading', icon: 'focus' },
  research: { title: 'Research', name: 'Researcher', description: 'References first', icon: 'search' },
} satisfies Record<Profile, { title: string; name: string; description: string; icon: string }>;

export const PROFILE_MODES = ProfileSchema.options;

export function defaultPreferences(mode: Profile): Preferences {
  return {
    mode, theme: mode === 'study' ? 'warm' : 'light',
    fontFamily: mode === 'study' ? 'serif' : 'system',
    fontSize: mode === 'study' ? 20 : 18,
    lineHeight: mode === 'study' ? 1.85 : 1.7,
    contentWidth: { study: 740, focus: 660, research: 900 }[mode],
    paragraphSpacing: mode === 'study' ? 22 : 16,
    contrast: 'standard',
    hideDistractions: mode !== 'research',
    highlightImportantContent: mode !== 'focus',
    reduceAnimations: mode !== 'research',
  };
}

const FONT_STACKS: Record<Preferences['fontFamily'], string> = {
  system: 'system-ui, sans-serif',
  serif: 'Charter, Georgia, serif',
  readable: '"Atkinson Hyperlegible", Verdana, sans-serif',
  mono: 'ui-monospace, Consolas, monospace',
};

export function experienceTheme(preferences: Preferences): Theme {
  const p = PreferencesSchema.parse(preferences);
  const base = getPreset({ light: 'minimal', dark: 'dark', warm: 'sepia' }[p.theme])!;
  const text = p.contrast === 'high' ? (p.theme === 'dark' ? '#ffffff' : '#111111') : base.tokens.text;
  const accent = { light: '#0d6255', warm: '#805021', dark: '#91e0ce' }[p.theme];
  return {
    id: `experience-${p.mode}`,
    name: PROFILES[p.mode].title,
    preferences: p,
    tokens: {
      ...base.tokens, text,
      accent: p.mode === 'focus' ? text : accent,
      font: FONT_STACKS[p.fontFamily],
      size: `${p.fontSize}px`,
      line: p.lineHeight,
      width: `${p.contentWidth}px`,
      space: `${p.paragraphSpacing}px`,
    },
  };
}

/** The local interpretation is used without a connection or after an invalid reply. */
export function interpretLocally(prompt: string, current: Preferences): Preferences {
  const has = (pattern: RegExp) => pattern.test(prompt);
  let mode = current.mode;
  if (has(/\b(research|researcher|references?|citations?|sources?)\b/i)) mode = 'research';
  else if (has(/\b(study|student|textbook|academic|revise|revision|learn|concepts?)\b/i)) mode = 'study';
  else if (has(/\b(focus|minimali[sz]\w*|minimal|distractions?|plain|clutter|black.and.white)\b/i)) mode = 'focus';
  const p = mode === current.mode ? { ...current } : defaultPreferences(mode);
  if (has(/\b(dark|night)\b/i)) p.theme = 'dark';
  else if (has(/\b(warm|sepia|paper)\b/i)) p.theme = 'warm';
  else if (has(/\b(light|white)\b/i)) p.theme = 'light';
  if (has(/\b(bigger|larger|large text|big text|readability)\b/i)) p.fontSize = Math.min(26, p.fontSize + 3);
  if (has(/\b(spacing|comfortable|long hours|roomy)\b/i)) {
    p.lineHeight = Math.max(p.lineHeight, 1.9);
    p.paragraphSpacing = Math.max(p.paragraphSpacing, 22);
  }
  if (has(/\b(serif|monospace)\b/i)) p.fontFamily = has(/monospace/i) ? 'mono' : has(/sans.serif/i) ? 'system' : 'serif';
  if (has(/\b(high contrast|black.and.white)\b/i)) p.contrast = 'high';
  if (has(/\b(highlight|emphasize|emphasise)\b/i)) p.highlightImportantContent = true;
  if (has(/\b(distractions?|clutter|advertisements?|ads)\b/i)) p.hideDistractions = true;
  if (has(/\b(animations?|motion)\b/i)) p.reduceAnimations = true;
  if (has(/\b(?:keep|show)\s+(?:the\s+)?(?:ads|sidebars|advertisements)\b/i)) p.hideDistractions = false;
  if (has(/\b(?:no|turn off)\s+highlight(?:ing|s)?\b/i)) p.highlightImportantContent = false;
  if (has(/\b(?:keep|allow)\s+(?:the\s+)?animations?\b/i)) p.reduceAnimations = false;
  const size = prompt.match(/\b(\d{2})\s*px\s*(?:text|font)/i)?.[1]
    ?? prompt.match(/\b(?:font|text)(?: size)?\s+(?:to\s+)?(\d{2})\s*px\b/i)?.[1];
  if (size && Number(size) >= 14 && Number(size) <= 26) p.fontSize = Number(size);
  return p;
}
