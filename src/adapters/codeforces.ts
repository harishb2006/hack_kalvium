import { CONTENT_SELECTORS, markWithin } from '../engine/marker';
import { findGenericRoot, markGenericPage, scoreContentRoot } from './generic';
import type { Adapter } from './types';

/** Problem statements first, then blog posts / editorials (both use .ttypography). */
const ROOTS = ['.problem-statement', '.ttypography'];

const T = 'html[data-reform-theme]';

/**
 * Rating colours must keep their meaning in every theme. Each rank colour is mixed
 * with the theme's text colour: same hue, but readable on light and dark backgrounds.
 * Doubled classes give enough specificity to beat REFORM's generic link colours.
 */
const RANK_COLORS: [string, string][] = [
  ['user-black', '#000000'], ['user-gray', '#808080'], ['user-green', '#008000'], ['user-cyan', '#03a89e'], ['user-blue', '#0000ff'],
  ['user-violet', '#aa00aa'], ['user-orange', '#ff8c00'], ['user-red', '#ff0000'], ['user-legendary', '#ff0000'],
];
const RANK_CSS = RANK_COLORS.map(([cls, color]) => {
  const share = cls === 'user-black' ? 15 : 72; // black = unrated: stay close to the text colour
  return `${T} .rated-user.rated-user.${cls}.${cls} { color: color-mix(in srgb, ${color} ${share}%, var(--r-text)) !important; }`;
}).join('\n');

/**
 * Codeforces is server-rendered with a fixed set of widgets: "roundbox" side
 * boxes, a menu box, sample-test boxes and data tables. They have their own
 * white backgrounds, so they get the theme's surface colours here; otherwise
 * dark themes would leave light text on white boxes.
 */
const CSS = `
${T} :is(.roundbox, .roundbox .titled, .roundbox .caption, .menu-box, .second-level-menu, .sidebox, .lang-chooser) {
  background-color: var(--r-surface) !important; color: var(--r-text) !important; border-color: var(--r-border) !important; }
${T} :is(.roundbox, .menu-box, .second-level-menu, .sidebox, #header, #footer) a { color: var(--r-accent) !important; }
${T} .roundbox :is(.top-links, .bottom-links, .corner, .lt, .rt, .lb, .rb, .ilt, .irt) { background: transparent !important; }
${T} :is(.datatable, .datatable table, .datatable td, .datatable th, .datatable tr.dark td) {
  background-color: transparent !important; color: var(--r-text) !important; border-color: var(--r-border) !important; }
${T} .datatable th { background-color: var(--r-surface) !important; }
${T} .datatable > div { background-color: transparent !important; }
${T} .datatable a:not(.rated-user):not(#_) { color: var(--r-accent) !important; }
${T} .verdict-accepted:not(#_) { color: color-mix(in srgb, #00a000 70%, var(--r-text)) !important; }
${T} :is(.verdict-rejected, .verdict-failed):not(#_) { color: color-mix(in srgb, #0000aa 45%, var(--r-text)) !important; }
${T} .verdict-waiting:not(#_) { color: var(--r-muted) !important; }
${T} [data-reform-role="content"] .header { text-align: center; }
${T} [data-reform-role="content"] .header .title { font-size: calc(var(--r-size) * 1.6) !important; margin-top: 0 !important; }
${T} [data-reform-role="content"] .property-title { color: var(--r-muted) !important; }
${T} [data-reform-role="content"] :is(.time-limit, .memory-limit, .input-file, .output-file) { color: var(--r-muted) !important; }
${T} [data-reform-role="content"] .section-title { font-size: calc(var(--r-size) * 1.2) !important; font-weight: 700 !important; }
${T} [data-reform-role="content"] .sample-test {
  border: 1px solid var(--r-border) !important; border-radius: var(--r-radius) !important; overflow: hidden; background: transparent !important; }
${T} [data-reform-role="content"] .sample-test :is(.input, .output) { border: 0 !important; background: transparent !important; }
${T} [data-reform-role="content"] .sample-test .title {
  background: var(--r-surface) !important; color: var(--r-muted) !important; font-family: var(--r-font) !important;
  padding: calc(var(--r-space) * 0.75) calc(var(--r-space) * 1.5) !important; margin: 0 !important; border: 0 !important; }
${T} [data-reform-role="content"] .sample-test pre[data-reform-role="code"] { border: 0 !important; border-radius: 0 !important; margin: 0 !important; }
${T} [data-reform-role="content"] .sample-test pre .test-example-line { background: transparent !important; color: inherit !important; }
${T} [data-reform-role="content"] .input-output-copier { color: var(--r-muted) !important; border-color: var(--r-border) !important; background: transparent !important; }
${T} #header img, ${T} .lang-chooser img { background: #fff; border-radius: 6px; }
${RANK_CSS}
`;

export const codeforcesAdapter: Adapter = {
  id: 'codeforces',
  matches(url) {
    const h = url.hostname;
    return h === 'codeforces.com' || h.endsWith('.codeforces.com') || h === 'codeforc.es';
  },
  findContentRoot(doc) {
    for (const sel of ROOTS) {
      const el = doc.querySelector(sel);
      if (el) return el;
    }
    const main = doc.querySelector('#pageContent');
    return (main && scoreContentRoot(doc, main)) ?? findGenericRoot(doc);
  },
  mark(scope) {
    markWithin(scope, [
      ['heading', '.header > .title, .section-title'],
      ['code', '.sample-test pre'],
      ['callout', '.note, .tutorial, .spoiler'],
      ...CONTENT_SELECTORS,
    ]);
  },
  markPage(doc) {
    markGenericPage(doc);
    if (!doc.body) return;
    markWithin(doc.body, [
      ['aside', '#sidebar'],
      ['nav', '.second-level-menu'],
    ]);
  },
  extraCss: CSS,
};
