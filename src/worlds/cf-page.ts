/** Read-only helpers that pull data out of the current Codeforces page (no API calls). */

export type CfProblem = { kind: 'problemset' | 'contest' | 'gym'; contestId: string; index: string };

export function parseProblemUrl(url: URL): CfProblem | null {
  const p = url.pathname;
  let m = p.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)\/?$/);
  if (m) return { kind: 'problemset', contestId: m[1]!, index: m[2]!.toUpperCase() };
  m = p.match(/^\/(contest|gym)\/(\d+)\/problem\/([A-Za-z0-9]+)\/?$/);
  if (m) return { kind: m[1] as 'contest' | 'gym', contestId: m[2]!, index: m[3]!.toUpperCase() };
  return null;
}

export function draftKey(p: CfProblem): string {
  return `draft:cf:${p.contestId}:${p.index}`;
}

/** Codeforces' own submit page for this problem (used when the sidebar form isn't there). */
export function submitPageUrl(p: CfProblem): string {
  const base = p.kind === 'gym' ? 'gym' : 'contest';
  return `https://codeforces.com/${base}/${p.contestId}/submit?submittedProblemIndex=${encodeURIComponent(p.index)}`;
}

const squash = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

export function problemTitle(doc: Document): string {
  return squash(doc.querySelector('.problem-statement .header .title')?.textContent);
}

function tagBoxes(doc: Document): string[] {
  return Array.from(doc.querySelectorAll('.tag-box')).map((t) => squash(t.textContent)).filter(Boolean);
}

/** The "*1500" difficulty tag in the sidebar. */
export function problemRating(doc: Document): number | null {
  for (const t of tagBoxes(doc)) {
    const m = t.match(/^\*(\d{3,4})$/);
    if (m) return Number(m[1]);
  }
  return null;
}

export function problemTags(doc: Document): string[] {
  return tagBoxes(doc).filter((t) => !/^\*\d+$/.test(t));
}

export type Difficulty = { label: 'Easy' | 'Medium' | 'Hard' | 'Unrated'; tone: 'easy' | 'medium' | 'hard' | 'none' };

/** LeetCode-style buckets for a Codeforces rating. */
export function difficulty(rating: number | null): Difficulty {
  if (rating === null) return { label: 'Unrated', tone: 'none' };
  if (rating <= 1200) return { label: 'Easy', tone: 'easy' };
  if (rating <= 1900) return { label: 'Medium', tone: 'medium' };
  return { label: 'Hard', tone: 'hard' };
}

/** Text of a <pre>, keeping line breaks from <br> and per-line <div>s (newer CF markup). */
export function preText(pre: Element): string {
  const lines = pre.querySelectorAll('.test-example-line');
  if (lines.length) return Array.from(lines).map((l) => l.textContent ?? '').join('\n');
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === 3) out += n.textContent ?? '';
    else if (n.nodeName === 'BR') out += '\n';
    else {
      const block = n.nodeName === 'DIV';
      if (block && out && !out.endsWith('\n')) out += '\n';
      n.childNodes.forEach(walk);
      if (block && !out.endsWith('\n')) out += '\n';
    }
  };
  pre.childNodes.forEach(walk);
  return out.replace(/\n+$/, '');
}

export type Sample = { input: string; output: string };

export function samples(doc: Document): Sample[] {
  const inputs = Array.from(doc.querySelectorAll('.sample-test .input pre'));
  const outputs = Array.from(doc.querySelectorAll('.sample-test .output pre'));
  return inputs.map((pre, i) => ({ input: preText(pre), output: outputs[i] ? preText(outputs[i]!) : '' }));
}

export const RANKS: { cls: string; name: string }[] = [
  { cls: 'user-gray', name: 'Newbie' },
  { cls: 'user-green', name: 'Pupil' },
  { cls: 'user-cyan', name: 'Specialist' },
  { cls: 'user-blue', name: 'Expert' },
  { cls: 'user-violet', name: 'Candidate Master' },
  { cls: 'user-orange', name: 'Master' },
  { cls: 'user-red', name: 'Grandmaster' },
  { cls: 'user-legendary', name: 'Legendary Grandmaster' },
];

export type CfUser = { handle: string; rank: string; level: number };

/** The logged-in user from the page header, with their rank from Codeforces' colour class. */
export function currentUser(doc: Document): CfUser | null {
  const link = doc.querySelector('#header a[href^="/profile/"], .lang-chooser a[href^="/profile/"]');
  if (!link) return null;
  const handle = squash(link.textContent) || decodeURIComponent(link.getAttribute('href')!.split('/').pop() ?? '');
  const i = RANKS.findIndex((r) => link.classList.contains(r.cls));
  return { handle, rank: i >= 0 ? RANKS[i]!.name : 'Unrated', level: i + 1 };
}

/** True while a contest is live on this page (worlds keep moments off then). */
export function isContestRunning(doc: Document): boolean {
  const sidebar = doc.querySelector('#sidebar');
  if (!sidebar) return false;
  return !!sidebar.querySelector('.countdown') || /contest is running|соревнование идёт/i.test(sidebar.textContent ?? '');
}

export type SubmitForm = {
  form: HTMLFormElement;
  language: HTMLSelectElement;
  file: HTMLInputElement;
  button: HTMLElement;
};

/** Codeforces' own sidebar submit box (only present when logged in). */
export function findSubmitForm(doc: Document): SubmitForm | null {
  for (const form of Array.from(doc.querySelectorAll('form'))) {
    const language = form.querySelector('select[name="programTypeId"]') as HTMLSelectElement | null;
    const file = form.querySelector('input[type="file"][name="sourceFile"]') as HTMLInputElement | null;
    const button = form.querySelector('input[type="submit"], button[type="submit"], .submit') as HTMLElement | null;
    if (language && file && button) return { form: form as HTMLFormElement, language, file, button };
  }
  return null;
}

export type Language = { value: string; label: string };

export function languagesFrom(select: HTMLSelectElement | null): Language[] {
  if (!select) return [];
  return Array.from(select.options).map((o) => ({ value: o.value, label: squash(o.textContent) })).filter((l) => l.value);
}
