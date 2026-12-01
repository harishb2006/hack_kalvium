import { CONTENT_SELECTORS, markWithin } from '../engine/marker';
import { findGenericRoot, markGenericPage } from './generic';
import type { Adapter } from './types';

/** LeetCode's problem text container (stable data attribute, unlike its Tailwind classes). */
const DESCRIPTION = '[data-track-load="description_content"]';
/** Each pane of the split layout. Frame marking stops here so the editor and top bar stay untouched. */
const PANE = '.flexlayout__tab';

const T = 'html[data-reform-theme]';

const CSS = `
${T} [data-reform-role="content"] :is(.example-block, .example-io) {
  background: transparent !important; color: inherit !important; border-color: var(--r-border) !important; }
${T} [data-reform-role="content"] .example-block {
  border-left: 3px solid var(--r-border) !important; padding-left: calc(var(--r-space) * 1.5) !important; }
${T} [data-reform-role="content"] .example-io { font-family: var(--r-mono) !important; font-size: 0.9em !important; }
${T} [data-reform-role="content"] ${DESCRIPTION} :is(strong.example, .example) { font-size: calc(var(--r-size) * 1.05) !important; }
${T} [data-reform-role="content"] img { border-radius: var(--r-radius); }
`;

/**
 * LeetCode is a React app with a split-pane layout (description | editor).
 * REFORM themes the reading pane only: the code editor (Monaco), the toolbar
 * and LeetCode's own controls are never touched.
 */
export const leetcodeAdapter: Adapter = {
  id: 'leetcode',
  matches(url) {
    const h = url.hostname;
    return h === 'leetcode.com' || h.endsWith('.leetcode.com') || h === 'leetcode.cn' || h.endsWith('.leetcode.cn');
  },
  findContentRoot(doc) {
    const desc = doc.querySelector(DESCRIPTION);
    if (!desc) return findGenericRoot(doc); // discuss/blog pages etc.
    // Prefer the closest wrapper that also holds the problem's title link (title + tags +
    // description together). Links *inside* the description don't count.
    const pane = desc.closest(PANE);
    for (let el = desc.parentElement; el && el !== pane && el !== doc.body; el = el.parentElement) {
      const titleLink = Array.from(el.querySelectorAll('a[href*="/problems/"]')).some((a) => !desc.contains(a));
      if (titleLink) return el;
    }
    return desc;
  },
  mark(scope) {
    markWithin(scope, CONTENT_SELECTORS);
  },
  markPage: markGenericPage,
  frameBoundary: PANE,
  extraCss: CSS,
};
