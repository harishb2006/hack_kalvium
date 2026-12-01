# REFORM — project context

REFORM is a Firefox browser extension that restyles existing websites with one click
(preset themes) or from a plain-English prompt (AI). It never needs a backend: everything
runs in the browser, and the AI is called directly from the extension with the user's key.

Full spec and task list: `PLAN.md`. Work one task at a time, in order.

## Stack
- WXT + TypeScript (Firefox first: `npm run dev:firefox`; WXT also builds Chrome)
- Popup and options page: vanilla TypeScript + HTML/CSS (no React)
- CSS imported as strings with Vite `?inline`
- DOMPurify (sanitize AI HTML), zod (validate AI JSON)
- Vitest + happy-dom for unit tests
- Use `browser.*` from WXT, not `chrome.*`

## Commands
- `npm run dev:firefox` — dev build with hot reload in Firefox
- `npm test` — unit tests
- `npx wxt build -b firefox && npx wxt zip -b firefox` — release zip + source zip

## Hard rules (never break these)
1. Never replace page content: no `document.body.innerHTML = ...`, no cloning forms or
   interactive widgets into the page, never remove unknown elements. Only ADD: one
   `data-reform-theme` attribute on `<html>`, `data-reform-*` marker attributes,
   one `<style id="reform-style">`, and REFORM's own UI inside a Shadow DOM.
2. Every change must be reversible without a reload. `restore()` removes everything REFORM added.
3. All REFORM CSS is scoped under `html[data-reform-theme]` so it is inert when off.
4. AI output is data, never code: no `<script>`, no inline event handlers, no `javascript:`
   URLs. AI HTML goes through DOMPurify; AI CSS goes through the CSS scoper.
5. The extension must work fully with no API key and no network (presets + restore).
6. Never activate on assessment/exam pages (see `EXCLUDED_PATH_PATTERNS` in `src/config.ts`).
7. Never send page content to the AI until the user clicks an AI button.
8. Keep files small and typed. Add or update a unit test for every engine module you touch.

### Approved exception: Codeforces editor (decided 2026-12-01)
The Codeforces "LeetCode" world has a code editor in REFORM's Shadow DOM. Submit fills
Codeforces' **own** sidebar submit form (language select + source file) and clicks its own
Submit button, only after an explicit two-step click. REFORM never builds its own request to
Codeforces, and code goes nowhere except Codeforces. Drafts stay in local extension storage.

## Layout
- `entrypoints/` — content script, background, popup, options
- `src/engine/` — analyzer, marker, apply, restore, observer, toc
- `src/themes/` — base.css (structure, uses CSS variables) + presets.ts (token sets)
- `src/adapters/` — generic.ts, kalvium.ts, leetcode.ts, codeforces.ts
- `src/worlds/` — Codeforces worlds (LeetCode layout + editor, Pixel Quest, Arcade 3D, moments)
- `src/ai/` — client, prompts, schema, extractor, scoper, sanitize, overlay
- `src/storage/` — prefs
- `test-site/` — our own static lesson page for safe testing
