import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { Controller } from '../src/engine/controller';
import { buildCss } from '../src/engine/apply';
import { restoreAll } from '../src/engine/restore';
import {
  currentUser, difficulty, draftKey, findSubmitForm, isContestRunning, parseProblemUrl, preText, problemRating,
  problemTags, problemTitle, samples, submitPageUrl,
} from '../src/worlds/cf-page';
import { CfEditor, familyOf } from '../src/worlds/editor';
import { Moments } from '../src/worlds/moments';
import { WORLD_PRESETS, getWorldPreset } from '../src/worlds/presets';
import { DRAGON, GOLEM, HERO, SLIME, monsterFor } from '../src/worlds/sprites';
import { setPage } from './helpers';

const PROBLEM_URL = new URL('https://codeforces.com/problemset/problem/4/A');

const CF_PAGE = `
  <div id="body">
    <div id="header"><div class="lang-chooser"><a href="/profile/tourist_fan" class="rated-user user-blue">tourist_fan</a> | <a href="/logout">Logout</a></div></div>
    <div>
      <div id="sidebar">
        <div class="roundbox sidebox"><div class="caption titled">→ Submit?</div>
          <form class="submitForm" method="post" action="/problemset/submit?csrf_token=x" enctype="multipart/form-data">
            <input type="hidden" name="csrf_token" value="x">
            <select name="programTypeId"><option value="89">GNU G++20 13.2 (64 bit, winlibs)</option><option value="31">Python 3.13.2</option></select>
            <input type="file" name="sourceFile">
            <input class="submit" type="submit" value="Submit">
          </form>
        </div>
        <div class="roundbox sidebox"><div class="caption titled">→ Problem tags</div>
          <span class="tag-box">brute force</span><span class="tag-box">math</span><span class="tag-box" title="Difficulty">*800</span>
        </div>
      </div>
      <div id="pageContent"><div class="problemindexholder"><div class="ttypography"><div class="problem-statement">
        <div class="header"><div class="title">A. Watermelon</div><div class="time-limit"><div class="property-title">time limit per test</div>1 second</div></div>
        <div><p>${'One hot summer day Pete and his friend Billy decided to buy a watermelon. '.repeat(10)}</p></div>
        <div class="sample-tests"><div class="section-title">Examples</div>
          <div class="sample-test">
            <div class="input"><div class="title">Input</div><pre><div class="test-example-line">8</div></pre></div>
            <div class="output"><div class="title">Output</div><pre>YES</pre></div>
            <div class="input"><div class="title">Input</div><pre>3<br>1 2 3</pre></div>
            <div class="output"><div class="title">Output</div><pre>NO</pre></div>
          </div>
        </div>
      </div></div></div></div>
    </div>
  </div>`;

describe('Codeforces page parsing', () => {
  beforeEach(() => setPage(CF_PAGE));

  it('parses problem URLs', () => {
    expect(parseProblemUrl(PROBLEM_URL)).toEqual({ kind: 'problemset', contestId: '4', index: 'A' });
    expect(parseProblemUrl(new URL('https://codeforces.com/contest/1900/problem/b1'))).toEqual({ kind: 'contest', contestId: '1900', index: 'B1' });
    expect(parseProblemUrl(new URL('https://codeforces.com/gym/100001/problem/C'))?.kind).toBe('gym');
    expect(parseProblemUrl(new URL('https://codeforces.com/problemset'))).toBeNull();
    expect(draftKey({ kind: 'contest', contestId: '1', index: 'A' })).toBe('draft:cf:1:A');
    expect(submitPageUrl({ kind: 'gym', contestId: '7', index: 'B' })).toBe('https://codeforces.com/gym/7/submit?submittedProblemIndex=B');
  });

  it('reads title, rating, tags, samples and the user', () => {
    expect(problemTitle(document)).toBe('A. Watermelon');
    expect(problemRating(document)).toBe(800);
    expect(problemTags(document)).toEqual(['brute force', 'math']);
    expect(samples(document)).toEqual([{ input: '8', output: 'YES' }, { input: '3\n1 2 3', output: 'NO' }]);
    expect(currentUser(document)).toEqual({ handle: 'tourist_fan', rank: 'Expert', level: 4 });
    expect(isContestRunning(document)).toBe(false);
  });

  it('maps ratings to LeetCode-style difficulty', () => {
    expect(difficulty(800).label).toBe('Easy');
    expect(difficulty(1600).label).toBe('Medium');
    expect(difficulty(2400).label).toBe('Hard');
    expect(difficulty(null).label).toBe('Unrated');
  });

  it('finds Codeforces’ own submit form', () => {
    const f = findSubmitForm(document)!;
    expect(f.language.name).toBe('programTypeId');
    expect(f.file.name).toBe('sourceFile');
    setPage('<form><select name="programTypeId"></select></form>');
    expect(findSubmitForm(document)).toBeNull();
  });

  it('keeps line breaks in <pre> text', () => {
    setPage('<pre id="p">a<br>b<div>c</div>d</pre>');
    expect(preText(document.getElementById('p')!)).toBe('a\nb\nc\nd');
  });

  it('detects running contests', () => {
    setPage('<div id="sidebar"><div class="roundbox">Contest is running <span class="countdown">01:59:00</span></div></div>');
    expect(isContestRunning(document)).toBe(true);
  });
});

describe('sprites', () => {
  it('are square and only use palette keys', () => {
    for (const s of [HERO, SLIME, GOLEM, DRAGON]) {
      expect(s.rows.every((r) => r.length === s.rows.length)).toBe(true);
      for (const ch of s.rows.join('')) expect(ch === '.' || ch in s.palette, ch).toBe(true);
    }
  });

  it('pick a monster by rating', () => {
    expect(monsterFor(800).name).toBe('Slime');
    expect(monsterFor(1500).name).toBe('Stone Golem');
    expect(monsterFor(2600).name).toBe('Elder Dragon');
  });
});

describe('world CSS', () => {
  it('is scoped under html[data-reform-theme] (and the world marker)', () => {
    for (const t of WORLD_PRESETS) {
      const css = buildCss(t).replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of css.matchAll(/([^{}]+)\{/g)) {
        const prelude = (m[1] ?? '').trim();
        if (!prelude || prelude.startsWith('@')) continue;
        for (const sel of prelude.split(/,(?![^(]*\))/)) expect(sel.trim().startsWith('html[data-reform-theme'), sel).toBe(true);
      }
    }
  });

  it('world presets pass the theme validators', async () => {
    const { TOKEN_VALIDATORS } = await import('../src/ai/schema');
    for (const t of WORLD_PRESETS) {
      for (const [k, v] of Object.entries(t.tokens)) {
        expect(TOKEN_VALIDATORS[k as keyof typeof TOKEN_VALIDATORS].safeParse(v).success, `${t.id}.${k}`).toBe(true);
      }
    }
  });
});

describe('editor', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    setPage(CF_PAGE);
  });

  const shadow = () => document.querySelector('[data-reform-ui="cf-editor"]')!.shadowRoot!;

  it('mounts with Codeforces’ languages, a template, and the samples', async () => {
    const ed = new CfEditor();
    await ed.mount({ doc: document, problem: parseProblemUrl(PROBLEM_URL)! });
    const select = shadow().querySelector('select')!;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['89', '31']);
    expect(ed.code).toContain('#include <bits/stdc++.h>');
    expect(shadow().textContent).toContain('Sample tests (2)');
    expect(shadow().querySelectorAll('.sample').length).toBe(2);
    ed.unmount();
    expect(document.querySelector('[data-reform-ui]')).toBeNull();
  });

  it('saves and restores drafts per problem', async () => {
    const problem = parseProblemUrl(PROBLEM_URL)!;
    const ed = new CfEditor();
    await ed.mount({ doc: document, problem });
    const ta = shadow().querySelector('textarea')!;
    ta.value = 'print("YES")';
    const select = shadow().querySelector('select')!;
    select.value = '31';
    await ed.saveDraft();
    ed.unmount();
    const again = new CfEditor();
    await again.mount({ doc: document, problem });
    expect(again.code).toBe('print("YES")');
    expect(shadow().querySelector('select')!.value).toBe('31');
    again.unmount();
  });

  it('auto-indents and pairs brackets', async () => {
    const ed = new CfEditor();
    await ed.mount({ doc: document, problem: parseProblemUrl(PROBLEM_URL)! });
    const ta = shadow().querySelector('textarea')!;
    ta.value = 'int main() ';
    ta.selectionStart = ta.selectionEnd = ta.value.length;
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: '{', cancelable: true }));
    expect(ta.value).toBe('int main() {}');
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(ta.value).toBe('int main() {\n    \n}');
    ed.unmount();
  });

  it('submit needs two clicks and then uses Codeforces’ own form', async () => {
    const ed = new CfEditor();
    await ed.mount({ doc: document, problem: parseProblemUrl(PROBLEM_URL)! });
    const form = findSubmitForm(document)!;
    const clicked = vi.fn((e: Event) => e.preventDefault());
    form.button.addEventListener('click', clicked);
    let files: unknown = null;
    Object.defineProperty(form.file, 'files', { set: (v) => (files = v), get: () => files, configurable: true });
    class FakeTransfer {
      list: File[] = [];
      items = { add: (f: File) => this.list.push(f) };
      get files() {
        return this.list;
      }
    }
    (window as unknown as { DataTransfer: unknown }).DataTransfer = FakeTransfer;

    const submit = shadow().querySelector('button.submit') as HTMLButtonElement;
    submit.click();
    expect(clicked).not.toHaveBeenCalled();
    expect(submit.textContent).toBe('Confirm submit');
    submit.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(form.language.value).toBe('89');
    const [file] = files as File[];
    expect(file!.name).toBe('solution.cpp');
    expect(await file!.text()).toBe(ed.code);
    ed.unmount();
  });

  it('without the submit form (logged out) offers Codeforces’ submit page instead', async () => {
    setPage(CF_PAGE.replace(/<form[\s\S]*?<\/form>/, ''));
    const ed = new CfEditor();
    await ed.mount({ doc: document, problem: parseProblemUrl(PROBLEM_URL)! });
    expect(shadow().querySelector('button.submit')!.textContent).toBe('Open submit page');
    expect(shadow().textContent).toContain('Log in to Codeforces');
    ed.unmount();
  });

  it('maps language labels to families', () => {
    expect(familyOf('GNU G++20 13.2 (64 bit, winlibs)')?.ext).toBe('cpp');
    expect(familyOf('PyPy 3.10 (7.3.15, 64bit)')?.ext).toBe('py');
    expect(familyOf('Java 21 64bit')?.ext).toBe('java');
    expect(familyOf('Kotlin 1.9')?.ext).toBe('kt');
  });
});

describe('moments', () => {
  const table = (rows: string) => `<table class="status-frame-datatable">${rows}</table>`;

  it('celebrates only submissions that turn Accepted after load', () => {
    setPage(table('<tr data-submission-id="1"><td><span class="verdict-accepted">Accepted</span></td></tr><tr data-submission-id="2"><td id="v2">Running</td></tr>'));
    const m = new Moments();
    m.arm(document, 'pixel');
    m.check([document.querySelector('[data-submission-id="1"]')!]);
    expect(m.shown).toBe(0); // already accepted at load
    const cell = document.getElementById('v2')!;
    cell.innerHTML = '<span class="verdict-accepted">Accepted</span>';
    m.check([cell.firstElementChild!]);
    expect(m.shown).toBe(1);
    expect(document.querySelector('[data-reform-ui="moment"]')).not.toBeNull();
    m.check([cell.firstElementChild!]);
    expect(m.shown).toBe(1); // once per submission
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    expect(document.querySelector('[data-reform-ui="moment"]')).toBeNull();
    m.disarm();
  });

  it('stays quiet during a running contest', () => {
    setPage(`<div id="sidebar"><span class="countdown">00:10:00</span></div>${table('<tr data-submission-id="5"><td id="v"></td></tr>')}`);
    const m = new Moments();
    m.arm(document, 'arcade');
    const cell = document.getElementById('v')!;
    cell.innerHTML = '<span class="verdict-accepted">Accepted</span>';
    m.check([cell.firstElementChild!]);
    expect(m.shown).toBe(0);
  });
});

describe('worlds via controller', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    setPage(CF_PAGE);
  });

  const make = (url = PROBLEM_URL) => new Controller(document, url, vi.fn());
  const ui = (name: string) => document.querySelector(`[data-reform-ui="${name}"]`);

  it('LeetCode world mounts the editor and chips; switching worlds swaps the UI', async () => {
    const c = make();
    await c.applyThemeById('world-leetcode');
    expect(document.documentElement.getAttribute('data-reform-world')).toBe('leetcode');
    expect(ui('cf-editor')).not.toBeNull();
    expect(ui('cf-meta')!.shadowRoot!.textContent).toContain('Easy');

    await c.applyThemeById('world-pixel');
    expect(ui('cf-editor')).toBeNull();
    expect(ui('pixel-hud')!.shadowRoot!.textContent).toContain('tourist_fan');
    expect(ui('pixel-hud')!.shadowRoot!.textContent).toContain('Slime');

    await c.applyThemeById('world-arcade');
    expect(ui('pixel-hud')).toBeNull();
    expect(ui('arcade-bg')).not.toBeNull();

    await c.applyThemeById('dark');
    expect(document.documentElement.hasAttribute('data-reform-world')).toBe(false);
    expect(document.querySelector('[data-reform-ui]')).toBeNull();
  });

  it('restore removes every world element and marker', async () => {
    const original = document.documentElement.outerHTML;
    const c = make();
    await c.applyThemeById('world-leetcode');
    await c.restore();
    expect(document.documentElement.outerHTML).toBe(original);
  });

  it('worlds do nothing outside Codeforces', async () => {
    const c = new Controller(document, new URL('https://example.com/problemset/problem/4/A'), vi.fn());
    await c.applyThemeById('world-leetcode');
    expect(document.querySelector('[data-reform-ui]')).toBeNull();
    restoreAll(document);
  });

  it('the Theme Studio keeps the world while editing', async () => {
    const c = make();
    await c.applyThemeById('world-pixel');
    c.openStudio();
    c.studio.set('accent', '#ff00aa');
    expect(document.documentElement.getAttribute('data-reform-world')).toBe('pixel');
    expect(ui('pixel-hud')).not.toBeNull();
    await c.studio.save('new');
    expect(document.documentElement.getAttribute('data-reform-world')).toBe('pixel');
    expect(getWorldPreset('world-pixel')!.tokens.accent).toBe('#ffcc33'); // preset untouched
  });
});
