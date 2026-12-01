import { browser } from 'wxt/browser';
import type { WorldId } from '../themes/presets';
import arcadeCss from './arcade.css?inline';
import leetcodeCss from './leetcode.css?inline';
import pixelCss from './pixel.css?inline';

export const PIXEL_FONT_PATH = '/fonts/PressStart2P-Regular.ttf';

/** The bundled pixel font (SIL OFL 1.1), loaded from the extension package. */
function pixelFontFace(): string {
  let url = '';
  try {
    url = browser.runtime.getURL(PIXEL_FONT_PATH as never);
  } catch {
    return ''; // outside the extension (tests, harness): fall back to the mono font
  }
  return `@font-face { font-family: "REFORM Pixel"; src: url("${url}") format("truetype"); font-display: swap; }`;
}

export function worldCss(world: WorldId): string {
  switch (world) {
    case 'leetcode': return leetcodeCss;
    case 'pixel': return `${pixelFontFace()}\n${pixelCss}`;
    case 'arcade': return arcadeCss;
  }
}
