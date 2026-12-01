# REFORM

> Better interfaces. Same websites.

REFORM is a Firefox extension that restyles the website you're on, without touching how it works.

- **Preset themes**: Minimal, Dark, Focus (reading column + table of contents), Big text, Sepia.
  Instant, offline, remembered per site.
- **AI Restyle**: describe a look ("dark with orange accent and serif font") and the AI returns
  design tokens and a little scoped CSS, applied live.
- **AI Rebuild**: the AI designs a new layout for the page's content, shown in an overlay.
  Buttons and quiz answers in the overlay still work: clicks are forwarded to the real page.
- **Theme Studio**: design your own theme live on any page (colours with a contrast check,
  fonts, size, width, spacing, Focus mode) and save it.
- **Codeforces worlds** (popup → *Codeforces worlds*):
  - **LeetCode**: statement as a clean card with difficulty and tag chips, plus a code editor
    pane with your problem's samples. Submit goes through Codeforces' own submit form.
  - **Pixel Quest**: a pixel-art skin with a HUD. Your rank is your level, and the problem is a monster to beat.
  - **Arcade 3D**: neon glass panels over a three.js synthwave scene.
  - **Moments**: a short, skippable celebration when a submission turns Accepted (never
    during a running contest; a still card if you prefer reduced motion).
  - LeetCode and Codeforces also get dedicated adapters, so every preset looks right there,
    and rating colours keep their meaning in every theme.
- **Restore** the original site at any time, without a reload.

REFORM only ever *adds* to a page: one attribute on `<html>`, `data-reform-*` markers, one
`<style id="reform-style">`, and its own UI in a Shadow DOM. Restore removes all of it.
It never activates on assessment or exam pages.

<!-- TODO(team): screenshots + demo GIF -->

## Install

### Signed build (recommended)
1. Download `reform-0.1.0.xpi` from the GitHub Release.
2. Open it in Firefox (drag it onto a Firefox window) and click **Add**.

### Unsigned build (for testing)
1. Download `reform-0.1.0-firefox.zip` from the Release and unzip it.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and pick
   `manifest.json` from the unzipped folder. (Temporary add-ons are removed when Firefox closes.)

Requires Firefox 140 or later.

### Set up AI (optional)
Open REFORM → **+ custom…** (or `about:addons` → REFORM → Preferences). Pick a provider
(any OpenAI-compatible Chat Completions endpoint: OpenAI, Anthropic, OpenRouter, Groq, local
Ollama), paste your API key, then click **Test connection**. Firefox asks once for permission
to contact that provider.

## Privacy

- Themes run entirely on your device. Nothing is sent anywhere.
- When you click **Restyle** or **Rebuild**, REFORM sends a compact outline of the current page
  (headings, short text snippets, button and field *labels*, link URLs; never the values typed
  into forms) to the AI provider you configured, using your own API key.
- Your key is stored in Firefox's extension storage on this device and is only sent to that provider.
- AI results are cached on your device for 24 hours.
- Codeforces worlds use only what's on the page (no extra requests). Editor drafts stay on
  this device; your code goes to Codeforces only when you click Submit twice to confirm.
- There are no REFORM servers, accounts or analytics.

## Develop

```bash
npm install
npm run dev:firefox     # opens Firefox with the extension and hot reload
npm test                # unit tests (Vitest)
npm run compile         # type-check
npm run build           # production build → .output/firefox-mv2
npm run zip             # release zip + source zip → .output/
```

Open `test-site/index.html` in Firefox for a safe page to try everything on (quiz, form,
maths, code, tables, late-loading content).

Project rules and layout: [`CLAUDE.md`](CLAUDE.md). Full plan: [`PLAN.md`](PLAN.md).
Site results: [`docs/compatibility.md`](docs/compatibility.md).

### Build from source (for AMO reviewers)
Requirements: Node.js 20+ and npm. From the source zip:
```bash
npm ci
npm run build      # output in .output/firefox-mv2, identical to the submitted package
```
Third-party code in the bundle: DOMPurify (sanitizing AI HTML), zod (validating AI JSON) and
three.js (Arcade 3D scene, in `content-scripts/arcade.js`, Codeforces only). The pixel font is
Press Start 2P (SIL Open Font License 1.1, see `public/fonts/PressStart2P-OFL.txt`).
The linter's `innerHTML` warning comes from inside DOMPurify. The `Function` warning is zod's
eval-support probe, which REFORM disables with `z.config({ jitless: true })`.
