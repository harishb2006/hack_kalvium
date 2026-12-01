# REFORM — build plan for Claude Code

> Better interfaces. Same websites.

REFORM is a Firefox extension that transforms how existing websites look, without touching
their backend or breaking their functionality. Users can:

1. Pick a **preset theme** (Minimal, Dark, Focus, Big text, Sepia), instant and offline.
2. Type a prompt and get an **AI Restyle**: the AI returns design tokens + scoped CSS that is
   applied live on the real page.
3. Type a prompt and get an **AI Rebuild**: the AI designs a brand-new HTML layout for the
   page's content, shown in an overlay on top of the untouched original page.
4. **Restore** the original site instantly, at any time, without a reload.

Timeline: Day 1 = Wed Dec 2, Day 2 = Thu Dec 3, hackathon = Fri Dec 4, 2026.

---

## How to use this file with Claude Code

1. Put `CLAUDE.md` and `PLAN.md` in the repo root.
2. Start each session with: *"Read PLAN.md. Do task T<n> only. When done, run the tests,
   tell me exactly how to verify it manually in Firefox, then stop."*
3. Verify it yourself in Firefox, commit, then move to the next task.
4. Never ask for several tasks at once; each task has acceptance criteria to check.

---

## 1. Architecture

```
User opens a page
      │
content script (runs on every page)
      ├─ config check: excluded page? → do nothing
      ├─ load prefs for this site → auto-apply saved theme
      ├─ adapter selection: kalvium.ts if matched, else generic.ts
      │     └─ marker: adds data-reform-role="content|heading|code|table|nav|aside|callout|interactive"
      ├─ apply: sets html[data-reform-theme], injects <style id="reform-style">
      │         (base.css + token CSS for the chosen theme)
      ├─ observer: MutationObserver re-marks new nodes (debounced)
      └─ restore: removes attribute, style, markers' effects, TOC, overlay

popup  ── messages ──► content script     (apply / restore / state)
popup  ── messages ──► background ──► AI provider (fetch, streaming)
                         │
                         └─► content script: AI result → validate → apply or overlay
options page: AI provider settings, custom themes, excluded sites
```

Why the AI call lives in the background script: it avoids page CSP/CORS problems and keeps
the API key out of web pages.

### Messages (typed, in `src/messages.ts`)

| Type | From → To | Payload | Reply |
| --- | --- | --- | --- |
| `GET_STATE` | popup → content | — | `{ enabled, theme, adapter, aiActive, overlayOpen, stats }` |
| `APPLY_THEME` | popup → content | `{ themeId }` | `{ ok, ms }` |
| `RESTORE` | popup → content | — | `{ ok, ms }` |
| `AI_RESTYLE` | popup → content | `{ prompt }` | `{ ok, error? }` |
| `AI_REBUILD` | popup → content | `{ prompt }` | `{ ok, error? }` |
| `AI_REQUEST` | content → background | `{ mode, prompt, outline }` | streamed via `AI_PROGRESS`, final `{ ok, text, error? }` |
| `AI_PROGRESS` | background → popup/content | `{ chars }` | — |

---

## 2. Repository structure

```
reform/
├── CLAUDE.md
├── PLAN.md
├── wxt.config.ts
├── package.json
├── entrypoints/
│   ├── content.ts
│   ├── background.ts
│   ├── popup/      index.html, main.ts, style.css
│   └── options/    index.html, main.ts, style.css
├── src/
│   ├── config.ts            # excluded path patterns, limits, defaults
│   ├── messages.ts          # typed message helpers
│   ├── engine/
│   │   ├── analyzer.ts      # page stats (counts, small text, overflow)
│   │   ├── marker.ts        # adds data-reform-role attributes
│   │   ├── apply.ts         # set theme attribute + inject style
│   │   ├── restore.ts       # undo everything
│   │   ├── observer.ts      # MutationObserver, debounced re-marking
│   │   └── toc.ts           # Focus mode table of contents (Shadow DOM)
│   ├── themes/
│   │   ├── base.css         # structural CSS, only uses --r-* variables
│   │   ├── focus.css        # extra rules for Focus mode
│   │   └── presets.ts       # token sets + tokensToCss()
│   ├── adapters/
│   │   ├── types.ts
│   │   ├── generic.ts
│   │   └── kalvium.ts
│   ├── ai/
│   │   ├── client.ts        # OpenAI-compatible streaming client (background only)
│   │   ├── prompts.ts       # system prompts for restyle + rebuild
│   │   ├── schema.ts        # zod schemas for AI JSON
│   │   ├── extractor.ts     # page → compact outline with refs
│   │   ├── scoper.ts        # make AI CSS safe + scoped
│   │   ├── sanitize.ts      # DOMPurify config for AI HTML
│   │   └── overlay.ts       # renders AI Rebuild in Shadow DOM, click forwarding
│   └── storage/
│       └── prefs.ts         # per-site prefs, custom themes, AI settings, cache
├── test-site/
│   └── index.html           # our own lesson page (quiz, form, math, code, table)
└── tests/                   # vitest
```

---

## 3. Data model

```ts
// src/themes/presets.ts
export type Tokens = {
  bg: string; surface: string; text: string; muted: string; accent: string;
  border: string; codeBg: string;
  font: string; monoFont: string;
  size: string;      // body font size, e.g. "17px"
  line: number;      // line height, e.g. 1.7
  width: string;     // max content width, e.g. "72ch"
  radius: string;    // e.g. "10px"
  space: string;     // base spacing unit, e.g. "8px"
};
export type Theme = { id: string; name: string; base?: string; tokens: Tokens; focus?: boolean; extraCss?: string };

// src/storage/prefs.ts
export type SitePrefs = { enabled: boolean; themeId: string };          // key: `site:<hostname>`
export type AiSettings = { baseUrl: string; apiKey: string; model: string }; // key: `ai`
// custom themes: key `themes:custom` → Theme[]
// AI cache: key `cache:<hash(url + mode + prompt)>` → { text, createdAt }
```

---

## 4. Preset themes

`base.css` holds the layout rules once, written only against `--r-*` variables and only for
elements the marker has tagged. Each preset is just a token set; `tokensToCss(theme)` turns it into:

```css
html[data-reform-theme="dark"] {
  --r-bg:#0f1115; --r-surface:#171a21; --r-text:#e6e8ee; --r-muted:#9aa3b2;
  --r-accent:#7aa2ff; --r-border:#2a2f3a; --r-code-bg:#11141a;
  --r-font: Inter, system-ui, sans-serif; --r-mono: "JetBrains Mono", ui-monospace, monospace;
  --r-size:17px; --r-line:1.7; --r-width:72ch; --r-radius:10px; --r-space:8px;
}
```

| Preset | Purpose | Key choices |
| --- | --- | --- |
| Minimal | Clean light reading | White bg, slate text, blue accent, 17px, 72ch |
| Dark | Low-light study | Near-black bg, soft text, contrast ≥ 4.5:1 |
| Focus | Distraction-free | Minimal tokens + narrow 66ch column, TOC, nav/aside dimmed |
| Big text | Accessibility | 20px, line 1.8, high contrast, larger targets |
| Sepia | Long reading | Warm paper bg, brown text, serif font |

`base.css` examples (always scoped):

```css
html[data-reform-theme] body { background: var(--r-bg) !important; color: var(--r-text) !important; }
html[data-reform-theme] [data-reform-role="content"] {
  max-width: var(--r-width) !important; margin-inline: auto !important;
  font-family: var(--r-font) !important; font-size: var(--r-size) !important; line-height: var(--r-line) !important;
}
html[data-reform-theme] [data-reform-role="code"] {
  background: var(--r-code-bg) !important; font-family: var(--r-mono) !important;
  border-radius: var(--r-radius) !important; padding: calc(var(--r-space) * 2) !important; overflow-x: auto !important;
}
```

Rules: never style `input`, `button`, `select`, `textarea` beyond colour and font; never
change `display` or `position` of elements tagged `interactive`; never touch math elements
(`math`, `.katex`, `.MathJax`) except colour.

---

## 5. Adapters

```ts
// src/adapters/types.ts
export interface Adapter {
  id: string;
  matches(url: URL): boolean;
  findContentRoot(doc: Document): Element | null;
  mark(root: Element): void;            // add data-reform-role attributes
  extraCss?: string;                    // site-specific tweaks, scoped
}
```

**generic.ts**
- Content root: first of `main`, `article`, `[role=main]`; else the element with the most
  paragraph text (score = text length of `p` descendants, penalise if it contains `nav`).
- Marks: `h1–h6` → heading, `pre`/`code` blocks → code, `table` → table, `nav` → nav,
  `aside` → aside, `blockquote`/`.note,.warning,.tip` → callout,
  `a, button, input, select, textarea, [role=button], [onclick], [tabindex]` → interactive.
- Confidence check: if no root is found or the root has < 500 characters of text, mark
  nothing and report `adapter: "none"` (the theme then only sets page colours and fonts).

**kalvium.ts**
- `matches`: hostname ends with `kalvium.community`.
- Selectors are TODO: the team will inspect a real lesson page in DevTools and fill in
  content root, card, outcomes, definition, warning, quiz and progress-bar selectors.
- Must return `false` from `matches` for any URL matching `EXCLUDED_PATH_PATTERNS`
  (assessment, exam, test, quiz-submit — confirm with the team).

---

## 6. AI features

### Provider
- Any OpenAI-compatible Chat Completions endpoint with streaming (`stream: true`, SSE).
- Settings in the options page: base URL, model, API key, "Test connection" button.
- Calls happen only in `background.ts`. Add the provider's host to `host_permissions`
  (default to one provider; let the options page request others via optional permissions).
- Timeout 30 s. On any error, show it in the popup and keep the current theme.

### Extractor (`src/ai/extractor.ts`)
Builds a compact outline of the content root:

```json
[
  { "ref": "r1", "type": "heading", "level": 1, "text": "Understanding tight bounds" },
  { "ref": "r2", "type": "paragraph", "text": "A tight bound describes..." },
  { "ref": "r3", "type": "code", "lang": "python", "text": "def f(n): ..." },
  { "ref": "r4", "type": "table", "rows": 5, "cols": 3, "header": ["n", "f(n)", "g(n)"] },
  { "ref": "r5", "type": "button", "text": "Submit answer", "interactive": true },
  { "ref": "r6", "type": "link", "text": "Next lesson", "href": "/lesson/7" }
]
```

- Each source element gets `data-reform-ref="r5"` so results can point back to it.
- Text truncated to 300 chars per node; whole outline capped at ~24,000 characters.
- Skip hidden elements, `script`, `style`, inputs' values, and anything inside excluded areas.

### AI Restyle (CSS)
System prompt (`prompts.ts`) tells the model to return **only JSON**:

```json
{ "base": "dark", "name": "Warm dark",
  "tokens": { "accent": "#ff7a59", "size": "18px", "font": "Georgia, serif" },
  "extraCss": "[data-reform-role=heading] { letter-spacing: -0.01em; }",
  "summary": "Dark theme with a warm accent and serif reading font." }
```

- `schema.ts` validates with zod: colours `^#[0-9a-fA-F]{3,8}$`, size 14–24px, line 1.3–2.0,
  width 50–100ch, base ∈ preset ids. Invalid fields fall back to the base preset.
- `scoper.ts` makes `extraCss` safe: parse with `new CSSStyleSheet().replaceSync()`, keep only
  style rules, prefix every selector with `html[data-reform-theme="ai"] `, drop `@import`,
  `@font-face`, and any declaration containing `url(`, `expression`, or `javascript:`.
  Cap at 4,000 characters.
- Apply as theme id `ai`. Popup offers **Save as theme** → stored in `themes:custom`.

### AI Rebuild (new HTML layout in an overlay)
The model returns **only HTML + CSS** (in one JSON: `{ "html": "...", "css": "..." }`) that:
- References content by slot: `<div data-ref="r2"></div>`. It must not retype page text,
  except for short headings/labels it invents (section titles, a TOC).
- Uses only these tags: layout and text tags, `a`, `button`, `ul/ol/li`, `table` family,
  `figure`, `section`, `nav`, `header`, `aside`, `details/summary`, `svg` icons.

The extension then:
1. Sanitizes `html` with DOMPurify (`sanitize.ts`): no scripts, no `on*` attributes, no
   `javascript:` URLs, no `iframe/object/embed/form`.
2. Fills each slot from the original element with `data-reform-ref` matching it:
   - static content (paragraph, heading, code, table, list, math): a **sanitized clone**
     of the original node (MathML and SVG allowed);
   - interactive elements (buttons, inputs, quiz widgets): a **proxy button** with the
     original label. Clicking it calls `original.click()`; for inputs and forms, it closes
     the overlay and scrolls to the original with a highlight ("Answer on the original page").
   - links: normal `<a>` with the original `href`.
   - unknown refs are dropped.
3. Runs `css` through `scoper.ts` with prefix `:host ` instead of the html selector.
4. Renders in a full-screen overlay: a host `div` with a Shadow DOM, `position: fixed;
   inset: 0; z-index: 2147483647; overflow: auto`, plus a top bar: *Back to original*,
   *Regenerate*, prompt shown.
5. Closing the overlay removes it completely. The original page was never modified
   (apart from `data-reform-ref` attributes, which restore removes).

### Cache and progress
- Cache results by `hash(url + mode + prompt)` for 24 h; a cached result applies instantly.
- During streaming, background sends `AI_PROGRESS` with characters received; popup shows
  "Generating… 1,240 chars".

### Preset prompt chips (popup)
"Dark editorial", "Study mode with big headings", "Calm sepia for long reading",
"High contrast, large text", "Card layout with sidebar contents" (Rebuild).

---

## 7. Popup UI

```
┌────────────────────────────────┐
│ REFORM               [ ON/OFF ]│
│ Better interfaces. Same sites. │
│ Adapter: Generic · 12 headings │
├────────────────────────────────┤
│ Themes                         │
│ [Minimal][Dark][Focus]         │
│ [Big text][Sepia][+ custom…]   │
├────────────────────────────────┤
│ Ask AI                         │
│ [ Describe the UI you want   ] │
│ chips: Dark editorial · Study… │
│ [ Restyle ]   [ Rebuild ]      │
│ Generating… 1,240 chars        │
│ [ Save as theme ]              │
├────────────────────────────────┤
│ [ Restore original website ]   │
│ Themes run locally. AI sends a │
│ page outline only when asked.  │
└────────────────────────────────┘
```

- Width 340px. Uses REFORM's own design tokens; looks like a consumer product.
- If no API key: the AI section shows "Add an API key in Settings" with a link.
- On restricted pages (`about:`, AMO): show "REFORM can't run on this page".

---

## 8. Tasks

Each task: build it, add tests where it says so, then stop for manual verification.

### Day 1 — core product (Wed Dec 2)

**T1. Project setup**
- `npx wxt@latest init reform` (vanilla TS template), set Firefox as default dev target,
  add DOMPurify, zod, vitest, happy-dom.
- Content script on `<all_urls>` that logs the hostname; popup with one button that
  messages the content script and shows its reply.
- ✅ Done when: `npm run dev:firefox` opens Firefox; clicking the popup button on any site
  shows "content script says hi from <hostname>".

**T2. Test site**
- `test-site/index.html`: a self-contained lesson page with header nav, sidebar, a lesson
  with h1–h3, learning outcomes list, definition callout, warning callout, native MathML
  formula, two code blocks, a table, a 3-question quiz with JS scoring, a form with
  validation, a progress bar, and next/previous links. Deliberately messy styling (small
  text, cramped spacing, inconsistent cards).
- ✅ Done when: the page works on its own (quiz scores, form validates).

**T3. Generic adapter + marker + analyzer** (tests)
- Implement `generic.ts`, `marker.ts`, `analyzer.ts` (counts per role, number of text
  elements under 14px, elements wider than the viewport).
- ✅ Done when: unit tests on a fixture pass, and on the test site `GET_STATE` returns
  sensible counts shown in the popup.

**T4. Theme engine + Minimal + Restore** (tests)
- `presets.ts` (Minimal only), `tokensToCss`, `base.css`, `apply.ts`, `restore.ts`.
- ✅ Done when: Minimal transforms the test site; Restore returns it to the exact original
  look without reload; applying twice never duplicates the style element; quiz and form
  still work while themed.

**T5. Dark, Focus, Big text, Sepia**
- Add the token sets; `focus.css` + `toc.ts` (TOC in Shadow DOM, built from headings in the
  content root, click → `scrollIntoView`, current section highlighted with
  IntersectionObserver; nav/aside dimmed to 0.35 opacity, never hidden).
- ✅ Done when: all five themes switch instantly in any order with no leftover styles, and
  TOC navigation works.

**T6. Popup + per-site prefs**
- Full popup UI from section 7 (AI section can be disabled for now); `prefs.ts`; auto-apply
  the saved theme on page load at `document_start` where possible.
- ✅ Done when: choosing Dark on Wikipedia, closing the tab and reopening the page shows
  Dark immediately; OFF disables it for that site only.

**T7. Observer + exclusions**
- `observer.ts`: MutationObserver re-marks added nodes, batched per animation frame.
- `config.ts`: `EXCLUDED_PATH_PATTERNS`, restricted-page detection.
- ✅ Done when: content loaded later (test site: a "Load more" button) is themed; an
  excluded URL is never touched.

**T8. Kalvium adapter (team fills selectors) + first release**
- Create `kalvium.ts` with TODO selectors and the exclusion guard.
- Build the release zip and source zip; submit to AMO as **unlisted / self-distribution**.
- ✅ Done when: zips exist and the AMO submission is started.

### Day 2 — AI, generalisation, release (Thu Dec 3)

**T9. Options page + AI client**
- Options: base URL, model, API key, Test connection; custom themes list (rename, delete).
- `client.ts`: streaming OpenAI-compatible client in background with timeout and errors.
- ✅ Done when: Test connection shows the model's reply.

**T10. Extractor** (tests)
- `extractor.ts` with refs, truncation and the size cap.
- ✅ Done when: test-site outline is under the cap, every node has a matching
  `data-reform-ref`, and inputs' values never appear.

**T11. AI Restyle** (tests for schema + scoper)
- Prompt, schema, scoper, apply as theme `ai`, progress display, Save as theme, cache.
- ✅ Done when: "dark with orange accent and serif font" restyles the test site and
  Wikipedia live; malicious CSS in a test (`url()`, `@import`, unscoped selectors) is
  stripped; Restore works.

**T12. AI Rebuild overlay** (tests for sanitize + slot filling)
- Prompt, sanitize, slot filling, proxy buttons, overlay, Back/Regenerate.
- ✅ Done when: "card layout with a sidebar table of contents" builds a new layout of the
  test lesson; quiz buttons in the overlay work through click forwarding; Back to original
  removes everything; a test with `<script>` and `onclick` in AI HTML renders neither.

**T13. Generalisation pass**
- Run all presets + AI Restyle on Wikipedia, MDN and Hacker News; fix adapter heuristics;
  record what works in `docs/compatibility.md`.
- ✅ Done when: at least two sites without a dedicated adapter improve without breaking
  links, search or navigation.

**T14. Release**
- Version 0.1.0; README with screenshots, install steps (signed `.xpi`), privacy note,
  demo GIF; GitHub Release with the signed `.xpi` (or the zip + `about:debugging` steps as
  fallback). Freeze features by 4:30 PM.
- ✅ Done when: someone outside the team installs it on another computer and completes
  the checklist in section 9.

---

## 9. Final test checklist

| Test | Expected |
| --- | --- |
| Fresh install | Loads, popup opens |
| Each preset on test site, Wikipedia, MDN | Applies under 1 s, looks intentional |
| Switch themes 20 times | One style element, no leftovers |
| Restore | Original look within 500 ms, no reload |
| Quiz, form, nav, dropdowns while themed | All work |
| Reload page | Saved theme re-applied for that site only |
| Infinite/late content | Themed as it appears |
| Excluded/assessment URL | Untouched |
| No API key / offline | Presets and Restore work; AI shows a clear message |
| AI Restyle | Applies, Save as theme works, Restore works |
| AI Rebuild | Overlay renders, proxy clicks work, Back removes it |
| Malicious AI output (test fixtures) | No script runs, no unscoped CSS |
| Network tab | Requests only to the AI provider, and only after an AI click |

---

## 10. Firefox release notes
- `npx wxt zip -b firefox` produces the extension zip and a source zip; AMO asks for the
  source because the bundle is built.
- Unlisted signing can also be done with `web-ext sign --channel unlisted` and AMO API keys.
- Check AMO's current manifest requirements before submitting (for example the
  data-collection declaration in `browser_specific_settings.gecko`): the AI feature sends
  page content to a third-party provider when the user asks, and that must be declared.
- Write the privacy note to match: themes run locally; AI sends a page outline to the
  user's chosen provider only on click; nothing else is collected.

---

## 10b. Codeforces worlds (added 2026-12-01)

Inspired by "Theme Studio for Codeforces" (worlds that reskin CF); all designs here are original.
Only on codeforces.com; available from the popup's **Worlds** section; editable in the Theme Studio.

| World | What it does |
| --- | --- |
| LeetCode | LeetCode-like statement card, difficulty + tag chips, editor pane with samples and Submit via CF's own form |
| Pixel Quest | Pixel skin + bundled OFL pixel font; HUD: rank as level, problem as a monster, rating as XP reward |
| Arcade 3D | Neon skin over a three.js synthwave scene (separate content script, CF only) |
| Moments | Skippable celebration when a verdict turns Accepted; off during running contests, still under reduced motion |

Data comes only from the current page (no Codeforces API calls). Live contests stay usable:
worlds restyle but never block, and moments are off while a contest is running.
"Run" (CF Custom Test) is not built yet: it needs an undocumented endpoint and a logged-in test account.

## 11. Out of scope for the hackathon
- Training or fine-tuning a model
- Rebuilding forms and quiz logic inside the AI overlay (they forward to the original)
  (exception: the Codeforces editor submits through CF's own form, see 10b)
- Chrome Web Store release (WXT can build it later)
- Accounts, sync, servers
