/**
 * Makes AI-written CSS safe and scoped.
 *
 * Deliberately a small hand-written parser instead of CSSStyleSheet.replaceSync:
 * it behaves identically in Firefox and in unit tests, and it is strict — anything
 * it doesn't understand is dropped. Output contains only style rules (optionally
 * inside @media), each selector prefixed, with dangerous values removed.
 */

export type ScopeOptions = {
  /** e.g. 'html[data-reform-theme="ai"]' or ':host' */
  scope: string;
  maxChars: number;
  /** Add !important to every declaration (needed to beat base.css). */
  important?: boolean;
  /** Drop properties that can hide or move page elements (used for live restyle). */
  cosmeticOnly?: boolean;
};

const LAYOUT_PROPS = new Set([
  'display', 'position', 'visibility', 'pointer-events', 'inset', 'top', 'left', 'right', 'bottom',
  'z-index', 'transform', 'translate', 'scale', 'rotate', 'clip', 'clip-path', 'mask', 'float', 'contain',
  'content-visibility', 'opacity', 'height', 'max-height', 'overflow', 'overflow-x', 'overflow-y',
]);

const BLOCKED_VALUE = /url\s*\(|image-set|image\s*\(|expression|javascript:|vbscript:|-moz-binding|behavior\s*:|@import|<|>/i;
const PROP_RE = /^-{0,2}[a-z][a-z0-9-]*$/i;
const BLOCKED_PROPS = new Set(['behavior', '-moz-binding', 'content']);

type Block = { prelude: string; body: string };

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Splits top-level `prelude { body }` blocks; statements like `@import x;` are skipped. */
function splitBlocks(css: string): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const semi = css.indexOf(';', i);
    if (open === -1) break;
    if (semi !== -1 && semi < open && css.slice(i, semi).trim().startsWith('@')) {
      i = semi + 1; // @import url(...); @charset ...; etc.
      continue;
    }
    let depth = 1;
    let j = open + 1;
    let quote = '';
    for (; j < css.length && depth > 0; j++) {
      const c = css[j];
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
    }
    if (depth !== 0) break; // unbalanced: drop the rest
    out.push({ prelude: css.slice(i, open).trim(), body: css.slice(open + 1, j - 1) });
    i = j;
  }
  return out;
}

function splitTopLevel(s: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === sep && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(s.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}

export function scopeSelector(sel: string, scope: string): string | null {
  if (/[{}<;\\@]/.test(sel) || sel.length > 300) return null;
  const s = sel.trim();
  if (!s) return null;
  const isHost = scope.startsWith(':host');
  // Selectors that name the document root map onto the scope itself.
  const rootMatch = s.match(/^(:root|html|body)(?![\w-])(.*)$/i);
  if (rootMatch) {
    const rest = rootMatch[2] ?? '';
    if (isHost) return rest.trim() ? `${scope} ${rest.trim().replace(/^[>+~]\s*/, '')}` : scope;
    if ((rootMatch[1] ?? '').toLowerCase() === 'body') return `${scope} body${rest}`;
    return `${scope}${rest}`;
  }
  if (/^:host/.test(s)) return isHost ? s : null;
  return `${scope} ${s}`;
}

export function cleanDeclarations(body: string, important: boolean, cosmeticOnly = false): string {
  const decls: string[] = [];
  for (const raw of splitTopLevel(body, ';')) {
    const colon = raw.indexOf(':');
    if (colon < 1) continue;
    const prop = raw.slice(0, colon).trim().toLowerCase();
    let value = raw.slice(colon + 1).trim();
    if (!PROP_RE.test(prop) || BLOCKED_PROPS.has(prop)) continue;
    if (cosmeticOnly && LAYOUT_PROPS.has(prop)) continue;
    if (!value || value.includes('\\') || /[{}]/.test(value) || BLOCKED_VALUE.test(value)) continue;
    value = value.replace(/\s*!important\s*$/i, '');
    decls.push(`${prop}: ${value}${important ? ' !important' : ''};`);
  }
  return decls.join(' ');
}

function scopeBlocks(blocks: Block[], opts: ScopeOptions, depth: number): string[] {
  const out: string[] = [];
  for (const { prelude, body } of blocks) {
    if (prelude.startsWith('@')) {
      if (depth === 0 && /^@media\s[^{};\\]+$/i.test(prelude) && !BLOCKED_VALUE.test(prelude)) {
        const inner = scopeBlocks(splitBlocks(body), opts, depth + 1);
        if (inner.length) out.push(`${prelude} { ${inner.join(' ')} }`);
      }
      continue; // @import, @font-face, @keyframes, @supports, ... are dropped
    }
    const selectors = splitTopLevel(prelude, ',').map((s) => scopeSelector(s, opts.scope));
    if (!selectors.length || selectors.some((s) => s === null)) continue;
    const decls = cleanDeclarations(body, !!opts.important, !!opts.cosmeticOnly);
    if (decls) out.push(`${selectors.join(', ')} { ${decls} }`);
  }
  return out;
}

export function scopeCss(css: string, opts: ScopeOptions): string {
  if (!css) return '';
  const rules = scopeBlocks(splitBlocks(stripComments(String(css))), opts, 0);
  let out = '';
  for (const rule of rules) {
    if (out.length + rule.length + 1 > opts.maxChars) break;
    out += (out ? '\n' : '') + rule;
  }
  return out;
}
