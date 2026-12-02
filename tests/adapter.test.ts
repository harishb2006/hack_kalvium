import { beforeEach, describe, expect, it } from 'vitest';
import { pickAdapter } from '../src/adapters';
import { findGenericRoot, genericAdapter, markFrame, markGenericPage, scoreContentRoot } from '../src/adapters/generic';
import { kalviumAdapter } from '../src/adapters/kalvium';
import { ROLE_ATTR, clearMarks, markEl } from '../src/engine/marker';
import { ARTICLE_FIXTURE, setPage, testSiteHtml } from './helpers';

const role = (sel: string) => document.querySelector(sel)?.getAttribute(ROLE_ATTR);

describe('generic adapter', () => {
  beforeEach(() => setPage(ARTICLE_FIXTURE));

  it('finds the paragraph-heavy element when there is no <main>', () => {
    expect(scoreContentRoot(document)?.id).toBe('post');
    expect(findGenericRoot(document)?.id).toBe('post');
  });

  it('prefers <main>/<article> when they hold enough text', () => {
    setPage(`<main id="m"><p>${'x '.repeat(400)}</p></main><div><p>${'y '.repeat(50)}</p></div>`);
    expect(findGenericRoot(document)?.id).toBe('m');
  });

  it('picks a visible reading landmark over hidden content and navigation text', () => {
    const text = 'This is a sufficiently long paragraph for the reading area. '.repeat(20);
    setPage(`<main hidden><p>${text}</p></main>
      <div role="main" id="visible"><nav><p>${text.repeat(3)}</p></nav><article id="body"><p>${text}</p></article></div>`);
    expect(findGenericRoot(document)?.id).toBe('body');
  });

  it('returns null (adapter "none") when the page has too little text', () => {
    setPage('<main><p>Short.</p></main>');
    expect(findGenericRoot(document)).toBeNull();
  });

  it('marks roles inside the root and page chrome outside it', () => {
    const root = findGenericRoot(document)!;
    markEl(root, 'content');
    genericAdapter.mark(root);
    genericAdapter.markPage!(document);
    expect(role('#post')).toBe('content');
    expect(role('h1')).toBe('heading');
    expect(role('pre')).toBe('code');
    expect(role('table')).toBe('table');
    expect(role('blockquote')).toBe('callout');
    expect(role('.warning')).toBe('callout');
    expect(role('#post a')).toBe('interactive');
    expect(role('button')).toBe('interactive');
    expect(role('input')).toBe('interactive');
    expect(role('header nav')).toBe('nav');
    expect(role('aside')).toBe('aside');
  });

  it('is idempotent and clearMarks removes everything', () => {
    const root = findGenericRoot(document)!;
    genericAdapter.mark(root);
    const before = document.body.innerHTML;
    genericAdapter.mark(root);
    expect(document.body.innerHTML).toBe(before);
    clearMarks(document);
    expect(document.querySelector(`[${ROLE_ATTR}]`)).toBeNull();
  });

  it('refines inside a <main> that also wraps toolbars and side panels', () => {
    setPage(`<main id="m">
      <header class="titlebar"><h1 id="t">Title</h1><nav><a href="#">Article</a></nav></header>
      <div class="side-panel"><p>${'Tools and settings panel text. '.repeat(2)}</p></div>
      <div id="body"><div id="text">
        <p>${'Real article text that is long. '.repeat(20)}</p>
        <p>${'More real article text here. '.repeat(20)}</p>
      </div></div>
    </main>`);
    const root = findGenericRoot(document)!;
    expect(root.id).toBe('text');
    markFrame(root);
    expect(role('#body')).toBe('frame');
    expect(role('#m')).toBe('frame');
    expect(document.body.hasAttribute(ROLE_ATTR)).toBe(false);
    markGenericPage(document);
    expect(role('#t')).toBe('heading'); // title in an article header still gets heading colours
  });

  it('does not mark a site-banner <h1> as a heading', () => {
    setPage('<header><h1 id="logo">Site</h1></header><main><p>x</p></main>');
    markGenericPage(document);
    expect(role('#logo')).toBeNull();
  });

  it('finds the lesson on the test site', () => {
    setPage(testSiteHtml());
    expect(findGenericRoot(document)?.id).toBe('lesson');
  });
});

describe('adapter selection', () => {
  it('uses kalvium on kalvium.community lesson pages only', () => {
    expect(pickAdapter(new URL('https://kalvium.community/livebooks/abc')).id).toBe('kalvium');
    expect(pickAdapter(new URL('https://app.kalvium.community/lesson/1')).id).toBe('kalvium');
    expect(pickAdapter(new URL('https://example.com/')).id).toBe('generic');
    expect(pickAdapter(new URL('https://notkalvium.community.evil.com/')).id).toBe('generic');
  });

  it('kalvium adapter refuses excluded assessment URLs', () => {
    expect(kalviumAdapter.matches(new URL('https://kalvium.community/assessment/42'))).toBe(false);
    expect(kalviumAdapter.matches(new URL('https://kalvium.community/exams/final'))).toBe(false);
  });
});
