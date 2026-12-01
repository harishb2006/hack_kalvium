import { UI_ATTR } from '../engine/marker';
import type { WorldId } from '../themes/presets';
import { ArcadeBackground } from './arcade-bridge';
import {
  currentUser, difficulty, parseProblemUrl, problemRating, problemTags, problemTitle,
} from './cf-page';
import { CfEditor } from './editor';
import { PixelHud } from './hud';
import { Moments } from './moments';

const META_CSS = `
:host { all: initial; display: block; margin: 4px 0 14px; font: 12px/1.4 -apple-system, "Segoe UI", system-ui, sans-serif; }
.row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.chip { padding: 2px 10px; border-radius: 999px; background: var(--r-surface, #f2f3f5); color: var(--r-muted, #595959); }
.easy { color: #00a74a; background: color-mix(in srgb, #00af9b 14%, transparent); font-weight: 600; }
.medium { color: #c27c00; background: color-mix(in srgb, #ffb800 16%, transparent); font-weight: 600; }
.hard { color: #e0263b; background: color-mix(in srgb, #ff2d55 13%, transparent); font-weight: 600; }
.none { font-weight: 600; }
`;

/** LeetCode-style difficulty + tag chips under the problem title (REFORM UI, Shadow DOM). */
function mountMeta(doc: Document): HTMLElement | null {
  const header = doc.querySelector('.problem-statement > .header');
  if (!header) return null;
  const rating = problemRating(doc);
  const diff = difficulty(rating);
  const host = doc.createElement('div');
  host.setAttribute(UI_ATTR, 'cf-meta');
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = META_CSS;
  const row = doc.createElement('div');
  row.className = 'row';
  const chip = (text: string, cls = '') => {
    const c = doc.createElement('span');
    c.className = `chip ${cls}`;
    c.textContent = text;
    return c;
  };
  row.append(chip(diff.label, diff.tone));
  if (rating) row.append(chip(`Rating ${rating}`));
  problemTags(doc).slice(0, 6).forEach((t) => row.append(chip(t)));
  shadow.append(style, row);
  header.after(host);
  return host;
}

/**
 * Turns Codeforces worlds on and off. Idempotent: calling sync() again with the same
 * world (e.g. while the Theme Studio tweaks colours) changes nothing.
 */
export class WorldRuntime {
  private active: WorldId | null = null;
  private href = '';
  readonly editor = new CfEditor();
  readonly hud = new PixelHud();
  readonly arcade = new ArcadeBackground();
  readonly moments = new Moments();
  private meta: HTMLElement | null = null;

  get world(): WorldId | null {
    return this.active;
  }

  sync(doc: Document, url: URL, world: WorldId | undefined, adapterId: string): void {
    if (!world || adapterId !== 'codeforces') return this.stop();
    if (world === this.active && url.href === this.href) return;
    this.stop();
    this.active = world;
    this.href = url.href;
    const problem = parseProblemUrl(url);

    if (world === 'leetcode' && problem) {
      this.meta = mountMeta(doc);
      void this.editor.mount({ doc, problem });
    }
    if (world === 'pixel') {
      this.hud.mount(doc, {
        user: currentUser(doc),
        problem: problem ? { title: problemTitle(doc), rating: problemRating(doc), tags: problemTags(doc) } : null,
      });
    }
    if (world === 'arcade') this.arcade.mount(doc);
    this.moments.arm(doc, world);
  }

  onAdded(added: Element[]): void {
    if (this.active) this.moments.check(added);
  }

  stop(): void {
    this.editor.unmount();
    this.hud.unmount();
    this.arcade.unmount();
    this.moments.disarm();
    this.meta?.remove();
    this.meta = null;
    this.active = null;
    this.href = '';
  }
}
