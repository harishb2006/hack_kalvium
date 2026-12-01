import { defineContentScript } from 'wxt/utils/define-content-script';
import { startArcade } from '../src/worlds/arcade-scene';
import { ARCADE_GLOBAL, type ArcadeApi } from '../src/worlds/arcade-bridge';

/**
 * three.js is large, so the Arcade 3D scene ships in its own content script that only
 * runs on Codeforces. Content scripts of one extension share a global scope, so the
 * main script picks the scene up from there (see arcade-bridge.ts).
 */
export default defineContentScript({
  matches: ['*://codeforces.com/*', '*://*.codeforces.com/*'],
  runAt: 'document_idle',
  main() {
    const api: ArcadeApi = { start: startArcade };
    (globalThis as Record<string, unknown>)[ARCADE_GLOBAL] = api;
  },
});
