import { safeThemeId } from './presets';

const readingRoot = 'html[data-reform-theme] [data-reform-role="content"]';
const widgets = ':is(form, fieldset, nav, aside, details, button, [role="button"], [role="group"], [role="radiogroup"], [role="dialog"])';
const withControls = ':has(:is(button, input, textarea, select, [role="button"], [contenteditable]))';
const prose = `:is(p, [role="paragraph"], blockquote):not(${widgets} *):not(${withControls})`;

export const kalviumCss = `
${readingRoot} ${prose} {
  font-family: var(--r-font);
  font-size: var(--r-size);
  line-height: var(--r-line);
  text-wrap: pretty;
}

${readingRoot} p:not(${widgets} *):not(${withControls}) {
  max-inline-size: min(100%, var(--r-width));
}

${readingRoot} blockquote:not(${widgets} *):not(${withControls}) {
  background-color: var(--r-surface);
  color: var(--r-text);
  border-inline-start: 3px solid var(--r-accent);
  border-radius: var(--r-radius);
  padding: var(--r-space) calc(var(--r-space) * 2);
}

${readingRoot} blockquote:not(${widgets} *):not(${withControls}) p {
  color: inherit;
}

${readingRoot} ${prose}::selection {
  background-color: color-mix(in srgb, var(--r-accent) 24%, Canvas);
  color: CanvasText;
}

${readingRoot} a[href]:focus-visible {
  outline-color: var(--r-accent);
}
`;

const profileRoot = 'html[data-reform-theme^="experience-"] [data-reform-role="content"]';
const activity = ':is(form, fieldset, nav, aside, details, dialog, button, label, [role="button"], [role="group"], [role="radiogroup"], [role="dialog"], [contenteditable]:not([contenteditable="false" i]))';
const controls = ':is(input, button, select, textarea, iframe, video, audio, [role="button"], [role="radio"], [role="checkbox"], [contenteditable]:not([contenteditable="false" i]))';
const text = `:not(${activity}, ${activity} *):not(:has(${controls}))`;

export function kalviumProfileCss(highlight: boolean, reduceMotion: boolean): string {
  return `
${profileRoot} :is(p, [role="paragraph"], [data-reform-kalvium-prose], blockquote, li, dd, dt, td)${text} {
  font-family: var(--r-font) !important;
  font-size: var(--r-size) !important;
  line-height: var(--r-line) !important;
}
${profileRoot} :is(p, [role="paragraph"], [data-reform-kalvium-prose], blockquote)${text} {
  margin-block-end: var(--r-space) !important;
  background-color: var(--r-bg) !important;
  color: var(--r-text) !important;
  box-decoration-break: clone;
}
${profileRoot} :is(p, [role="paragraph"], [data-reform-kalvium-prose])${text} {
  max-inline-size: min(100%, var(--r-width)) !important;
  padding: 0.15em 0.35em;
  border-radius: 0.25em;
}
${profileRoot} :is(h1, h2, h3, [role="heading"])${text} {
  font-family: var(--r-font) !important;
  line-height: 1.25 !important;
  text-wrap: balance;
}
${profileRoot} :is(p, [role="paragraph"], [data-reform-kalvium-prose], blockquote)${text} :is(a[href], em, strong, b, dfn) {
  color: inherit !important;
}
${highlight ? `
${profileRoot} :is(p, [role="paragraph"], [data-reform-kalvium-prose], blockquote)${text} :is(strong, b, dfn, cite) {
  background-color: var(--r-surface) !important;
  box-shadow: inset 0 -2px var(--r-accent);
}
html[data-reform-theme="experience-research"] [data-reform-role="content"] :is(h2, h3)${text} {
  text-decoration: underline var(--r-accent);
  text-underline-offset: 0.22em;
}` : ''}
${reduceMotion ? `
${profileRoot} :is(p, [role="paragraph"], [data-reform-kalvium-prose], blockquote, h1, h2, h3)${text} {
  animation: none !important;
  transition: none !important;
}` : ''}
`;
}

export function kalviumDarkCss(themeId: string): string {
  const root = `html[data-reform-theme="${safeThemeId(themeId)}"] [data-reform-role="content"]`;
  const readingBlock = ':is(p, [role="paragraph"], [data-reform-kalvium-prose], blockquote, li, dt, dd, pre, th, td, figcaption, h1, h2, h3, h4, [role="heading"])';
  return `
${root}${text} {
  background-color: var(--r-bg) !important;
  color: var(--r-text) !important;
}
${root} :is(section, article, div)${text}:has(${readingBlock}) {
  background-color: var(--r-surface) !important;
  color: var(--r-text) !important;
}
${root} ${readingBlock}${text} {
  background-color: var(--r-bg) !important;
  color: var(--r-text) !important;
}
${root} ${readingBlock}${text} :is(span, em, strong, b, i, small, code, cite, a[href])${text} {
  color: inherit !important;
  background-color: transparent !important;
}
${root} ${readingBlock}${text} a[href] {
  color: var(--r-accent) !important;
}
`;
}

// Livebooks authors use inline styles for callouts, labels and comparison cards.
function kalviumPaletteCss(root: string, scheme: 'dark' | 'light', panels = scheme === 'dark'): string {
  return `
${root} {
  color-scheme: ${scheme};
  background: var(--r-bg) !important;
  color: var(--r-text) !important;
}
${root} :is(div, section, article, header, p, [role="paragraph"], [data-reform-kalvium-prose], h1, h2, h3, h4, li, dt, dd, blockquote, table, thead, tbody, tr, th, td, figure, figcaption, span, strong, b, small, em, i, cite, code)${text} {
  background-color: transparent !important;
  color: var(--r-text) !important;
  border-color: var(--r-border) !important;
}
${panels ? `
${root} :is(div, section, article, blockquote, table, tr, th, td)[style*="background" i]${text},
${root} :is(pre, blockquote, th)${text} {
  background-color: var(--r-surface) !important;
}
` : ''}
${root} :is(a[href], a[href] :where(span, strong, em))${text} {
  color: var(--r-accent) !important;
}
`;
}

export const kalviumShadowDarkCss = kalviumPaletteCss(':host .prose', 'dark');

function kalviumPaperCss(root: string): string {
  return kalviumPaletteCss(root, 'light', true) + `
${root} :is(p, [role="paragraph"], [data-reform-kalvium-prose], li, dd, td, blockquote)${text} {
  font-family: var(--r-font) !important;
  font-size: var(--r-size) !important;
  line-height: var(--r-line) !important;
}
${root} :is(p, [role="paragraph"], [data-reform-kalvium-prose])${text} {
  max-inline-size: min(100%, var(--r-width));
}
${root} :is(h1, h2, h3, h4, [role="heading"])${text} {
  font-family: Georgia, Cambria, serif !important;
  line-height: 1.25 !important;
  text-wrap: balance;
}
${root} :is(blockquote, pre)${text} {
  background-color: var(--r-code-bg) !important;
  border-inline-start: 3px solid var(--r-accent) !important;
}
${root} a[href]${text} {
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
`;
}

export const kalviumReadingStyles = new Map([
  ['kalvium-paper', kalviumPaperCss],
  ['kalvium-notes', kalviumNotesCss],
  ['minimal-reader', kalviumNotesCss],
]);

function kalviumNotesCss(root: string): string {
  return kalviumPaletteCss(root, 'light') + `
${root} {
  box-sizing: border-box;
  max-inline-size: min(100%, var(--r-width));
  margin-inline: auto;
}
${root} :is(div, section, article, header, p, [role="paragraph"], [data-reform-kalvium-prose],
  blockquote, figure, pre, table, thead, tbody, tr, th, td, span)${text} {
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
${root} :is(p, [role="paragraph"], [data-reform-kalvium-prose], li, dd, td, blockquote)${text} {
  font-family: var(--r-font) !important;
  font-size: var(--r-size) !important;
  line-height: var(--r-line) !important;
}
${root} :is(h1, h2, h3, h4, [role="heading"])${text} {
  font-family: var(--r-font) !important;
  line-height: 1.25 !important;
  text-wrap: balance;
}
${root} :is(h2, h3)${text} {
  margin-block: 1.5em 0.5em;
}
${root} blockquote${text} {
  margin-inline: 0;
  padding-inline: 0;
  font-style: italic;
}
${root} :is(th, td)${text} {
  border-block-end: 1px solid var(--r-border) !important;
}
${root} img {
  max-inline-size: 100%;
  block-size: auto;
}
${root} a[href]${text} {
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
`;
}

export function kalviumUnitPaletteCss(themeId: string): string {
  const page = `html[data-reform-theme="${safeThemeId(themeId)}"]`;
  const content = '[id^="lesson-"] .mdx-content';
  const unit = '[id^="lesson-"]:has(.mdx-content)';
  const viewer = `div[class~="fixed"][class~="inset-0"]:has(${content})`;
  return `
${page} ${viewer},
${page} ${viewer} :is(div, section):has(${content}),
${page} ${unit} {
  background-color: var(--r-bg) !important;
}
${page} ${unit} > :is(h1, h2, h3),
${page} ${unit} > :not(.mdx-content):has(:is(h1, h2, h3)) :is(h1, h2, h3) {
  color: var(--r-text) !important;
}
`;
}
