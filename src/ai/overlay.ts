import { LIMITS } from '../config';
import { REF_ATTR, UI_ATTR } from '../engine/marker';
import { controlLabel, squash } from './extractor';
import { sanitizeAiHtml, sanitizeClone } from './sanitize';
import { scopeCss } from './scoper';

const CHROME_CSS = `
:host { all: initial; display: block; background: #f8fafc; color: #0f172a;
  font: 16px/1.6 Inter, "Segoe UI", system-ui, -apple-system, sans-serif; min-height: 100%; }
.reform-bar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 10px;
  padding: 10px 16px; background: #0f172a; color: #e2e8f0; font: 14px/1.4 Inter, "Segoe UI", system-ui, sans-serif; }
.reform-bar .brand { font-weight: 700; letter-spacing: 0.06em; }
.reform-bar .prompt { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #94a3b8; }
.reform-bar button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 8px; background: #1e293b; color: #f8fafc; font-weight: 600; }
.reform-bar button.primary { background: #6366f1; }
.reform-bar button:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 2px; }
.reform-proxy { font: inherit; cursor: pointer; padding: 6px 14px; margin: 2px 0; border-radius: 8px;
  border: 1px solid currentColor; background: transparent; color: inherit; }
.reform-proxy[data-kind="choice"] { display: block; width: 100%; text-align: start; }
.reform-proxy[aria-pressed="true"] { background: color-mix(in srgb, currentColor 14%, transparent); font-weight: 600; }
.reform-proxy[data-kind="goto"]::after { content: " ↗"; opacity: 0.7; }
.reform-body img { max-width: 100%; height: auto; }
.reform-body pre { overflow-x: auto; }
`;

const HIGHLIGHT_CSS = `:host { all: initial; position: absolute; pointer-events: none; z-index: 2147483646;
  border: 3px solid #6366f1; border-radius: 8px; box-shadow: 0 0 0 6px rgb(99 102 241 / 0.25); transition: opacity 0.4s; }
.tip { position: absolute; top: -30px; left: 0; background: #6366f1; color: #fff; font: 600 12px/1 system-ui, sans-serif;
  padding: 6px 8px; border-radius: 6px; white-space: nowrap; }`;

type Kind = 'clone' | 'link' | 'click' | 'choice' | 'goto';

export function classify(el: Element): Kind {
  const tag = el.tagName;
  const type = (el.getAttribute('type') ?? '').toLowerCase();
  if (tag === 'A' && el.hasAttribute('href') && !/^\s*javascript:/i.test(el.getAttribute('href')!)) return 'link';
  if (tag === 'INPUT' && (type === 'radio' || type === 'checkbox')) return 'choice';
  if (tag === 'BUTTON' || el.getAttribute('role') === 'button' || (tag === 'INPUT' && ['button', 'submit', 'reset'].includes(type)) || tag === 'A') {
    return 'click';
  }
  if (['INPUT', 'SELECT', 'TEXTAREA', 'FORM'].includes(tag) || el.querySelector('input, select, textarea')) return 'goto';
  return 'clone';
}

export type OverlayOptions = {
  doc: Document;
  html: string;
  css: string;
  prompt: string;
  onBack: () => void;
  onRegenerate: () => void;
};

/** Briefly outlines an original element on the page (inside REFORM's own shadow UI). */
export function highlight(doc: Document, el: Element, label = 'Answer on the original page'): void {
  el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  const win = doc.defaultView!;
  const r = el.getBoundingClientRect();
  const host = doc.createElement('div');
  host.setAttribute(UI_ATTR, 'highlight');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = HIGHLIGHT_CSS;
  const tip = doc.createElement('div');
  tip.className = 'tip';
  tip.textContent = label;
  shadow.append(style, tip);
  Object.assign(host.style, {
    left: `${r.left + win.scrollX - 6}px`, top: `${r.top + win.scrollY - 6}px`,
    width: `${r.width + 12}px`, height: `${r.height + 12}px`,
  });
  (doc.body ?? doc.documentElement).appendChild(host);
  (el as HTMLElement).focus?.({ preventScroll: true });
  setTimeout(() => host.remove(), 3500);
}

export class Overlay {
  private host: HTMLElement | null = null;
  private refreshers: (() => void)[] = [];
  private opts: OverlayOptions | null = null;
  private promptEl: HTMLElement | null = null;

  /** Shows a status line in the top bar (e.g. while regenerating). */
  status(text: string): void {
    if (this.promptEl) this.promptEl.textContent = text;
  }

  get open(): boolean {
    return !!this.host?.isConnected;
  }

  show(opts: OverlayOptions): { filled: number; dropped: number } {
    this.close();
    this.opts = opts;
    const { doc } = opts;
    const host = doc.createElement('div');
    host.setAttribute(UI_ATTR, 'overlay');
    host.setAttribute('style', 'position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; overflow: auto !important; display: block !important;');
    const shadow = host.attachShadow({ mode: 'open' });

    const style = doc.createElement('style');
    style.textContent = `${CHROME_CSS}\n${scopeCss(opts.css, { scope: ':host', maxChars: LIMITS.rebuildCss })}`;

    const bar = doc.createElement('div');
    bar.className = 'reform-bar';
    const brand = doc.createElement('span');
    brand.className = 'brand';
    brand.textContent = 'REFORM';
    const prompt = doc.createElement('span');
    prompt.className = 'prompt';
    prompt.textContent = `“${opts.prompt}”`;
    this.promptEl = prompt;
    const regen = doc.createElement('button');
    regen.textContent = 'Regenerate';
    regen.addEventListener('click', () => opts.onRegenerate());
    const back = doc.createElement('button');
    back.className = 'primary';
    back.textContent = 'Back to original';
    back.addEventListener('click', () => opts.onBack());
    bar.append(brand, prompt, regen, back);

    const body = doc.createElement('div');
    body.className = 'reform-body';
    body.append(sanitizeAiHtml(opts.html, doc));
    const counts = this.fillSlots(body, doc);

    // In-overlay anchors (#id) scroll inside the shadow root instead of the page.
    body.addEventListener('click', (e) => {
      const a = (e.target as Element).closest?.('a[href^="#"]');
      if (!a) return;
      e.preventDefault();
      const id = a.getAttribute('href')!.slice(1);
      shadow.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    shadow.append(style, bar, body);
    (doc.body ?? doc.documentElement).appendChild(host);
    this.host = host;
    back.focus();
    return counts;
  }

  /** Replace every [data-ref] slot with real content from the original page. */
  fillSlots(container: Element | DocumentFragment, doc: Document): { filled: number; dropped: number } {
    let filled = 0;
    let dropped = 0;
    this.refreshers = [];
    container.querySelectorAll('[data-ref]').forEach((slot) => {
      const ref = slot.getAttribute('data-ref') ?? '';
      const original = /^r\d{1,5}$/.test(ref) ? doc.querySelector(`[${REF_ATTR}="${ref}"]`) : null;
      if (!original) {
        slot.remove();
        dropped++;
        return;
      }
      slot.removeAttribute('data-ref');
      slot.replaceChildren(...this.render(original, doc, slot));
      filled++;
    });
    return { filled, dropped };
  }

  private render(original: Element, doc: Document, slot: Element): Node[] {
    const kind = classify(original);
    if (kind === 'clone') {
      const refresh = () => slot.replaceChildren(sanitizeClone(original, doc));
      this.refreshers.push(refresh);
      return [sanitizeClone(original, doc)];
    }
    if (kind === 'link') {
      const a = doc.createElement('a');
      a.href = (original as HTMLAnchorElement).href;
      a.textContent = squash(original.textContent, 200) || a.href;
      if (original.getAttribute('target') === '_blank') a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return [a];
    }
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'reform-proxy';
    btn.dataset.kind = kind;
    const label = controlLabel(original) || 'Open';
    if (kind === 'choice') {
      const sync = () => {
        const checked = !!(original as HTMLInputElement).checked;
        btn.setAttribute('aria-pressed', String(checked));
        btn.textContent = `${checked ? '◉' : '○'}  ${label}`;
      };
      sync();
      this.refreshers.push(sync);
      btn.addEventListener('click', () => {
        (original as HTMLElement).click();
        this.refreshSoon();
      });
    } else if (kind === 'click') {
      btn.textContent = label;
      btn.addEventListener('click', () => {
        (original as HTMLElement).click();
        this.refreshSoon();
      });
    } else {
      btn.textContent = `${label} — answer on the original page`;
      btn.addEventListener('click', () => {
        this.opts?.onBack();
        highlight(doc, original);
      });
    }
    return [btn];
  }

  /** After a forwarded click, re-copy static content so results (e.g. quiz scores) show up. */
  refreshSoon(): void {
    setTimeout(() => this.refreshers.forEach((r) => r()), 60);
  }

  close(): void {
    this.host?.remove();
    this.host = null;
    this.promptEl = null;
    this.refreshers = [];
  }
}
