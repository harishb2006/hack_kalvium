import { UI_ATTR } from '../engine/marker';
import type { ArcadeOptions, ArcadeStop } from './arcade-scene';

/** Where arcade.content.ts publishes the three.js scene (shared content-script global). */
export const ARCADE_GLOBAL = '__reformArcade';
export type ArcadeApi = { start: (container: HTMLElement, opts: ArcadeOptions) => ArcadeStop };

function arcadeApi(): ArcadeApi | undefined {
  return (globalThis as Record<string, unknown>)[ARCADE_GLOBAL] as ArcadeApi | undefined;
}

/** CSS-only sunset that shows instantly (and stays if WebGL or the 3D script isn't available). */
const CSS = `
:host { all: initial; position: fixed; inset: 0; z-index: -1; pointer-events: none; display: block; }
.sky { position: absolute; inset: 0; background:
  radial-gradient(circle at 50% 62%, #ffd23f 0 9vmin, transparent 9.2vmin),
  linear-gradient(#0b0221 0%, #2a0b4f 45%, #7a1269 62%, #0b0221 62.2%),
  #0b0221; }
.sky::after { content: ""; position: absolute; inset: 62% 0 0; background:
  repeating-linear-gradient(90deg, rgb(255 43 214 / 0.55) 0 1px, transparent 1px 64px),
  repeating-linear-gradient(0deg, rgb(255 43 214 / 0.55) 0 1px, transparent 1px 28px); }
.scene { position: absolute; inset: 0; }
`;

/** The Arcade 3D background: a fixed layer behind the page, in REFORM's Shadow DOM. */
export class ArcadeBackground {
  private host: HTMLElement | null = null;
  private stop: ArcadeStop | null = null;
  private poll = 0;

  get mounted(): boolean {
    return !!this.host?.isConnected;
  }

  mount(doc: Document): void {
    this.unmount();
    const host = doc.createElement('div');
    host.setAttribute(UI_ATTR, 'arcade-bg');
    host.setAttribute('aria-hidden', 'true');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = CSS;
    const sky = doc.createElement('div');
    sky.className = 'sky';
    const scene = doc.createElement('div');
    scene.className = 'scene';
    shadow.append(style, sky, scene);
    (doc.body ?? doc.documentElement).appendChild(host);
    this.host = host;

    const reducedMotion = !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let tries = 0;
    const attempt = () => {
      if (!this.host) return;
      const api = arcadeApi();
      if (api) {
        try {
          this.stop = api.start(scene, { reducedMotion });
        } catch {
          /* no WebGL: keep the CSS sunset */
        }
        return;
      }
      if (++tries < 50) this.poll = setTimeout(attempt, 200) as unknown as number;
    };
    attempt();
  }

  unmount(): void {
    clearTimeout(this.poll);
    this.stop?.();
    this.stop = null;
    this.host?.remove();
    this.host = null;
  }
}
