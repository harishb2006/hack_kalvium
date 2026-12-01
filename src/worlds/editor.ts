import { browser } from 'wxt/browser';
import { UI_ATTR } from '../engine/marker';
import {
  draftKey, findSubmitForm, languagesFrom, samples as readSamples, submitPageUrl,
  type CfProblem, type Language, type Sample,
} from './cf-page';

/** Language families: starter code + file extension for the uploaded source file. */
type Family = { test: RegExp; ext: string; template: string };
const FAMILIES: Family[] = [
  { test: /c\+\+|g\+\+|clang/i, ext: 'cpp', template: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    \n    return 0;\n}\n' },
  { test: /pypy|python/i, ext: 'py', template: 'import sys\ninput = sys.stdin.readline\n\ndef main():\n    \n\nmain()\n' },
  { test: /kotlin/i, ext: 'kt', template: 'fun main() {\n    \n}\n' },
  { test: /java\b/i, ext: 'java', template: 'import java.util.*;\nimport java.io.*;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n        \n    }\n}\n' },
  { test: /rust/i, ext: 'rs', template: 'use std::io::*;\n\nfn main() {\n    \n}\n' },
  { test: /\bgo\b/i, ext: 'go', template: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println()\n}\n' },
  { test: /c#|\.net|mono/i, ext: 'cs', template: 'using System;\n\nclass Program {\n    static void Main() {\n        \n    }\n}\n' },
  { test: /javascript|node/i, ext: 'js', template: '' },
  { test: /\bgnu c11\b|\bc11\b/i, ext: 'c', template: '#include <stdio.h>\n\nint main(void) {\n    \n    return 0;\n}\n' },
];

/** Shown when Codeforces' submit box isn't on the page (logged out): templates only, no submit. */
const FALLBACK_LANGUAGES: Language[] = [
  { value: 'cpp', label: 'C++' }, { value: 'py', label: 'Python 3' }, { value: 'java', label: 'Java' },
  { value: 'kt', label: 'Kotlin' }, { value: 'rs', label: 'Rust' }, { value: 'go', label: 'Go' },
];

export function familyOf(label: string): Family | undefined {
  return FAMILIES.find((f) => f.test.test(label));
}

type Draft = { code: string; lang: string; updatedAt: number };

const CSS = `
:host { all: initial; position: fixed; z-index: 2147483000; top: 0; right: 0; bottom: 0; width: min(46vw, 780px);
  display: block; font: 13px/1.45 -apple-system, "Segoe UI", system-ui, sans-serif; color: var(--r-text, #262626); }
@media (max-width: 999px) { :host { top: auto; left: 0; width: auto; height: 48vh; } }
.pane { position: absolute; inset: 8px; display: flex; flex-direction: column; background: var(--r-bg, #fff);
  border: 1px solid var(--r-border, #e3e4e8); border-radius: 12px; overflow: hidden; box-shadow: 0 2px 10px rgb(0 0 0 / 0.08); }
.bar { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--r-border, #e3e4e8); background: var(--r-surface, #f7f8fa); }
.bar .title { font-weight: 600; display: flex; align-items: center; gap: 6px; color: var(--r-text); }
.bar .title b { color: #2cbb5d; font-family: ui-monospace, monospace; }
.grow { flex: 1; }
select, button { font: inherit; color: var(--r-text, #262626); }
select { background: var(--r-bg, #fff); border: 1px solid var(--r-border, #e3e4e8); border-radius: 8px; padding: 4px 6px; max-width: 220px; }
button { cursor: pointer; border: 1px solid var(--r-border, #e3e4e8); background: var(--r-bg, #fff); border-radius: 8px; padding: 5px 10px; }
button:hover { border-color: var(--r-accent, #0a66d8); }
button.icon { padding: 4px 8px; }
button.submit { background: #2cbb5d; border-color: #2cbb5d; color: #fff; font-weight: 600; }
button.submit[data-armed] { background: #e8a317; border-color: #e8a317; }
button:disabled { opacity: 0.55; cursor: not-allowed; }
button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--r-accent, #0a66d8); outline-offset: 1px; }
.code { position: relative; flex: 1; display: flex; min-height: 0; background: var(--r-code-bg, #f5f6f7);
  font-family: var(--r-mono, ui-monospace, Menlo, Consolas, monospace); }
.gutter { padding: 10px 8px 10px 10px; text-align: right; color: var(--r-muted, #8c8c8c); user-select: none; overflow: hidden;
  white-space: pre; min-width: 2.5em; border-right: 1px solid var(--r-border, #e3e4e8); }
textarea { flex: 1; resize: none; border: 0; margin: 0; padding: 10px 12px; background: transparent; color: var(--r-text, #262626);
  font: inherit; tab-size: 4; white-space: pre; overflow: auto; outline: none; }
.gutter, textarea { font-size: var(--ed-size, 14px); line-height: 1.55; }
details { border-top: 1px solid var(--r-border, #e3e4e8); background: var(--r-surface, #f7f8fa); max-height: 38%; overflow: auto; }
summary { cursor: pointer; padding: 8px 12px; font-weight: 600; }
.sample { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 0 12px 10px; }
.sample h4 { all: unset; display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: var(--r-muted, #595959); margin-bottom: 4px; }
.sample pre { margin: 0; padding: 8px; border-radius: 8px; background: var(--r-bg, #fff); border: 1px solid var(--r-border, #e3e4e8);
  font-family: var(--r-mono, ui-monospace, monospace); font-size: 12.5px; white-space: pre-wrap; max-height: 160px; overflow: auto; }
.foot { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--r-border, #e3e4e8); }
.status { flex: 1; color: var(--r-muted, #595959); font-size: 12px; min-width: 0; }
.status.error { color: #d93025; }
.status.ok { color: #1e8e3e; }
`;

export type EditorContext = { doc: Document; problem: CfProblem };

/**
 * LeetCode-style code pane for Codeforces problem pages. Lives entirely in REFORM's
 * Shadow DOM. Submit hands the code to Codeforces' own sidebar submit form.
 */
export class CfEditor {
  private host: HTMLElement | null = null;
  private ctx: EditorContext | null = null;
  private textarea: HTMLTextAreaElement | null = null;
  private gutter: HTMLElement | null = null;
  private langSelect: HTMLSelectElement | null = null;
  private statusEl: HTMLElement | null = null;
  private submitBtn: HTMLButtonElement | null = null;
  private saveTimer = 0;
  private armTimer = 0;
  private fontSize = 14;

  get mounted(): boolean {
    return !!this.host?.isConnected;
  }

  get code(): string {
    return this.textarea?.value ?? '';
  }

  async mount(ctx: EditorContext): Promise<void> {
    this.unmount();
    this.ctx = ctx;
    const { doc } = ctx;
    const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };

    const host = h('div');
    host.setAttribute(UI_ATTR, 'cf-editor');
    const shadow = host.attachShadow({ mode: 'open' });
    for (const type of ['keydown', 'keyup', 'keypress']) host.addEventListener(type, (e) => e.stopPropagation());

    const pane = h('section', 'pane');
    pane.setAttribute('aria-label', 'REFORM code editor');

    // Top bar
    const bar = h('div', 'bar');
    const title = h('span', 'title');
    title.append(h('b', '', '</>'), 'Code');
    const form = findSubmitForm(doc);
    const langs = form ? languagesFrom(form.language) : FALLBACK_LANGUAGES;
    const select = h('select') as HTMLSelectElement;
    select.setAttribute('aria-label', 'Language');
    for (const l of langs) {
      const o = h('option', '', l.label) as HTMLOptionElement;
      o.value = l.value;
      select.append(o);
    }
    if (form?.language.value) select.value = form.language.value;
    const smaller = h('button', 'icon', 'A−') as HTMLButtonElement;
    smaller.title = 'Smaller text';
    const bigger = h('button', 'icon', 'A+') as HTMLButtonElement;
    bigger.title = 'Bigger text';
    const reset = h('button', 'icon', 'Reset') as HTMLButtonElement;
    reset.title = 'Replace the code with the starter template';
    bar.append(title, h('span', 'grow'), select, smaller, bigger, reset);

    // Code area
    const code = h('div', 'code');
    const gutter = h('div', 'gutter');
    gutter.setAttribute('aria-hidden', 'true');
    const textarea = h('textarea') as HTMLTextAreaElement;
    textarea.spellcheck = false;
    textarea.setAttribute('aria-label', 'Source code');
    textarea.setAttribute('autocomplete', 'off');
    textarea.setAttribute('autocapitalize', 'off');
    code.append(gutter, textarea);

    // Samples
    const details = h('details') as HTMLDetailsElement;
    details.open = true;
    const list = readSamples(doc);
    details.append(h('summary', '', list.length ? `Sample tests (${list.length})` : 'No sample tests on this page'));
    list.forEach((s, i) => details.append(this.sampleRow(doc, s, i)));

    // Footer
    const foot = h('div', 'foot');
    const status = h('span', 'status', form ? 'Draft saved on this device.' : 'Log in to Codeforces to submit from here.');
    const copy = h('button', '', 'Copy') as HTMLButtonElement;
    const submit = h('button', 'submit', 'Submit') as HTMLButtonElement;
    foot.append(status, copy, submit);
    if (!form) {
      submit.textContent = 'Open submit page';
      submit.title = 'Copies your code and opens Codeforces’ submit page';
    }

    pane.append(bar, code, details, foot);
    const style = h('style', '', CSS);
    shadow.append(style, pane);
    (doc.body ?? doc.documentElement).appendChild(host);

    this.host = host;
    this.textarea = textarea;
    this.gutter = gutter;
    this.langSelect = select;
    this.statusEl = status;
    this.submitBtn = submit;

    // Behaviour
    textarea.addEventListener('keydown', (e) => this.onKey(e));
    textarea.addEventListener('input', () => {
      this.renderGutter();
      this.scheduleSave();
    });
    textarea.addEventListener('scroll', () => (gutter.scrollTop = textarea.scrollTop));
    select.addEventListener('change', () => {
      if (!textarea.value.trim()) this.applyTemplate();
      this.scheduleSave();
    });
    smaller.addEventListener('click', () => this.setFontSize(this.fontSize - 1));
    bigger.addEventListener('click', () => this.setFontSize(this.fontSize + 1));
    reset.addEventListener('click', () => {
      this.applyTemplate();
      this.scheduleSave();
    });
    copy.addEventListener('click', () => this.copy());
    submit.addEventListener('click', () => (form ? this.submitClick() : this.openSubmitPage()));

    await this.loadDraft();
    this.renderGutter();
  }

  private sampleRow(doc: Document, s: Sample, i: number): HTMLElement {
    const row = doc.createElement('div');
    row.className = 'sample';
    for (const [label, text] of [[`Input ${i + 1}`, s.input], [`Expected output ${i + 1}`, s.output]] as const) {
      const col = doc.createElement('div');
      const head = doc.createElement('h4');
      head.textContent = label;
      const btn = doc.createElement('button');
      btn.className = 'icon';
      btn.textContent = 'Copy';
      btn.addEventListener('click', () => this.writeClipboard(text, `${label} copied.`));
      head.append(btn);
      const pre = doc.createElement('pre');
      pre.textContent = text;
      col.append(head, pre);
      row.append(col);
    }
    return row;
  }

  private setFontSize(px: number): void {
    this.fontSize = Math.min(22, Math.max(11, px));
    this.host?.style.setProperty('--ed-size', `${this.fontSize}px`);
  }

  private renderGutter(): void {
    if (!this.gutter || !this.textarea) return;
    const lines = this.textarea.value.split('\n').length;
    this.gutter.textContent = Array.from({ length: lines }, (_, i) => String(i + 1)).join('\n');
  }

  private selectedLabel(): string {
    const s = this.langSelect;
    return s?.selectedOptions[0]?.textContent ?? s?.value ?? '';
  }

  private applyTemplate(): void {
    if (!this.textarea) return;
    this.textarea.value = familyOf(this.selectedLabel())?.template ?? '';
    this.renderGutter();
  }

  // ---- editing helpers ----
  private onKey(e: KeyboardEvent): void {
    const ta = this.textarea!;
    const { selectionStart: s, selectionEnd: end, value } = ta;
    const insert = (text: string, caret = text.length) => {
      ta.setRangeText(text, s, end, 'end');
      ta.selectionStart = ta.selectionEnd = s + caret;
      ta.dispatchEvent(new Event('input'));
    };
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void this.saveDraft().then(() => this.setStatus('Draft saved.', 'ok'));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      this.submitBtn?.click();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', s - 1) + 1;
      if (e.shiftKey) {
        const lead = value.slice(lineStart).match(/^ {1,4}/)?.[0].length ?? 0;
        if (lead) {
          ta.setRangeText('', lineStart, lineStart + lead, 'preserve');
          ta.selectionStart = ta.selectionEnd = Math.max(lineStart, s - lead);
          ta.dispatchEvent(new Event('input'));
        }
      } else insert('    ');
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', s - 1) + 1;
      const indent = value.slice(lineStart).match(/^[ \t]*/)?.[0] ?? '';
      const before = value.slice(0, s).trimEnd();
      const opener = /[{([:]$/.test(before);
      const closer = value[s] === '}' || value[s] === ')' || value[s] === ']';
      if (opener && closer) insert(`\n${indent}    \n${indent}`, indent.length + 5);
      else insert(`\n${indent}${opener ? '    ' : ''}`);
      return;
    }
    const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
    if (pairs[e.key] && s === end) {
      e.preventDefault();
      insert(e.key + pairs[e.key], 1);
      return;
    }
    if ([')', ']', '}'].includes(e.key) && s === end && value[s] === e.key) {
      e.preventDefault();
      ta.selectionStart = ta.selectionEnd = s + 1;
    }
  }

  // ---- drafts ----
  private scheduleSave(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.saveDraft(), 400) as unknown as number;
  }

  async saveDraft(): Promise<void> {
    if (!this.ctx || !this.textarea) return;
    const draft: Draft = { code: this.textarea.value, lang: this.langSelect?.value ?? '', updatedAt: Date.now() };
    await browser.storage.local.set({ [draftKey(this.ctx.problem)]: draft, 'cf:lang': draft.lang });
  }

  private async loadDraft(): Promise<void> {
    if (!this.ctx || !this.textarea || !this.langSelect) return;
    const key = draftKey(this.ctx.problem);
    const got = await browser.storage.local.get([key, 'cf:lang']);
    const draft = got[key] as Draft | undefined;
    const lang = draft?.lang ?? (got['cf:lang'] as string | undefined);
    if (lang && Array.from(this.langSelect.options).some((o) => o.value === lang)) this.langSelect.value = lang;
    if (draft?.code) this.textarea.value = draft.code;
    else this.applyTemplate();
  }

  // ---- actions ----
  setStatus(text: string, kind: '' | 'ok' | 'error' = ''): void {
    if (!this.statusEl) return;
    this.statusEl.textContent = text;
    this.statusEl.className = `status ${kind}`;
  }

  private async writeClipboard(text: string, done: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      this.setStatus(done, 'ok');
      return true;
    } catch {
      this.setStatus('Couldn’t copy. Select the text and press Ctrl+C.', 'error');
      return false;
    }
  }

  private copy(): void {
    void this.writeClipboard(this.code, 'Code copied.');
  }

  private openSubmitPage(): void {
    if (!this.ctx) return;
    void this.saveDraft();
    void this.writeClipboard(this.code, 'Code copied. Paste it on the submit page.').then(() => {
      this.ctx!.doc.defaultView?.open(submitPageUrl(this.ctx!.problem), '_blank', 'noopener');
    });
  }

  /** Two-step: first click arms, second click (within 4 s) submits through Codeforces' form. */
  private submitClick(): void {
    const btn = this.submitBtn!;
    if (!this.code.trim()) {
      this.setStatus('Write some code first.', 'error');
      return;
    }
    if (!btn.hasAttribute('data-armed')) {
      btn.setAttribute('data-armed', '');
      btn.textContent = 'Confirm submit';
      this.setStatus(`Submitting as ${this.selectedLabel()}. Click again to confirm.`);
      this.armTimer = setTimeout(() => this.disarm(), 4000) as unknown as number;
      return;
    }
    this.disarm();
    void this.submit();
  }

  private disarm(): void {
    clearTimeout(this.armTimer);
    if (!this.submitBtn) return;
    this.submitBtn.removeAttribute('data-armed');
    this.submitBtn.textContent = 'Submit';
  }

  /** Puts the code into Codeforces' own sidebar form and clicks its own Submit button. */
  async submit(): Promise<boolean> {
    if (!this.ctx) return false;
    const form = findSubmitForm(this.ctx.doc);
    if (!form) {
      this.setStatus('Codeforces’ submit box is gone. Reload the page and log in.', 'error');
      return false;
    }
    await this.saveDraft();
    try {
      const lang = this.langSelect?.value ?? '';
      form.language.value = lang;
      form.language.dispatchEvent(new Event('change', { bubbles: true }));
      const ext = familyOf(this.selectedLabel())?.ext ?? 'txt';
      const view = this.ctx.doc.defaultView!;
      const transfer = new view.DataTransfer();
      transfer.items.add(new view.File([this.code], `solution.${ext}`, { type: 'text/plain' }));
      form.file.files = transfer.files;
      form.file.dispatchEvent(new Event('change', { bubbles: true }));
      this.setStatus('Submitting through Codeforces…', 'ok');
      form.button.click();
      return true;
    } catch (e) {
      this.setStatus(`Couldn’t submit: ${(e as Error).message}. Use “Copy” and Codeforces’ submit page.`, 'error');
      return false;
    }
  }

  unmount(): void {
    clearTimeout(this.saveTimer);
    clearTimeout(this.armTimer);
    if (this.textarea && this.ctx) void this.saveDraft();
    this.host?.remove();
    this.host = null;
    this.textarea = null;
    this.ctx = null;
  }
}
