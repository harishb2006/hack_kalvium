import { LIMITS } from '../config';
import { REF_ATTR, clearRefs, isReformUi } from '../engine/marker';

export type OutlineNode =
  | { ref: string; type: 'heading'; level: number; text: string }
  | { ref: string; type: 'paragraph' | 'callout' | 'text' | 'math' | 'image'; text: string }
  | { ref: string; type: 'code'; lang?: string; text: string }
  | { ref: string; type: 'list'; ordered: boolean; items: string[] }
  | { ref: string; type: 'table'; rows: number; cols: number; header: string[] }
  | { ref: string; type: 'button' | 'input'; text: string; interactive: true }
  | { ref: string; type: 'link'; text: string };

export type Outline = { nodes: OutlineNode[]; json: string; truncated: boolean };

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'CANVAS', 'HEAD', 'META', 'LINK']);
const CALLOUT_SEL = 'blockquote, .note, .warning, .tip, .callout, .admonition, [role="note"]';
const BUTTON_SEL = 'button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]';

export const squash = (s: string | null | undefined, max: number = LIMITS.nodeText) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

export function isHidden(el: Element): boolean {
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return true;
  if (el.tagName === 'INPUT' && el.getAttribute('type') === 'hidden') return true;
  const view = el.ownerDocument.defaultView;
  const style = view?.getComputedStyle(el);
  return style?.display === 'none' || style?.visibility === 'hidden';
}

export const PRIVATE_CONTENT = 'script, style, noscript, template, [inert], input, select, textarea, [contenteditable], [role="textbox"], [role="searchbox"], [hidden], [aria-hidden="true"]';

function outlineText(element: Element): string {
  if (element.matches(PRIVATE_CONTENT)) return '';
  if (!element.querySelector(PRIVATE_CONTENT)) return element.textContent ?? '';
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let result = '';
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.parentElement?.closest(PRIVATE_CONTENT)) result += text.textContent ?? '';
  }
  return result;
}

/** Visible label for a form control. Never its value (hard rule: no input values). */
export function controlLabel(el: Element, localButtonText = true): string {
  const doc = el.ownerDocument;
  const aria = el.getAttribute('aria-label');
  if (aria) return squash(aria, 120);
  const id = el.getAttribute('id');
  const forLabel = id ? doc.querySelector(`label[for="${id.replace(/"/g, '')}"]`) : null;
  const wrap = el.closest('label');
  const label = forLabel ?? wrap;
  if (label) return squash(outlineText(label), 120);
  if (el.matches(BUTTON_SEL) && el.tagName !== 'INPUT') return squash(outlineText(el), 120);
  if (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(el.getAttribute('type') ?? '')) {
    return squash((localButtonText && el.getAttribute('value')) || el.getAttribute('type'), 60);
  }
  return squash(el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName.toLowerCase(), 80);
}

function hasOwnText(el: Element): boolean {
  return Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0);
}

function describe(el: Element, ref: string): OutlineNode | 'descend' | null {
  const tag = el.tagName;
  if (/^H[1-6]$/.test(tag)) return { ref, type: 'heading', level: Number(tag[1]), text: squash(outlineText(el)) };
  if (tag === 'P') return { ref, type: 'paragraph', text: squash(outlineText(el)) };
  if (tag === 'PRE') {
    const cls = `${el.className} ${el.querySelector('code')?.className ?? ''}`;
    const lang = cls.match(/(?:language|lang)-([\w+#-]+)/)?.[1];
    return { ref, type: 'code', ...(lang ? { lang } : {}), text: squash(outlineText(el)) };
  }
  if (tag === 'TABLE') {
    const rows = el.querySelectorAll('tr');
    const first = rows[0];
    return {
      ref, type: 'table', rows: rows.length,
      cols: first ? first.children.length : 0,
      header: first ? Array.from(first.children).slice(0, 12).map((c) => squash(outlineText(c), 40)) : [],
    };
  }
  if (tag === 'UL' || tag === 'OL') {
    if (el.querySelector('input, select, textarea, button')) return 'descend';
    const items = Array.from(el.children).filter((c) => c.tagName === 'LI').slice(0, 15).map((li) => squash(outlineText(li), 120));
    return { ref, type: 'list', ordered: tag === 'OL', items };
  }
  if (tag.toLowerCase() === 'math' || el.matches('.katex, .MathJax, mjx-container')) {
    return { ref, type: 'math', text: squash(el.getAttribute('alttext') || outlineText(el), 200) };
  }
  if (tag === 'IMG') return { ref, type: 'image', text: squash(el.getAttribute('alt') || 'image', 120) };
  if (el.matches(CALLOUT_SEL)) {
    if (el.querySelector('input, select, textarea, button')) return 'descend';
    return { ref, type: 'callout', text: squash(outlineText(el)) };
  }
  if (el.matches(BUTTON_SEL)) return { ref, type: 'button', text: controlLabel(el, false), interactive: true };
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return { ref, type: 'input', text: controlLabel(el, false), interactive: true };
  if (tag === 'A' && el.hasAttribute('href')) {
    const href = el.getAttribute('href')!;
    if (/^\s*javascript:/i.test(href)) return { ref, type: 'button', text: squash(outlineText(el), 120), interactive: true };
    return { ref, type: 'link', text: squash(outlineText(el), 120) };
  }
  if (tag === 'LABEL' && el.querySelector('input, select, textarea')) return 'descend';
  if (el.children.length === 0 || (hasOwnText(el) && !el.querySelector('p, div, ul, ol, table, pre, h1, h2, h3, h4, h5, h6, input, button, select, textarea'))) {
    const text = squash(outlineText(el));
    return text ? { ref, type: 'text', text } : null;
  }
  return 'descend';
}

/**
 * Walks the content root in document order and builds a compact outline.
 * Every node in the outline gets a matching data-reform-ref on the page.
 */
export function extractOutline(root: Element, maxChars: number = LIMITS.outlineChars): Outline {
  clearRefs(root.ownerDocument);
  const nodes: OutlineNode[] = [];
  let size = 2;
  let truncated = false;
  let n = 0;

  const visit = (el: Element): void => {
    if (truncated || SKIP.has(el.tagName) || isReformUi(el) || el.closest('[data-reform-exclude], [contenteditable], [role="textbox"], [role="searchbox"]') || isHidden(el)) return;
    const ref = `r${n + 1}`;
    const node = describe(el, ref);
    if (node === 'descend') {
      for (const child of Array.from(el.children)) visit(child);
      return;
    }
    if (!node) return;
    const len = JSON.stringify(node).length + 1;
    if (size + len > maxChars) {
      truncated = true;
      return;
    }
    n++;
    size += len;
    el.setAttribute(REF_ATTR, ref);
    nodes.push(node);
  };

  for (const child of Array.from(root.children)) visit(child);
  return { nodes, json: JSON.stringify(nodes), truncated };
}
