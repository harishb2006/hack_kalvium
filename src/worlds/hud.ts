import { UI_ATTR } from '../engine/marker';
import type { CfUser } from './cf-page';
import { HERO, drawSprite, monsterFor } from './sprites';

export type HudInfo = {
  user: CfUser | null;
  problem: { title: string; rating: number | null; tags: string[] } | null;
};

const CSS = `
:host { all: initial; position: fixed; left: 16px; bottom: 16px; z-index: 2147482000; display: block;
  font: 12px/1.5 var(--r-mono, ui-monospace, monospace); color: var(--r-text, #f4f0e1); }
.hud[data-collapsed] { width: 230px; }
.hud[data-collapsed] .foe { display: block; }
.foe { display: none; }
.hud { width: 270px; background: var(--r-surface, #1f2547); border: 4px solid var(--r-border, #4a54a8);
  box-shadow: 6px 6px 0 0 rgb(0 0 0 / 0.85); image-rendering: pixelated; }
.hud[data-collapsed] .body { display: none; }
.px { font-family: "REFORM Pixel", var(--r-mono, monospace); font-size: 9px; letter-spacing: 0; line-height: 1.6; }
.top { display: flex; gap: 10px; align-items: center; padding: 8px; }
canvas { image-rendering: pixelated; flex: none; }
.who { flex: 1; min-width: 0; }
.name { color: var(--r-accent, #ffcc33); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 2px 2px 0 #000; }
.rank { color: var(--r-muted, #b4b0cf); }
.toggle { all: unset; cursor: pointer; padding: 2px 6px; color: var(--r-muted, #b4b0cf); }
.toggle:focus-visible { outline: 2px solid var(--r-accent, #ffcc33); }
.bar { height: 10px; background: #0d1022; border: 2px solid #000; margin: 4px 0; position: relative; }
.bar > i { position: absolute; inset: 0 auto 0 0; display: block; }
.xp > i { background: repeating-linear-gradient(90deg, #ffcc33 0 6px, #e0a800 6px 8px); }
.hp > i { background: repeating-linear-gradient(90deg, #ef4444 0 6px, #b91c1c 6px 8px); }
.body { padding: 0 8px 8px; }
.quest { border-top: 4px dashed var(--r-border, #4a54a8); padding-top: 8px; margin-top: 4px; }
.mon { display: flex; gap: 10px; align-items: center; }
.title { color: var(--r-text, #f4f0e1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
ul { list-style: none; margin: 6px 0 0; padding: 0; }
li::before { content: "▢ "; color: var(--r-accent, #ffcc33); }
.reward { color: var(--r-accent, #ffcc33); }
`;

/** Pixel Quest HUD: your rank as a level, and the open problem as a monster to beat. */
export class PixelHud {
  private host: HTMLElement | null = null;

  get mounted(): boolean {
    return !!this.host?.isConnected;
  }

  mount(doc: Document, info: HudInfo): void {
    this.unmount();
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };
    const host = el('div');
    host.setAttribute(UI_ATTR, 'pixel-hud');
    const shadow = host.attachShadow({ mode: 'open' });
    const hud = el('section', 'hud');
    hud.setAttribute('aria-label', 'Pixel Quest status');

    const hero = el('canvas') as HTMLCanvasElement;
    drawSprite(hero, HERO, 3);
    hero.setAttribute('aria-hidden', 'true');
    const who = el('div', 'who');
    const user = info.user;
    who.append(
      el('div', 'name px', user ? user.handle : 'Adventurer'),
      el('div', 'rank', user ? `LV ${Math.max(1, user.level)} · ${user.rank}` : 'Log in to start your journey'),
    );
    // Starts collapsed (one compact row) so it never covers the statement; click to expand.
    hud.setAttribute('data-collapsed', '');
    const toggle = el('button', 'toggle px', '▴') as HTMLButtonElement;
    toggle.setAttribute('aria-label', 'Show quest details');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      const c = hud.toggleAttribute('data-collapsed');
      toggle.textContent = c ? '▴' : '▾';
      toggle.setAttribute('aria-expanded', String(!c));
      toggle.setAttribute('aria-label', c ? 'Show quest details' : 'Hide quest details');
    });
    const top = el('div', 'top');
    top.append(hero, who);
    if (info.problem) {
      const foe = el('canvas', 'foe') as HTMLCanvasElement;
      drawSprite(foe, monsterFor(info.problem.rating).sprite, 3);
      foe.title = `${monsterFor(info.problem.rating).name}${info.problem.rating ? ` · LV ${info.problem.rating}` : ''}`;
      foe.setAttribute('aria-hidden', 'true');
      top.append(foe);
    }
    top.append(toggle);

    const body = el('div', 'body');
    const xp = el('div', 'bar xp');
    xp.setAttribute('role', 'img');
    const level = user ? Math.max(1, user.level) : 0;
    xp.setAttribute('aria-label', `Rank progress ${level} of 8`);
    const xpFill = el('i');
    xpFill.style.width = `${(level / 8) * 100}%`;
    xp.append(xpFill);
    body.append(el('div', 'px', 'RANK XP'), xp);

    if (info.problem) {
      const { title, rating, tags } = info.problem;
      const monster = monsterFor(rating);
      const quest = el('div', 'quest');
      const mon = el('div', 'mon');
      const sprite = el('canvas') as HTMLCanvasElement;
      drawSprite(sprite, monster.sprite, 4);
      sprite.setAttribute('aria-hidden', 'true');
      const text = el('div', 'who');
      text.append(el('div', 'px', 'QUEST'), el('div', 'title', title || 'Unknown problem'), el('div', 'rank', `${monster.name}${rating ? ` · LV ${rating}` : ''}`));
      mon.append(sprite, text);
      const hp = el('div', 'bar hp');
      hp.setAttribute('role', 'img');
      hp.setAttribute('aria-label', rating ? `Difficulty ${rating}` : 'Unrated');
      const hpFill = el('i');
      hpFill.style.width = `${Math.min(100, ((rating ?? 800) / 3500) * 100)}%`;
      hp.append(hpFill);
      quest.append(mon, hp, el('div', 'reward', rating ? `Reward: +${rating} XP` : 'Reward: glory'));
      if (tags.length) {
        const ul = el('ul');
        tags.slice(0, 4).forEach((t) => ul.append(el('li', '', t)));
        quest.append(ul);
      }
      body.append(quest);
    }

    hud.append(top, body);
    shadow.append(el('style', '', CSS), hud);
    (doc.body ?? doc.documentElement).appendChild(host);
    this.host = host;
  }

  unmount(): void {
    this.host?.remove();
    this.host = null;
  }
}
