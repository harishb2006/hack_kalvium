import { UI_ATTR } from './marker';

const TOC_CSS = `
:host { all: initial; }
.toc { position: fixed; top: 88px; right: 20px; width: 260px; max-height: calc(100vh - 120px);
  overflow: auto; z-index: 2147483000; font: 14px/1.45 Inter, "Segoe UI", system-ui, sans-serif;
  background: var(--r-surface, #f6f8fb); color: var(--r-text, #1e293b);
  border: 1px solid var(--r-border, #e2e8f0); border-radius: 12px; padding: 12px 8px;
  box-shadow: 0 8px 30px rgb(0 0 0 / 0.08); box-sizing: border-box; }
.toc[data-collapsed] ol { display: none; }
.head { display: flex; align-items: center; justify-content: space-between; padding: 0 8px 8px; }
.title { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--r-muted, #64748b); font-weight: 600; }
.toggle { all: unset; cursor: pointer; color: var(--r-muted, #64748b); padding: 2px 6px; border-radius: 6px; }
.toggle:focus-visible, button.item:focus-visible { outline: 2px solid var(--r-accent, #2563eb); }
ol { list-style: none; margin: 0; padding: 0; }
button.item { all: unset; box-sizing: border-box; display: block; width: 100%; cursor: pointer;
  padding: 5px 8px; border-radius: 8px; border-left: 2px solid transparent; color: inherit; }
button.item:hover { background: color-mix(in srgb, var(--r-accent, #2563eb) 10%, transparent); }
button.item[aria-current="true"] { color: var(--r-accent, #2563eb); border-left-color: var(--r-accent, #2563eb); font-weight: 600; }
.l3 { padding-left: 20px; font-size: 13px; }
@media (max-width: 1199px) { .toc { width: 220px; top: auto; bottom: 16px; max-height: 50vh; } }
`;

export type TocEntry = { el: Element; text: string; level: number };

/** h1–h3, plus non-heading elements an adapter marked as headings (e.g. Codeforces' section titles). */
export function collectHeadings(root: Element): TocEntry[] {
  return Array.from(root.querySelectorAll('h1, h2, h3, [data-reform-role="heading"]:not(h4, h5, h6)'))
    .filter((h) => !h.closest('nav, aside') && (h.textContent ?? '').trim())
    .map((h) => ({
      el: h,
      text: (h.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
      level: /^H[1-3]$/.test(h.tagName) ? Number(h.tagName[1]) : 2,
    }));
}

export class Toc {
  private host: HTMLElement | null = null;
  private io: IntersectionObserver | null = null;

  mount(doc: Document, root: Element): void {
    this.destroy();
    const entries = collectHeadings(root);
    if (entries.length < 2) return;

    const host = doc.createElement('div');
    host.setAttribute(UI_ATTR, 'toc');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = TOC_CSS;
    const nav = doc.createElement('nav');
    nav.className = 'toc';
    nav.setAttribute('aria-label', 'Contents (REFORM)');
    const head = doc.createElement('div');
    head.className = 'head';
    const title = doc.createElement('span');
    title.className = 'title';
    title.textContent = 'Contents';
    const toggle = doc.createElement('button');
    toggle.className = 'toggle';
    toggle.textContent = '–';
    toggle.setAttribute('aria-label', 'Collapse contents');
    toggle.addEventListener('click', () => {
      const collapsed = nav.toggleAttribute('data-collapsed');
      toggle.textContent = collapsed ? '+' : '–';
    });
    head.append(title, toggle);

    const list = doc.createElement('ol');
    const buttons = new Map<Element, HTMLButtonElement>();
    for (const e of entries) {
      const li = doc.createElement('li');
      const btn = doc.createElement('button');
      btn.className = `item${e.level >= 3 ? ' l3' : ''}`;
      btn.textContent = e.text;
      btn.addEventListener('click', () => e.el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      buttons.set(e.el, btn);
      li.append(btn);
      list.append(li);
    }
    nav.append(head, list);
    shadow.append(style, nav);
    (doc.body ?? doc.documentElement).appendChild(host);
    this.host = host;

    const win = doc.defaultView;
    if (win && 'IntersectionObserver' in win) {
      this.io = new win.IntersectionObserver(
        (items) => {
          const visible = items.filter((i) => i.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          const top = visible[0];
          if (!top) return;
          buttons.forEach((b) => b.removeAttribute('aria-current'));
          buttons.get(top.target)?.setAttribute('aria-current', 'true');
        },
        { rootMargin: '0px 0px -70% 0px' },
      );
      entries.forEach((e) => this.io!.observe(e.el));
    }
  }

  destroy(): void {
    this.io?.disconnect();
    this.io = null;
    this.host?.remove();
    this.host = null;
  }

  get mounted(): boolean {
    return !!this.host?.isConnected;
  }
}
