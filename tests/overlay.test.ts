// @vitest-environment jsdom
// DOMPurify doesn't sanitize correctly under happy-dom, so these tests use jsdom (which DOMPurify supports).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractOutline } from '../src/ai/extractor';
import { Overlay, classify } from '../src/ai/overlay';
import { sanitizeAiHtml, sanitizeClone } from '../src/ai/sanitize';
import { setPage } from './helpers';

const PAGE = `<main id="m">
  <h1>Lesson</h1>
  <p id="p1">Static paragraph.</p>
  <label><input type="radio" name="q" value="a" id="qa"> Answer A</label>
  <button id="check">Check</button>
  <p id="result"></p>
  <label for="nm">Name</label><input id="nm" type="text">
  <a id="next" href="https://example.com/next">Next lesson</a>
</main>`;

const refOf = (id: string) => document.getElementById(id)!.getAttribute('data-reform-ref')!;

describe('sanitize', () => {
  it('removes scripts, handlers, javascript: URLs and forms from AI HTML', () => {
    (window as unknown as { pwned?: boolean }).pwned = false;
    const frag = sanitizeAiHtml(`
      <script>window.pwned = true</script>
      <div onclick="window.pwned = true" class="card"><a href="javascript:alert(1)">x</a></div>
      <img src=x onerror="window.pwned = true">
      <iframe src="https://evil.example"></iframe>
      <form action="https://evil.example"><input name="pw"></form>
      <svg viewBox="0 0 10 10"><path d="M0 0h10" onload="window.pwned=true"/></svg>
      <div style="background:url(https://evil.example)" data-ref="r1" data-evil="1"></div>`);
    const div = document.createElement('div');
    div.append(frag);
    const html = div.innerHTML;
    expect(html).not.toMatch(/script|onclick|onerror|onload|javascript:|iframe|<form|<input|<img|style=|data-evil/i);
    expect(html).toContain('class="card"');
    expect(html).toContain('data-ref="r1"');
    expect(html).toContain('<path');
    expect((window as unknown as { pwned?: boolean }).pwned).toBe(false);
  });

  it('clones static content without REFORM markers or interactive bits', () => {
    setPage('<p id="x" data-reform-ref="r1" data-reform-role="content" onclick="alert(1)">Hi <button>b</button><math><mi>x</mi></math></p>');
    const holder = document.createElement('div');
    holder.append(sanitizeClone(document.getElementById('x')!));
    expect(holder.innerHTML).not.toMatch(/data-reform|onclick|<button/);
    expect(holder.innerHTML).toContain('<math>');
  });
});

describe('overlay slot filling', () => {
  afterEach(() => document.querySelectorAll('[data-reform-ui]').forEach((e) => e.remove()));

  it('classifies original elements', () => {
    setPage(PAGE);
    expect(classify(document.getElementById('p1')!)).toBe('clone');
    expect(classify(document.getElementById('qa')!)).toBe('choice');
    expect(classify(document.getElementById('check')!)).toBe('click');
    expect(classify(document.getElementById('nm')!)).toBe('goto');
    expect(classify(document.getElementById('next')!)).toBe('link');
  });

  it('fills slots, forwards clicks, and drops unknown refs', () => {
    setPage(PAGE);
    extractOutline(document.getElementById('m')!);
    const clicked = vi.fn();
    document.getElementById('check')!.addEventListener('click', () => {
      clicked();
      document.getElementById('result')!.textContent = 'Scored 1/1';
    });

    const html = ['p1', 'qa', 'check', 'result', 'nm', 'next'].map((id) => `<div data-ref="${refOf(id)}"></div>`).join('') +
      '<div data-ref="r999"></div><div data-ref="x&quot;]"></div><script>alert(1)</script>';
    const overlay = new Overlay();
    const onBack = vi.fn();
    const counts = overlay.show({ doc: document, html, css: '.card { color: red } body { background: #000 }', prompt: 'cards', onBack, onRegenerate: () => {} });
    expect(counts).toEqual({ filled: 6, dropped: 2 });

    const host = document.querySelector('[data-reform-ui="overlay"]')!;
    const root = host.shadowRoot!;
    expect(root.innerHTML).not.toContain('<script');
    expect(root.querySelector('style')!.textContent).toContain(':host .card { color: red; }');
    expect(root.querySelector('style')!.textContent).toContain(':host { background: #000; }');
    expect(root.textContent).toContain('Static paragraph.');
    expect(root.querySelector('a[href="https://example.com/next"]')).toBeTruthy();

    const proxies = Array.from(root.querySelectorAll('button.reform-proxy')) as HTMLButtonElement[];
    const check = proxies.find((b) => b.textContent === 'Check')!;
    check.click();
    expect(clicked).toHaveBeenCalledTimes(1);

    const choice = proxies.find((b) => b.dataset.kind === 'choice')!;
    choice.click();
    expect((document.getElementById('qa') as HTMLInputElement).checked).toBe(true);

    const goto = proxies.find((b) => b.dataset.kind === 'goto')!;
    expect(goto.textContent).toContain('Name');
    goto.click();
    expect(onBack).toHaveBeenCalled();

    overlay.close();
    expect(document.querySelector('[data-reform-ui="overlay"]')).toBeNull();
  });

  it('refreshes cloned content after a forwarded click', async () => {
    setPage(PAGE);
    extractOutline(document.getElementById('m')!);
    document.getElementById('check')!.addEventListener('click', () => {
      document.getElementById('result')!.textContent = 'Scored 1/1';
    });
    const overlay = new Overlay();
    overlay.show({
      doc: document,
      html: `<div data-ref="${refOf('check')}"></div><div data-ref="${refOf('result')}"></div>`,
      css: '', prompt: 'x', onBack: () => {}, onRegenerate: () => {},
    });
    const root = document.querySelector('[data-reform-ui="overlay"]')!.shadowRoot!;
    (root.querySelector('button.reform-proxy') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 100));
    expect(root.textContent).toContain('Scored 1/1');
    overlay.close();
  });
});
