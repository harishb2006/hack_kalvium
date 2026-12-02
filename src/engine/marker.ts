import type { Role } from '../messages';

export const ROLE_ATTR = 'data-reform-role';
export const REF_ATTR = 'data-reform-ref';
/** Hosts of REFORM's own UI (TOC, overlay, highlight). Never marked or observed. */
export const UI_ATTR = 'data-reform-ui';

export type RoleSelectors = [Role, string][];

/** Roles inside the content root. First match wins, so order matters. */
export const CONTENT_SELECTORS: RoleSelectors = [
  ['heading', 'h1, h2, h3, h4, h5, h6'],
  ['code', 'pre'],
  ['table', 'table'],
  ['callout', 'blockquote, .note, .warning, .tip, .callout, .admonition, [role="note"]'],
  ['nav', 'nav'],
  ['aside', 'aside'],
  ['interactive', 'a, button, input, select, textarea, [role="button"], [onclick], [tabindex]'],
];

/** Page chrome, marked anywhere in the document. */
export const PAGE_SELECTORS: RoleSelectors = [
  ['nav', 'nav, [role="navigation"]'],
  ['aside', 'aside, [role="complementary"]'],
];

export function isReformUi(el: Element): boolean {
  return !!el.closest(`[${UI_ATTR}]`) || el.id === 'reform-style';
}

export function markEl(el: Element, role: Role): void {
  if (!el.hasAttribute(ROLE_ATTR) && !isReformUi(el)) el.setAttribute(ROLE_ATTR, role);
}

/** Mark `scope` itself and every descendant that matches a selector. */
export function markWithin(scope: Element, selectors: RoleSelectors): void {
  for (const [role, sel] of selectors) {
    if (scope.matches(sel)) markEl(scope, role);
    scope.querySelectorAll(sel).forEach((el) => markEl(el, role));
  }
}

export function clearMarks(doc: Document): void {
  doc.querySelectorAll('[data-reform-kalvium-prose]').forEach((el) => el.removeAttribute('data-reform-kalvium-prose'));
  doc.querySelectorAll(`[${ROLE_ATTR}]`).forEach((el) => el.removeAttribute(ROLE_ATTR));
}

export function clearRefs(doc: Document): void {
  doc.querySelectorAll(`[${REF_ATTR}]`).forEach((el) => el.removeAttribute(REF_ATTR));
}
