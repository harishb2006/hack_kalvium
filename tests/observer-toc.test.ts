import { describe, expect, it, vi } from 'vitest';
import { PageObserver } from '../src/engine/observer';
import { Toc, collectHeadings } from '../src/engine/toc';
import { setPage } from './helpers';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('PageObserver', () => {
  it('batches added elements into one callback and ignores REFORM UI', async () => {
    setPage('<main id="m"></main>');
    let flush: (() => void) | null = null;
    const onAdded = vi.fn();
    const obs = new PageObserver(document, onAdded, (cb) => {
      flush = cb;
      return 1;
    });
    obs.start();
    const m = document.getElementById('m')!;
    m.append(document.createElement('p'), document.createElement('pre'));
    const ui = document.createElement('div');
    ui.setAttribute('data-reform-ui', 'toc');
    document.body.append(ui);
    await tick();
    expect(onAdded).not.toHaveBeenCalled();
    flush!();
    expect(onAdded).toHaveBeenCalledTimes(1);
    const added = onAdded.mock.calls[0]![0] as Element[];
    expect(added.map((e) => e.tagName)).toEqual(['P', 'PRE']);
    obs.stop();
    expect(obs.running).toBe(false);
  });
});

describe('TOC', () => {
  it('builds entries from h1-h3 in the root, skipping nav', () => {
    setPage('<main id="m"><h1>A</h1><nav><h2>Menu</h2></nav><h2>B</h2><h4>skip</h4><h3>C</h3></main>');
    const entries = collectHeadings(document.getElementById('m')!);
    expect(entries.map((e) => e.text)).toEqual(['A', 'B', 'C']);
  });

  it('mounts in a shadow root, scrolls on click, and is removed on destroy', () => {
    setPage('<main id="m"><h1>A</h1><h2>B</h2></main>');
    const target = document.querySelector('h2')!;
    const spy = vi.fn();
    target.scrollIntoView = spy;
    const toc = new Toc();
    toc.mount(document, document.getElementById('m')!);
    const host = document.querySelector('[data-reform-ui="toc"]')!;
    expect(host.shadowRoot).toBeTruthy();
    const buttons = host.shadowRoot!.querySelectorAll('button.item');
    expect(buttons.length).toBe(2);
    (buttons[1] as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalled();
    toc.destroy();
    expect(document.querySelector('[data-reform-ui]')).toBeNull();
  });
});
