import { beforeEach, describe, expect, it } from 'vitest';
import { findGenericRoot } from '../src/adapters/generic';
import { extractOutline } from '../src/ai/extractor';
import { LIMITS } from '../src/config';
import { REF_ATTR } from '../src/engine/marker';
import { ARTICLE_FIXTURE, setPage, testSiteHtml } from './helpers';

describe('extractor', () => {
  beforeEach(() => setPage(testSiteHtml()));

  it('outlines the test-site lesson under the size cap', () => {
    const root = findGenericRoot(document)!;
    const outline = extractOutline(root);
    expect(outline.json.length).toBeLessThanOrEqual(LIMITS.outlineChars);
    expect(outline.truncated).toBe(false);
    const types = new Set(outline.nodes.map((n) => n.type));
    for (const t of ['heading', 'paragraph', 'code', 'table', 'list', 'math', 'callout', 'button', 'input', 'link']) {
      expect(types.has(t as never), t).toBe(true);
    }
    const code = outline.nodes.find((n) => n.type === 'code');
    expect(code && 'lang' in code && code.lang).toBe('python');
  });

  it('every node has exactly one matching data-reform-ref on the page', () => {
    const outline = extractOutline(findGenericRoot(document)!);
    for (const node of outline.nodes) {
      expect(document.querySelectorAll(`[${REF_ATTR}="${node.ref}"]`).length, node.ref).toBe(1);
    }
    expect(document.querySelectorAll(`[${REF_ATTR}]`).length).toBe(outline.nodes.length);
  });

  it('never includes input values', () => {
    (document.getElementById('ask-name') as HTMLInputElement).value = 'TYPED-SECRET';
    (document.getElementById('ask-question') as HTMLTextAreaElement).value = 'TYPED-QUESTION';
    const outline = extractOutline(findGenericRoot(document)!);
    expect(outline.json).not.toContain('TYPED-SECRET');
    expect(outline.json).not.toContain('TYPED-QUESTION');
    const input = outline.nodes.find((n) => n.type === 'input' && n.text === 'Your name');
    expect(input).toBeTruthy();
  });

  it('keeps form defaults and link destinations out of the provider outline', () => {
    setPage(`<main><p>Comment <textarea>PRIVATE_DEFAULT</textarea>
      <span contenteditable>PRIVATE_EDITOR</span></p>
      <button>Search</button><input type="submit" value="PRIVATE_SUBMIT">
      <a href="/sign-in?token=PRIVATE_TOKEN">Sign in</a></main>`);
    const outline = extractOutline(document.querySelector('main')!);
    expect(outline.json).not.toContain('PRIVATE_');
    expect(outline.nodes).toContainEqual(expect.objectContaining({ type: 'link', text: 'Sign in' }));
  });

  it('labels radio buttons from their <label>', () => {
    const outline = extractOutline(findGenericRoot(document)!);
    const radios = outline.nodes.filter((n) => n.type === 'input').map((n) => ('text' in n ? n.text : ''));
    expect(radios).toContain('Θ(n²)');
  });

  it('truncates long text and respects the cap', () => {
    setPage(`<main>${Array.from({ length: 400 }, (_, i) => `<p>${`para ${i} `.repeat(80)}</p>`).join('')}</main>`);
    const outline = extractOutline(document.querySelector('main')!, 5000);
    expect(outline.truncated).toBe(true);
    expect(outline.json.length).toBeLessThanOrEqual(5000);
    for (const n of outline.nodes) if ('text' in n) expect(n.text.length).toBeLessThanOrEqual(LIMITS.nodeText);
  });

  it('skips hidden elements and scripts, and re-extraction resets refs', () => {
    setPage(`<main><p>visible</p><p hidden>hidden one</p><p style="display:none">hidden two</p>${ARTICLE_FIXTURE}</main>`);
    const main = document.querySelector('main')!;
    const first = extractOutline(main);
    expect(first.json).not.toContain('hidden one');
    expect(first.json).not.toContain('hidden two');
    expect(first.json).not.toContain('secret-value');
    const second = extractOutline(main);
    expect(document.querySelectorAll(`[${REF_ATTR}]`).length).toBe(second.nodes.length);
  });
});
