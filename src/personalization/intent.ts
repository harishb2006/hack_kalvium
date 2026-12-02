import { z } from 'zod';
import { parseJsonLoose } from '../ai/schema';
import { PreferencesSchema } from './preferences';

export const INTENT_SYSTEM = `You are REFORM's webpage personalization assistant.
Translate the user's reading preferences into one JSON object adhering to the schema below.
The input includes their current preferences. Keep preferences that the user did not ask to change,
unless they request a different reading mode, in which case adapt to that mode.
Study suits textbook reading and emphasizes existing concepts. Focus suits quiet, minimal reading.
Research suits information density and visible references. Width, font size and paragraph spacing are in pixels.
Reply with JSON only, with every required field, and include no CSS, HTML or JavaScript.
${JSON.stringify(z.toJSONSchema(PreferencesSchema))}`;

export function parseIntent(text: string) {
  return PreferencesSchema.parse(parseJsonLoose(text));
}
