import { LIMITS } from '../config';
import { ROLES, type PageStats, type Role } from '../messages';
import { ROLE_ATTR } from './marker';

const TEXT_TAGS = 'p, li, td, th, dd, dt, span, a, label, small, figcaption, blockquote, h1, h2, h3, h4, h5, h6';

function hasOwnText(el: Element): boolean {
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3 && (n.textContent ?? '').trim()) return true;
  }
  return false;
}

export function analyze(doc: Document, win: Window): PageStats {
  const roles = Object.fromEntries(ROLES.map((r) => [r, 0])) as Record<Role, number>;
  doc.querySelectorAll(`[${ROLE_ATTR}]`).forEach((el) => {
    const r = el.getAttribute(ROLE_ATTR) as Role;
    if (r in roles) roles[r]++;
  });

  let smallText = 0;
  let overflow = 0;
  const viewport = win.innerWidth || doc.documentElement.clientWidth;
  const els = Array.from(doc.body?.querySelectorAll(TEXT_TAGS) ?? []).slice(0, LIMITS.analyzerMaxElements);
  for (const el of els) {
    if (!hasOwnText(el)) continue;
    const size = parseFloat(win.getComputedStyle(el).fontSize);
    if (size && size < 14) smallText++;
  }
  const blocks = Array.from(doc.body?.querySelectorAll('div, table, pre, img, section, article, main') ?? []).slice(
    0,
    LIMITS.analyzerMaxElements,
  );
  for (const el of blocks) {
    if (viewport && el.getBoundingClientRect().width > viewport + 1) overflow++;
  }
  return { roles, smallText, overflow };
}
