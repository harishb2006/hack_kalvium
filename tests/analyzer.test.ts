import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analyzer';
import { markEl } from '../src/engine/marker';
import { setPage } from './helpers';

describe('analyzer', () => {
  it('counts roles, small text and overflowing elements', () => {
    setPage(`
      <h1 id="a">Big</h1><h2 id="b">Smaller</h2>
      <p style="font-size: 11px">tiny words</p>
      <p style="font-size: 18px">normal words</p>
      <div id="wide">wide</div>`);
    markEl(document.getElementById('a')!, 'heading');
    markEl(document.getElementById('b')!, 'heading');
    const wide = document.getElementById('wide')!;
    wide.getBoundingClientRect = () => ({ width: 5000 }) as DOMRect;

    const stats = analyze(document, window);
    expect(stats.roles.heading).toBe(2);
    expect(stats.roles.code).toBe(0);
    expect(stats.smallText).toBe(1);
    expect(stats.overflow).toBe(1);
  });
});
