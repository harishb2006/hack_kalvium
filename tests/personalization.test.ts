import { describe, expect, it } from 'vitest';
import { parseIntent } from '../src/personalization/intent';
import { defaultPreferences, experienceTheme, interpretLocally, PROFILE_MODES } from '../src/personalization/preferences';

describe('reading preferences', () => {
  it('accepts each profile as bounded structured data', () => {
    for (const mode of PROFILE_MODES) {
      const preferences = defaultPreferences(mode);
      expect(parseIntent(JSON.stringify(preferences))).toEqual(preferences);
      expect(experienceTheme(preferences)).toMatchObject({
        id: `experience-${mode}`,
        tokens: { size: `${preferences.fontSize}px`, width: `${preferences.contentWidth}px` },
      });
    }
  });

  it('rejects arbitrary properties, CSS strings, invalid enums and out-of-range settings', () => {
    const base = defaultPreferences('study');
    for (const override of [
      { extraCss: 'body { display: none }' },
      { fontFamily: 'url(https://example.com/font)' },
      { theme: 'arbitrary' },
      { contentWidth: '900px' },
      { fontSize: 999 },
    ]) {
      expect(() => parseIntent(JSON.stringify({ ...base, ...override }))).toThrow();
    }
  });

  it('uses meaningful offline defaults and applies common intent modifiers', () => {
    const current = defaultPreferences('focus');
    expect(interpretLocally('I’m a student. Turn this into a clean academic study interface. Make the text comfortable to read, remove unnecessary distractions, and emphasize important concepts.', current))
      .toMatchObject({ mode: 'study', theme: 'warm', lineHeight: 1.9, hideDistractions: true, highlightImportantContent: true });
    expect(interpretLocally('Highlight citations with a dark theme and bigger text', current))
      .toMatchObject({ mode: 'research', theme: 'dark', fontSize: 21 });
    expect(interpretLocally('Make it minimal and black-and-white', defaultPreferences('study')))
      .toMatchObject({ mode: 'focus', contrast: 'high' });
  });
});
