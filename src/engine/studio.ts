import { TOKEN_VALIDATORS } from '../ai/schema';
import { contrastGrade, contrastRatio, toHex6 } from '../themes/contrast';
import { FONT_CHOICES, MONO_CHOICES, type FontChoice } from '../themes/fonts';
import { PRESETS, getPreset, type Theme, type Tokens } from '../themes/presets';
import { UI_ATTR } from './marker';

export type SaveMode = 'update' | 'new';

export type StudioOptions = {
  doc: Document;
  /** Theme to start editing from (current page theme, or Minimal). */
  theme: Theme;
  /** True when `theme` is an existing custom theme that "Save" may overwrite. */
  canUpdate: boolean;
  onChange: (draft: Theme) => void;
  onSave: (draft: Theme, mode: SaveMode) => void | Promise<void>;
  onCancel: () => void;
};

type ColorKey = 'bg' | 'surface' | 'text' | 'muted' | 'accent' | 'border' | 'codeBg';
const COLORS: [ColorKey, string][] = [
  ['bg', 'Background'], ['surface', 'Surface'], ['text', 'Text'], ['muted', 'Muted text'],
  ['accent', 'Accent / links'], ['border', 'Borders'], ['codeBg', 'Code background'],
];

type RangeKey = 'size' | 'line' | 'width' | 'radius' | 'space';
const RANGES: { key: RangeKey; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'size', label: 'Text size', min: 14, max: 24, step: 1, unit: 'px' },
  { key: 'line', label: 'Line height', min: 1.3, max: 2, step: 0.05, unit: '' },
  { key: 'width', label: 'Column width', min: 50, max: 100, step: 2, unit: 'ch' },
  { key: 'radius', label: 'Corner radius', min: 0, max: 32, step: 1, unit: 'px' },
  { key: 'space', label: 'Spacing', min: 4, max: 16, step: 1, unit: 'px' },
];

const CSS = `
:host { all: initial; }
.panel { position: fixed; right: 16px; bottom: 16px; width: 320px; max-height: min(78vh, 720px);
  display: flex; flex-direction: column; z-index: 2147483646; box-sizing: border-box;
  font: 13px/1.4 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
  --s-bg: #ffffff; --s-surface: #f4f5f9; --s-text: #0f172a; --s-muted: #64748b; --s-border: #e2e8f0; --s-accent: #4f46e5; --s-ink: #fff;
  background: var(--s-bg); color: var(--s-text); border: 1px solid var(--s-border); border-radius: 14px;
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.22); overflow: hidden; }
@media (prefers-color-scheme: dark) {
  .panel { --s-bg: #161920; --s-surface: #1f232d; --s-text: #e8eaf0; --s-muted: #9aa3b2; --s-border: #2c313c; --s-accent: #818cf8; --s-ink: #0b0d12; }
}
.panel[data-collapsed] .body, .panel[data-collapsed] .foot { display: none; }
.head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--s-border); }
.head h2 { all: unset; font-weight: 700; font-size: 14px; flex: 1; letter-spacing: 0.01em; }
.icon { all: unset; cursor: pointer; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; color: var(--s-muted); }
.icon:hover { background: var(--s-surface); color: var(--s-text); }
.body { overflow: auto; padding: 4px 12px 8px; }
fieldset { border: 0; margin: 0; padding: 10px 0; border-bottom: 1px solid var(--s-border); }
fieldset:last-child { border-bottom: 0; }
legend { padding: 0; margin-bottom: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--s-muted); }
label.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 6px 0; }
.colors { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
.colors label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
input[type="color"] { width: 28px; height: 24px; padding: 0; border: 1px solid var(--s-border); border-radius: 6px; background: none; cursor: pointer; }
select, input[type="text"] { font: inherit; color: var(--s-text); background: var(--s-surface); border: 1px solid var(--s-border);
  border-radius: 8px; padding: 5px 8px; min-width: 0; flex: 1; max-width: 180px; }
input[type="text"] { max-width: none; }
input[type="range"] { flex: 1; accent-color: var(--s-accent); min-width: 0; }
output { min-width: 46px; text-align: right; font-variant-numeric: tabular-nums; color: var(--s-muted); }
.contrast { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.badge { padding: 3px 8px; border-radius: 999px; background: var(--s-surface); font-size: 12px; }
.badge.low { background: #fee2e2; color: #991b1b; }
.foot { display: flex; gap: 6px; padding: 10px 12px; border-top: 1px solid var(--s-border); flex-wrap: wrap; }
.foot input { flex: 1 1 100%; }
button.btn { font: inherit; font-weight: 600; cursor: pointer; padding: 7px 12px; border-radius: 8px; flex: 1;
  border: 1px solid var(--s-border); background: var(--s-surface); color: var(--s-text); }
button.btn.primary { background: var(--s-accent); border-color: var(--s-accent); color: var(--s-ink); }
button:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid var(--s-accent); outline-offset: 1px; }
.check { display: flex; align-items: center; gap: 8px; margin: 6px 0; cursor: pointer; }
`;

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, props: Record<string, string> = {}, ...kids: (Node | string)[]) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids);
  return node;
}

function cloneTheme(t: Theme): Theme {
  return { ...t, tokens: { ...t.tokens } };
}

/**
 * In-page theme editor. Lives in REFORM's own Shadow DOM, previews every change
 * live through `onChange`, and validates each value with the same rules as AI output.
 */
export class Studio {
  private host: HTMLElement | null = null;
  private opts: StudioOptions | null = null;
  private draftTheme: Theme | null = null;
  private refs: { contrast?: HTMLElement; name?: HTMLInputElement; body?: HTMLElement } = {};

  get open(): boolean {
    return !!this.host?.isConnected;
  }

  get draft(): Theme | null {
    return this.draftTheme ? cloneTheme(this.draftTheme) : null;
  }

  show(opts: StudioOptions): void {
    this.close();
    this.opts = opts;
    this.draftTheme = cloneTheme(opts.theme);
    for (const [k] of COLORS) this.draftTheme.tokens[k] = toHex6(this.draftTheme.tokens[k]) ?? this.draftTheme.tokens[k];
    const { doc } = opts;

    const host = el(doc, 'div', { [UI_ATTR]: 'studio' });
    const shadow = host.attachShadow({ mode: 'open' });
    // Keep typing in the studio from triggering the site's keyboard shortcuts (e.g. LeetCode's editor).
    for (const type of ['keydown', 'keyup', 'keypress']) host.addEventListener(type, (e) => e.stopPropagation());
    host.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Escape') this.cancel();
    });

    const panel = el(doc, 'section', { class: 'panel', role: 'dialog', 'aria-label': 'REFORM Theme Studio' });
    const collapse = el(doc, 'button', { class: 'icon', 'aria-label': 'Collapse', title: 'Collapse', text: '▾' });
    collapse.addEventListener('click', () => {
      const c = panel.toggleAttribute('data-collapsed');
      collapse.textContent = c ? '▴' : '▾';
      collapse.setAttribute('aria-label', c ? 'Expand' : 'Collapse');
    });
    const closeBtn = el(doc, 'button', { class: 'icon', 'aria-label': 'Close without saving', title: 'Close without saving', text: '✕' });
    closeBtn.addEventListener('click', () => this.cancel());
    const head = el(doc, 'header', { class: 'head' }, el(doc, 'h2', { text: 'Theme Studio' }), collapse, closeBtn);

    const body = el(doc, 'div', { class: 'body' });
    this.refs.body = body;

    const name = el(doc, 'input', { type: 'text', maxlength: '40', 'aria-label': 'Theme name', placeholder: 'Theme name' }) as HTMLInputElement;
    name.value = opts.canUpdate ? opts.theme.name : `My ${opts.theme.name}`;
    this.refs.name = name;
    const foot = el(doc, 'footer', { class: 'foot' }, name);
    const cancel = el(doc, 'button', { class: 'btn', text: 'Cancel' });
    cancel.addEventListener('click', () => this.cancel());
    foot.append(cancel);
    if (opts.canUpdate) {
      const asNew = el(doc, 'button', { class: 'btn', text: 'Save as new' });
      asNew.addEventListener('click', () => this.save('new'));
      foot.append(asNew);
    }
    const save = el(doc, 'button', { class: 'btn primary', text: opts.canUpdate ? 'Save' : 'Save theme' });
    save.addEventListener('click', () => this.save(opts.canUpdate ? 'update' : 'new'));
    foot.append(save);

    panel.append(head, body, foot);
    shadow.append(el(doc, 'style', { text: CSS }), panel);
    (doc.body ?? doc.documentElement).appendChild(host);
    this.host = host;
    this.renderBody();
    (body.querySelector('select') as HTMLSelectElement | null)?.focus();
  }

  /** Validate one token and preview it. Returns false (and changes nothing) for invalid input. */
  set<K extends keyof Tokens>(key: K, raw: unknown): boolean {
    if (!this.draftTheme) return false;
    const parsed = TOKEN_VALIDATORS[key].safeParse(raw);
    if (!parsed.success) return false;
    this.draftTheme.tokens[key] = parsed.data as Tokens[K];
    this.emit();
    return true;
  }

  setFocus(on: boolean): void {
    if (!this.draftTheme) return;
    this.draftTheme.focus = on;
    this.emit();
  }

  /** Start over from a preset (keeps the name). */
  loadPreset(id: string): void {
    const preset = getPreset(id);
    if (!preset || !this.draftTheme) return;
    this.draftTheme = { ...cloneTheme(preset), name: this.draftTheme.name };
    this.renderBody();
    this.emit();
  }

  private emit(): void {
    if (!this.draftTheme || !this.opts) return;
    this.updateContrast();
    this.opts.onChange(cloneTheme(this.draftTheme));
  }

  private updateContrast(): void {
    const box = this.refs.contrast;
    const t = this.draftTheme?.tokens;
    if (!box || !t) return;
    const doc = box.ownerDocument;
    box.replaceChildren(
      ...([['Text', t.text], ['Muted', t.muted], ['Links', t.accent]] as const).map(([label, fg]) => {
        const ratio = contrastRatio(fg, t.bg);
        const grade = contrastGrade(ratio);
        return el(doc, 'span', { class: `badge${grade === 'Low' ? ' low' : ''}`, text: `${label} ${ratio.toFixed(1)}:1 ${grade}` });
      }),
    );
  }

  private fontSelect(doc: Document, label: string, key: 'font' | 'monoFont', choices: FontChoice[]): HTMLElement {
    const current = this.draftTheme!.tokens[key];
    const all = choices.some((c) => c.value === current) ? choices : [{ label: 'Current', value: current }, ...choices];
    const select = el(doc, 'select', { 'aria-label': label }) as HTMLSelectElement;
    for (const c of all) select.append(el(doc, 'option', { value: c.value, text: c.label }));
    select.value = current;
    select.addEventListener('change', () => this.set(key, select.value));
    return el(doc, 'label', { class: 'row' }, label, select);
  }

  private renderBody(): void {
    const body = this.refs.body;
    const t = this.draftTheme;
    if (!body || !t) return;
    const doc = body.ownerDocument;

    // Start from
    const base = el(doc, 'select', { 'aria-label': 'Start from preset' }) as HTMLSelectElement;
    base.append(el(doc, 'option', { value: '', text: `Current (${t.name})` }));
    for (const p of PRESETS) base.append(el(doc, 'option', { value: p.id, text: p.name }));
    base.addEventListener('change', () => base.value && this.loadPreset(base.value));
    const start = el(doc, 'fieldset', {}, el(doc, 'legend', { text: 'Start from' }), el(doc, 'label', { class: 'row' }, 'Preset', base));

    // Colours
    const grid = el(doc, 'div', { class: 'colors' });
    for (const [key, label] of COLORS) {
      const input = el(doc, 'input', { type: 'color', 'aria-label': label }) as HTMLInputElement;
      input.value = toHex6(t.tokens[key]) ?? '#000000';
      input.addEventListener('input', () => this.set(key, input.value));
      grid.append(el(doc, 'label', {}, input, label));
    }
    const contrast = el(doc, 'div', { class: 'contrast', 'aria-live': 'polite' });
    this.refs.contrast = contrast;
    const colors = el(doc, 'fieldset', {}, el(doc, 'legend', { text: 'Colours' }), grid, contrast);

    // Type + layout
    const type = el(doc, 'fieldset', {}, el(doc, 'legend', { text: 'Typography & layout' }),
      this.fontSelect(doc, 'Text font', 'font', FONT_CHOICES),
      this.fontSelect(doc, 'Code font', 'monoFont', MONO_CHOICES));
    for (const r of RANGES) {
      const value = parseFloat(String(t.tokens[r.key]));
      const range = el(doc, 'input', { type: 'range', min: String(r.min), max: String(r.max), step: String(r.step), 'aria-label': r.label }) as HTMLInputElement;
      range.value = String(value);
      const out = el(doc, 'output', { text: `${value}${r.unit}` });
      range.addEventListener('input', () => {
        const v = Number(range.value);
        out.textContent = `${v}${r.unit}`;
        this.set(r.key, r.key === 'line' ? v : `${v}${r.unit}`);
      });
      type.append(el(doc, 'label', { class: 'row' }, r.label, range, out));
    }
    const focus = el(doc, 'input', { type: 'checkbox' }) as HTMLInputElement;
    focus.checked = !!t.focus;
    focus.addEventListener('change', () => this.setFocus(focus.checked));
    type.append(el(doc, 'label', { class: 'check' }, focus, 'Focus mode (contents panel, dim sidebars)'));

    body.replaceChildren(start, colors, type);
    this.updateContrast();
  }

  async save(mode: SaveMode): Promise<void> {
    if (!this.draftTheme || !this.opts) return;
    const name = (this.refs.name?.value ?? '').replace(/[<>{}]/g, '').trim().slice(0, 40) || 'My theme';
    const draft = { ...cloneTheme(this.draftTheme), name };
    const { onSave } = this.opts;
    this.close();
    await onSave(draft, mode);
  }

  cancel(): void {
    const onCancel = this.opts?.onCancel;
    this.close();
    onCancel?.();
  }

  close(): void {
    this.host?.remove();
    this.host = null;
    this.refs = {};
  }
}
