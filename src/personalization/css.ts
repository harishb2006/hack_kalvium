import experienceCss from './experience.css?inline';
import { safeThemeId, type Theme } from '../themes/presets';

const PROTECTED = 'nav, form, header, footer, main, article, a[href], area[href], button, input, select, textarea, label, iframe, video, audio, canvas, svg, details, summary, dialog, [role]:not([role="complementary"]), [tabindex], [onclick], [contenteditable]';
const AD = ':is(div, aside, section):is([data-ad-slot], [data-ad-client], [aria-label="Advertisement" i], [aria-label="Sponsored ad" i])';
const OPTIONAL_ASIDE = ':is(aside, [role="complementary"]):is([aria-label="Related articles" i], [aria-label="Recommended articles" i], [aria-label="Sponsored content" i])';

export function buildExperienceCss(theme: Theme): string {
  const p = theme.preferences!;
  const scope = `html[data-reform-theme="${safeThemeId(theme.id)}"]`;
  const content = `${scope} [data-reform-role="content"]`;
  const reading = ':not(:is(nav, aside, form, [role="navigation"], [role="complementary"], [role="dialog"], [contenteditable]) *)';
  return [
    experienceCss,
    `${scope} { --r-scheme: ${p.theme === 'dark' ? 'dark' : 'light'}; }`,
    p.hideDistractions && `${scope}:has([data-reform-role="content"]) :is(${AD}, ${OPTIONAL_ASIDE}):not(:is(${PROTECTED})):not(:has(:not(div, aside, section, span, p, img, picture, source, br, ul, ol, li, strong, em, small), ${PROTECTED})):not(:has([data-reform-role="content"])):not([data-reform-role="content"]):not(:is(nav, header, footer, form, [contenteditable], [role="navigation"], [role="dialog"], [role="alertdialog"], [role="search"]) *) { display: none !important; }`,
    p.reduceAnimations && `${content} :is(p, h1, h2, h3, h4, h5, h6, figcaption)${reading} { animation: none !important; transition: none !important; }`,
    p.highlightImportantContent && `${content} :is(p, dd, li, dt)${reading} :is(strong, b, dfn) { background-color: color-mix(in srgb, var(--r-accent) 14%, var(--r-bg)) !important; color: var(--r-text) !important; border-radius: 0.18em; }`,
    p.highlightImportantContent && p.mode === 'research' && `${content} > p:nth-child(1 of p:not(:empty, [hidden], [aria-hidden="true"])) { border-inline-start: 2px solid var(--r-accent) !important; padding-inline-start: 0.75em !important; }`,
    p.highlightImportantContent && p.mode === 'research' && `${content} :is(sup.reference, cite, [role="doc-biblioref"], [role="doc-endnote"])${reading} { background-color: var(--r-surface) !important; color: var(--r-text) !important; border-block-end: 2px solid var(--r-accent) !important; }`,
  ].filter(Boolean).join('\n');
}
