import DOMPurify from 'dompurify';

const LAYOUT_TAGS = [
  'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'b', 'i', 'u', 'small', 'mark',
  'code', 'pre', 'kbd', 'blockquote', 'hr', 'br', 'a', 'button', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col', 'figure', 'figcaption',
  'section', 'nav', 'header', 'footer', 'main', 'article', 'aside', 'details', 'summary',
];
const SVG_TAGS = ['svg', 'path', 'g', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'title'];
const SVG_ATTRS = [
  'viewbox', 'd', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'cx', 'cy', 'r',
  'rx', 'ry', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'width', 'height', 'points', 'xmlns', 'transform', 'opacity',
];
const AI_ATTRS = ['class', 'id', 'href', 'title', 'role', 'colspan', 'rowspan', 'open', 'data-ref', 'aria-label', 'aria-hidden', 'aria-current', ...SVG_ATTRS];
const DANGEROUS_TAGS = [
  'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'form', 'input', 'select', 'textarea',
  'link', 'meta', 'base', 'template', 'foreignobject', 'use', 'noscript', 'portal', 'animate', 'set',
];
const URL_ATTRS = ['href', 'src', 'xlink:href', 'action', 'formaction', 'srcset', 'poster', 'background'];
const SAFE_URL = /^(?:https?:|mailto:|#|\/|\.{0,2}\/|[^:]*$)/i;

/**
 * Second, independent pass after DOMPurify (fail closed): removes any element not
 * allowed, every on* handler, inline styles and unsafe URLs. Cheap, and it keeps us
 * safe even if the sanitizer misbehaves in some environment.
 */
export function enforce(root: ParentNode, isAllowedTag: (tag: string) => boolean, allowedAttrs?: Set<string>): void {
  for (const el of Array.from(root.querySelectorAll('*'))) {
    if (!el.isConnected && !root.contains(el)) continue;
    const tag = el.localName.toLowerCase();
    if (!isAllowedTag(tag)) {
      el.remove();
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.replace(/[\u0000- ]/g, '');
      const bad =
        name.startsWith('on') ||
        name === 'style' ||
        name.startsWith('data-reform-') ||
        (allowedAttrs && !allowedAttrs.has(name) && !name.startsWith('aria-')) ||
        (URL_ATTRS.includes(name) && !SAFE_URL.test(value));
      if (bad) el.removeAttribute(attr.name);
    }
  }
}

function purifier(doc: Document) {
  const purify = DOMPurify(doc.defaultView as unknown as Window & typeof globalThis);
  if (!purify.isSupported) throw new Error('HTML sanitizer unavailable; refusing to render AI output.');
  return purify;
}

/** AI layout HTML: a small allow-list, no handlers, no scripts, no forms. */
export function sanitizeAiHtml(html: string, doc: Document = document): DocumentFragment {
  const frag = purifier(doc).sanitize(html, {
    ALLOWED_TAGS: [...LAYOUT_TAGS, ...SVG_TAGS],
    ALLOWED_ATTR: AI_ATTRS,
    FORBID_TAGS: DANGEROUS_TAGS,
    ALLOW_DATA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    RETURN_DOM_FRAGMENT: true,
  }) as unknown as DocumentFragment;
  const allowed = new Set([...LAYOUT_TAGS, ...SVG_TAGS.map((t) => t.toLowerCase())]);
  enforce(frag, (t) => allowed.has(t), new Set(AI_ATTRS));
  return frag;
}

const CLONE_FORBIDDEN = new Set([...DANGEROUS_TAGS, 'button', 'audio', 'video']);

/** A static copy of an original page node (MathML and SVG allowed, nothing interactive). */
export function sanitizeClone(el: Element, doc: Document = document): DocumentFragment {
  const frag = purifier(doc).sanitize(el.outerHTML, {
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    FORBID_TAGS: [...CLONE_FORBIDDEN],
    FORBID_ATTR: ['style', 'tabindex', 'contenteditable', 'autofocus'],
    RETURN_DOM_FRAGMENT: true,
  }) as unknown as DocumentFragment;
  enforce(frag, (t) => !CLONE_FORBIDDEN.has(t));
  return frag;
}
