import { z } from 'zod';
import { LIMITS } from '../config';
import { PRESET_IDS, getPreset, type Theme, type Tokens } from '../themes/presets';
import { scopeCss } from './scoper';

// No eval-based fast path: extension CSP forbids it and AMO flags it.
z.config({ jitless: true });

const color = z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/);
const font = z.string().trim().max(160).regex(/^[\w\s,"'.-]+$/);
const px = (min: number, max: number) =>
  z.string().trim().regex(/^\d+(\.\d+)?px$/).refine((v) => {
    const n = parseFloat(v);
    return n >= min && n <= max;
  });
const ch = (min: number, max: number) =>
  z.string().trim().regex(/^\d+(\.\d+)?ch$/).refine((v) => {
    const n = parseFloat(v);
    return n >= min && n <= max;
  });

/** One validator per token; a token that fails is dropped and the base preset's value is used. */
export const TOKEN_VALIDATORS: { [K in keyof Tokens]: z.ZodType<Tokens[K]> } = {
  bg: color, surface: color, text: color, muted: color, accent: color, border: color, codeBg: color,
  font, monoFont: font,
  size: px(14, 24),
  line: z.coerce.number().min(1.3).max(2.0),
  width: ch(50, 100),
  radius: px(0, 32),
  space: px(4, 16),
};

export const RestyleSchema = z.object({
  base: z.string().optional(),
  name: z.string().optional(),
  tokens: z.record(z.string(), z.unknown()).optional(),
  extraCss: z.string().optional(),
  summary: z.string().optional(),
});

export const RebuildSchema = z.object({
  html: z.string().min(1).max(LIMITS.rebuildHtml),
  css: z.string().max(LIMITS.rebuildCss * 3).optional().default(''),
});
export type Rebuild = z.infer<typeof RebuildSchema>;

/** Models like to wrap JSON in prose or ``` fences; take the outermost object. */
export function parseJsonLoose(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('The AI reply contained no JSON.');
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error('The AI reply was not valid JSON.');
  }
}

const clean = (s: string | undefined, max: number) => (s ?? '').replace(/[<>{}]/g, '').trim().slice(0, max);

export type RestyleResult = { theme: Theme; summary: string; rejected: string[] };

export function restyleToTheme(text: string): RestyleResult {
  const parsed = RestyleSchema.safeParse(parseJsonLoose(text));
  if (!parsed.success) throw new Error('The AI reply did not match the restyle format.');
  const data = parsed.data;
  const baseId = data.base && PRESET_IDS.includes(data.base) ? data.base : 'minimal';
  const base = getPreset(baseId)!;
  const tokens: Tokens = { ...base.tokens };
  const rejected: string[] = [];
  for (const [key, value] of Object.entries(data.tokens ?? {})) {
    const validator = TOKEN_VALIDATORS[key as keyof Tokens];
    const result = validator?.safeParse(value);
    if (result?.success) (tokens as Record<string, unknown>)[key] = result.data;
    else rejected.push(key);
  }
  const extraCss = scopeCss(data.extraCss ?? '', {
    scope: 'html[data-reform-theme="ai"]',
    maxChars: LIMITS.extraCss,
    important: true,
    cosmeticOnly: true,
  });
  return {
    theme: { id: 'ai', name: clean(data.name, 40) || 'AI theme', base: baseId, tokens, focus: base.focus, extraCss },
    summary: clean(data.summary, 200),
    rejected,
  };
}

export function parseRebuild(text: string): Rebuild {
  const parsed = RebuildSchema.safeParse(parseJsonLoose(text));
  if (!parsed.success) throw new Error('The AI reply did not match the rebuild format.');
  return parsed.data;
}
