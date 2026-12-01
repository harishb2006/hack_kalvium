import { describe, expect, it } from 'vitest';
import { pickAdapter } from '../src/adapters';
import { codeforcesAdapter } from '../src/adapters/codeforces';
import { markFrame } from '../src/adapters/generic';
import { leetcodeAdapter } from '../src/adapters/leetcode';
import { isExcludedUrl } from '../src/config';
import { ROLE_ATTR, markEl } from '../src/engine/marker';
import { collectHeadings } from '../src/engine/toc';
import { setPage } from './helpers';

const role = (sel: string) => document.querySelector(sel)?.getAttribute(ROLE_ATTR) ?? null;
const para = (s: string) => `<p>${s.repeat(12)}</p>`;

// Trimmed copies of the real page structure (checked against live pages on 2026-12-01).
const CODEFORCES = `
  <div id="body">
    <div id="header"><a href="/"><img src="/logo.png"></a></div>
    <div class="roundbox menu-box"><div class="menu-list-container"><ul class="menu-list"><li><a href="/">Home</a></li></ul></div></div>
    <div id="sidebar"><div class="roundbox sidebox"><div class="caption titled">Virtual participation</div><p>Virtual contest text.</p></div></div>
    <div class="second-level-menu"><ul><li><a href="/problems">Problems</a></li></ul></div>
    <div id="pageContent" class="content-with-sidebar">
      <div class="problemindexholder"><div class="ttypography"><div class="problem-statement">
        <div class="header"><div class="title">A. Theatre Square</div><div class="time-limit"><div class="property-title">time limit per test</div>1 second</div></div>
        <div>${para('Theatre Square in the capital city of Berland is rectangular. ')}</div>
        <div class="input-specification"><div class="section-title">Input</div><p>The input contains three positive integers.</p></div>
        <div class="output-specification"><div class="section-title">Output</div><p>Write the needed number of flagstones.</p></div>
        <div class="sample-tests"><div class="section-title">Examples</div>
          <div class="sample-test"><div class="input"><div class="title">Input<div class="input-output-copier">Copy</div></div><pre>6 6 4</pre></div>
          <div class="output"><div class="title">Output</div><pre>4</pre></div></div></div>
        <div class="note"><div class="section-title">Note</div><p>Use 64-bit integers.</p></div>
      </div></div></div>
    </div>
  </div>`;

const LEETCODE = `
  <div id="__next"><div class="h-[100vh]"><nav id="navbar"><a href="/problemset">Problem List</a></nav>
    <main id="main-content"><div id="qd-content"><div class="flexlayout__layout">
      <div class="flexlayout__tab" id="desc-tab"><div class="flex h-full w-full"><div id="scroll" class="flex w-full flex-1">
        <div class="title"><a href="/problems/two-sum/">1. Two Sum</a></div>
        <div class="tags"><span>Easy</span><button>Topics</button></div>
        <div data-track-load="description_content">
          ${para('You are given an array of integers nums and an integer target. ')}
          ${para('You may assume that each input would have exactly one solution. ')}
          <div class="example-block"><strong>Input:</strong> <span class="example-io">nums = [2,7,11,15]</span></div>
        </div>
      </div></div></div>
      <div class="flexlayout__tab" id="editor-tab"><div class="monaco-editor"><div class="view-lines">class Solution {}</div></div></div>
    </div></div></main></div></div>`;

describe('adapter selection for coding sites', () => {
  it('matches LeetCode and Codeforces hosts only', () => {
    expect(pickAdapter(new URL('https://leetcode.com/problems/two-sum/description/')).id).toBe('leetcode');
    expect(pickAdapter(new URL('https://leetcode.cn/problems/two-sum/')).id).toBe('leetcode');
    expect(pickAdapter(new URL('https://codeforces.com/problemset/problem/1/A')).id).toBe('codeforces');
    expect(pickAdapter(new URL('https://m1.codeforces.com/contest/1900/problem/A')).id).toBe('codeforces');
    expect(pickAdapter(new URL('https://fakeleetcode.com/')).id).toBe('generic');
  });

  it('contest pages are allowed (only exam/assessment paths are excluded)', () => {
    expect(isExcludedUrl(new URL('https://codeforces.com/contest/1900/problem/A'))).toBe(false);
    expect(isExcludedUrl(new URL('https://codeforces.com/gym/100001/problem/A'))).toBe(false);
    expect(isExcludedUrl(new URL('https://leetcode.com/contest/weekly-contest-400/problems/x/'))).toBe(false);
  });
});

describe('codeforces adapter', () => {
  it('uses the problem statement as the root and marks its parts', () => {
    setPage(CODEFORCES);
    const root = codeforcesAdapter.findContentRoot(document)!;
    expect(root.className).toBe('problem-statement');
    markEl(root, 'content');
    codeforcesAdapter.mark(root);
    codeforcesAdapter.markPage!(document);
    expect(role('.header > .title')).toBe('heading');
    expect(role('.input-specification .section-title')).toBe('heading');
    expect(role('.sample-test pre')).toBe('code');
    expect(role('.note')).toBe('callout');
    expect(role('#sidebar')).toBe('aside');
    expect(role('.second-level-menu')).toBe('nav');
    expect(role('.input-output-copier')).toBeNull(); // Codeforces' copy button keeps its own behaviour
    expect(collectHeadings(root).map((h) => h.text)).toEqual(['A. Theatre Square', 'Input', 'Output', 'Examples', 'Note']);
  });

  it('extra CSS is scoped and styles Codeforces widgets', () => {
    for (const line of codeforcesAdapter.extraCss!.split('\n').filter((l) => l.includes('{'))) {
      expect(line.trim().startsWith('html[data-reform-theme]')).toBe(true);
    }
    expect(codeforcesAdapter.extraCss).toContain('.roundbox');
  });

  it('falls back to blog posts', () => {
    setPage(`<div id="pageContent"><div class="ttypography">${para('Editorial text. ')}</div></div>`);
    expect(codeforcesAdapter.findContentRoot(document)!.className).toBe('ttypography');
  });
});

describe('leetcode adapter', () => {
  it('themes the description pane only and never frames the editor or top bar', () => {
    setPage(LEETCODE);
    const root = leetcodeAdapter.findContentRoot(document)!;
    expect(root.id).toBe('scroll'); // includes the title and tags, not just the description text
    markEl(root, 'content');
    markFrame(root, leetcodeAdapter.frameBoundary);
    leetcodeAdapter.mark(root);
    expect(role('#desc-tab')).toBe('frame');
    expect(role('.flexlayout__layout')).toBeNull();
    expect(role('#main-content')).toBeNull();
    expect(role('#editor-tab')).toBeNull();
    expect(document.querySelector('.monaco-editor [data-reform-role]')).toBeNull();
    expect(role('.title a')).toBe('interactive');
  });

  it('falls back to generic detection on non-problem pages', () => {
    setPage(`<main>${para('A LeetCode discuss post with plenty of text. ')}</main>`);
    expect(leetcodeAdapter.findContentRoot(document)?.tagName).toBe('MAIN');
  });
});
