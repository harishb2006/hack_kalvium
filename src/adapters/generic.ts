import { LIMITS } from '../config';
import { CONTENT_SELECTORS, PAGE_SELECTORS, markEl, markWithin } from '../engine/marker';
import type { Adapter } from './types';

const SEMANTIC_ROOTS = ['main', '[role="main"]', 'article', '[role="article"]'];
const NON_READING = '[hidden], [inert], [aria-hidden="true"], nav, aside, form, dialog, [role="navigation"], [role="complementary"], [role="dialog"]';

function isVisibleCandidate(el: Element): boolean {
  if (el.closest(NON_READING)) return false;
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  return style?.display !== 'none' && style?.visibility !== 'hidden' && style?.visibility !== 'collapse';
}

export function textLength(el: Element): number {
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim().length;
}

/** Paragraph-text score per element: each <p> adds its length to all ancestors. */
function paragraphScores(start: Element): Map<Element, number> {
  const scores = new Map<Element, number>();
  const paragraphs = start.querySelectorAll('p');
  for (let index = 0; index < Math.min(paragraphs.length, LIMITS.analyzerMaxElements); index++) {
    const paragraph = paragraphs[index]!;
    if (paragraph.closest(NON_READING)) continue;
    const len = textLength(paragraph);
    if (len < 25) continue;
    for (let el = paragraph.parentElement; el; el = el.parentElement) {
      scores.set(el, (scores.get(el) ?? 0) + len);
      if (el === start) break;
    }
  }
  return scores;
}

/**
 * Start at `start` (default <body>) and keep descending into the child that holds
 * most of the paragraph text, as long as it still holds ≥ 70% of it. Elements
 * containing a <nav> are penalised so we stop above the article, not around the menu.
 */
export function scoreContentRoot(doc: Document, start: Element | null = doc.body): Element | null {
  if (!start) return null;
  const scores = paragraphScores(start);
  let current = start;
  if (!scores.get(current)) return null;
  for (;;) {
    const total: number = scores.get(current) ?? 0;
    let best: Element | null = null;
    let bestScore = 0;
    for (const child of Array.from(current.children)) {
      const raw = scores.get(child) ?? 0;
      const score = child.querySelector('nav') ? raw * 0.8 : raw;
      if (score > bestScore && isVisibleCandidate(child)) [best, bestScore] = [child, score];
    }
    if (!best || bestScore < total * 0.7) return current === doc.body ? null : current;
    current = best;
  }
}

/**
 * <main>/<article> often wrap toolbars and side panels too (e.g. Wikipedia), and
 * narrowing those to a reading column breaks the site's grid. So refine inside
 * them to the element that actually holds the article text.
 */
function refine(doc: Document, el: Element): Element {
  const inner = scoreContentRoot(doc, el);
  return inner && textLength(inner) >= LIMITS.minRootText ? inner : el;
}

export function findGenericRoot(doc: Document): Element | null {
  for (const sel of SEMANTIC_ROOTS) {
    for (const el of doc.querySelectorAll(sel)) {
      if (isVisibleCandidate(el) && textLength(el) >= LIMITS.minRootText) return refine(doc, el);
    }
  }
  const scored = scoreContentRoot(doc);
  return scored && textLength(scored) >= LIMITS.minRootText ? scored : null;
}

export const genericAdapter: Adapter = {
  id: 'generic',
  matches: () => true,
  findContentRoot: findGenericRoot,
  mark: (scope) => markWithin(scope, CONTENT_SELECTORS),
  markPage: markGenericPage,
};

/**
 * Page chrome plus the page title: an <h1> outside the root (e.g. Wikipedia's
 * title bar) still needs heading colours, or it disappears on dark themes.
 */
export function markGenericPage(doc: Document): void {
  if (!doc.body) return;
  markWithin(doc.body, PAGE_SELECTORS);
  doc.querySelectorAll('h1').forEach((h) => {
    if (h.closest('nav, [role="banner"]')) return;
    const header = h.closest('header');
    // A <header> inside <main>/<article> is the article's title bar, not the site banner.
    if (header && !header.closest('main, article, [role="main"]')) return;
    markEl(h, 'heading');
  });
}

/**
 * Ancestors of the root take the theme background so it reaches the page edges.
 * With a `boundary` selector, marking stops at (and includes) that ancestor.
 */
export function markFrame(root: Element, boundary?: string): void {
  for (let el = root.parentElement; el && el !== root.ownerDocument.body; el = el.parentElement) {
    markEl(el, 'frame');
    if (boundary && el.matches(boundary)) return;
  }
}
