import { UI_ATTR } from '../engine/marker';
import type { WorldId } from '../themes/presets';
import { isContestRunning } from './cf-page';

const ROW = 'tr[data-submission-id]';
const ACCEPTED = '.verdict-accepted';

const CSS = `
:host { all: initial; position: fixed; inset: 0; z-index: 2147483600; display: block; cursor: pointer; }
:host([data-still]) { pointer-events: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; }
.card { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%); text-align: center; padding: 22px 34px;
  font: 700 28px/1.3 -apple-system, "Segoe UI", system-ui, sans-serif; animation: pop 0.45s cubic-bezier(.2,1.6,.4,1) both; }
.hint { display: block; margin-top: 10px; font: 12px/1.3 system-ui, sans-serif; opacity: 0.75; }
:host([data-still]) .card { animation: none; }
.leetcode .card { top: auto; bottom: 28px; left: auto; right: 28px; transform: none; font-size: 18px; color: #fff;
  background: #2cbb5d; border-radius: 12px; box-shadow: 0 10px 30px rgb(0 0 0 / 0.25); animation-name: slide; }
.pixel .card { font-family: "REFORM Pixel", ui-monospace, monospace; font-size: 22px; color: #ffcc33; background: #1f2547;
  border: 6px solid #4a54a8; box-shadow: 8px 8px 0 #000; text-shadow: 3px 3px 0 #000; }
.arcade .card { color: #fff; font-size: 44px; letter-spacing: 0.08em; text-shadow: 0 0 8px #2ef2ff, 0 0 26px #ff2bd6, 0 0 48px #ff2bd6; }
@keyframes pop { from { transform: translate(-50%, -50%) scale(0.4); opacity: 0; } }
@keyframes slide { from { transform: translateY(30px); opacity: 0; } }
`;

const TEXT: Record<WorldId, string> = { leetcode: 'Accepted ✓', pixel: 'QUEST CLEARED!', arcade: 'ACCEPTED' };

/**
 * Celebrates when a submission on the page turns Accepted (Codeforces updates verdicts
 * live on status pages). Submissions that were already accepted when the page loaded
 * never trigger. Skippable with any key or click; a still card under reduced motion;
 * never while a contest is running.
 */
export class Moments {
  private seen = new Set<string>();
  private doc: Document | null = null;
  private world: WorldId | null = null;
  private host: HTMLElement | null = null;
  private frame = 0;
  private timer = 0;
  private onKey = () => this.dismiss();
  /** For tests: how many celebrations were shown. */
  shown = 0;

  arm(doc: Document, world: WorldId): void {
    this.doc = doc;
    this.world = world;
    this.seen = new Set(
      Array.from(doc.querySelectorAll(`${ROW} ${ACCEPTED}`))
        .map((v) => v.closest(ROW)?.getAttribute('data-submission-id'))
        .filter((id): id is string => !!id),
    );
  }

  /** Called with newly added elements (from REFORM's page observer). */
  check(added: Element[]): void {
    if (!this.doc || !this.world) return;
    for (const el of added) {
      const hits = el.matches(ACCEPTED) ? [el] : Array.from(el.querySelectorAll(ACCEPTED));
      for (const v of hits) {
        const id = v.closest(ROW)?.getAttribute('data-submission-id');
        if (!id || this.seen.has(id)) continue;
        this.seen.add(id);
        if (!isContestRunning(this.doc)) this.celebrate();
      }
    }
  }

  celebrate(): void {
    const doc = this.doc;
    const world = this.world;
    if (!doc || !world) return;
    this.dismiss();
    this.shown++;
    const still = !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const host = doc.createElement('div');
    host.setAttribute(UI_ATTR, 'moment');
    host.setAttribute('role', 'status');
    if (still || world === 'leetcode') host.setAttribute('data-still', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = CSS;
    const wrap = doc.createElement('div');
    wrap.className = world;
    const card = doc.createElement('div');
    card.className = 'card';
    card.textContent = TEXT[world];
    if (!still && world !== 'leetcode') {
      const hint = doc.createElement('span');
      hint.className = 'hint';
      hint.textContent = 'click or press any key';
      card.append(hint);
    }
    const canvas = doc.createElement('canvas');
    wrap.append(canvas, card);
    shadow.append(style, wrap);
    (doc.body ?? doc.documentElement).appendChild(host);
    this.host = host;

    host.addEventListener('click', () => this.dismiss());
    doc.defaultView?.addEventListener('keydown', this.onKey, { once: true, capture: true });
    if (!still && world !== 'leetcode') this.animate(canvas, world);
    this.timer = setTimeout(() => this.dismiss(), still ? 1800 : 2800) as unknown as number;
  }

  /** Pixel confetti (Pixel Quest) or neon rings (Arcade). */
  private animate(canvas: HTMLCanvasElement, world: WorldId): void {
    const view = canvas.ownerDocument.defaultView;
    const ctx = canvas.getContext('2d');
    if (!view || !ctx) return;
    const w = (canvas.width = view.innerWidth);
    const h = (canvas.height = view.innerHeight);
    const colors = world === 'pixel' ? ['#ffcc33', '#4ade80', '#ef4444', '#3b6fe0', '#f4f0e1'] : ['#2ef2ff', '#ff2bd6', '#ffd23f'];
    const bits = Array.from({ length: 90 }, () => ({
      x: w / 2 + (Math.random() - 0.5) * 120, y: h * 0.38, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 10,
      c: colors[Math.floor(Math.random() * colors.length)]!,
    }));
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, w, h);
      if (world === 'pixel') {
        for (const b of bits) {
          b.vy += 0.45;
          b.x += b.vx;
          b.y += b.vy;
          ctx.fillStyle = b.c;
          ctx.fillRect(Math.round(b.x / 6) * 6, Math.round(b.y / 6) * 6, 6, 6);
        }
      } else {
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
          const r = ((t * 420 + i * 140) % 700) + 10;
          ctx.strokeStyle = colors[i % colors.length]!;
          ctx.globalAlpha = Math.max(0, 1 - r / 700);
          ctx.beginPath();
          ctx.arc(w / 2, h * 0.38, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (t < 2.8) this.frame = view.requestAnimationFrame(tick);
    };
    this.frame = view.requestAnimationFrame(tick);
  }

  dismiss(): void {
    clearTimeout(this.timer);
    if (this.frame) this.doc?.defaultView?.cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.doc?.defaultView?.removeEventListener('keydown', this.onKey, { capture: true });
    this.host?.remove();
    this.host = null;
  }

  disarm(): void {
    this.dismiss();
    this.doc = null;
    this.world = null;
    this.seen.clear();
  }
}
