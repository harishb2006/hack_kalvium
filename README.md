# REFORM

> One Web. Your Experience.

REFORM personalizes existing webpages for students, researchers, and readers who prefer a quieter interface. Pick a profile or describe how you want the page to feel. REFORM styles the original DOM and lets you restore the site in one click.

- **Study** gives Student profiles warm paper, textbook typography, and highlights existing definitions and emphasized text.
- **Focus** gives Minimalist profiles a narrow, low-colour reading column and hides confidently identified distractions.
- **Research** gives Researcher profiles a wider column, clear sections, and emphasized citations.
- **Personalize page** turns a plain-English request into validated preferences. The same control works locally when an AI connection is missing or fails.
- **Article View** opens the full reading text in a standalone layout by default. Choose **Shorten with AI** for a rewrite with sections and referenced figures. REFORM asks before sending text to your provider and saves the rewrite locally for that page and source text. **Minimal Reader** styles the original page locally.
- **Customize experience** adjusts font, size, spacing, reading width, theme, contrast, highlights, and motion. **Save preferences** keeps settings per profile and site. **Restore original** removes the current transformation, and **Reset profile** clears saved overrides for the selected profile.

Other tools are available under **Themes & tools**.

- **Preset themes**: Minimal, Dark, Focus (reading column + table of contents), Big text, Sepia.
  Instant, offline, remembered per site.
- **AI Restyle**: describe a look ("dark with orange accent and serif font") and the AI returns
  design tokens and a little scoped CSS, applied live after you confirm sending a page outline.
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

### Chrome (unpacked)

1. From this repository, run `npm ci` and `npm run build:chrome`.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `.output/chrome-mv3`.
3. Pin **REFORM** in the Extensions menu and open a website. Reload tabs that were already open.

### Firefox (signed)
1. Download `reform-0.1.0.xpi` from the GitHub Release.
2. Open it in Firefox (drag it onto a Firefox window) and click **Add**.

### Firefox (temporary for testing)
1. Run `npm ci` and `npm run build`, or download and unzip the Firefox release package.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and pick
   `manifest.json` from `.output/firefox-mv2` or the unzipped folder. (Temporary add-ons are removed when Firefox closes.)

Requires Firefox 140 or later.

### Set up AI (optional)
Open the popup → **Settings & AI provider**. Pick a provider
(any OpenAI-compatible Chat Completions endpoint: Google Gemini, OpenAI, Anthropic, OpenRouter, Groq, local
Ollama), enter its base URL, model, and API key, then save and click **Test connection**. The browser asks for permission to contact that provider. No environment variables or REFORM account are required. Profiles and local personalization work without configuration.

### Gemini Free Tier

Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) for a Free Tier Gemini API project. In REFORM, select **Settings & AI provider → Google Gemini (Free Tier)**, paste the key, and select **Test connection**. The preset uses `gemini-3.1-flash-lite` at `https://generativelanguage.googleapis.com/v1beta/openai`. Google controls [pricing and limits](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.1-flash-lite) through the project. Reopening a saved Article View uses local storage and consumes no Gemini requests.

### Generate and reopen an article

Open a supported reading page and choose **Full Article View** in the REFORM popup for a local view of the original reading content. To generate a shorter rewrite, configure a provider, choose **Shorten with AI**, and confirm sending the reading text. The result opens in a separate article layout over the page. **Back to original** returns to the site and its controls. Choose **Article View** again to reopen the locally saved version for the same URL and source text. If the source changes, REFORM asks again before creating a new version. Pages exceeding 120,000 characters of extracted content are reported as too long.

## Demo

### Kalvium Livebooks

1. Sign in to Kalvium and open the [shared Livebooks lesson](https://app.kalvium.community/livebooks/2493/68c0ea48-9305-4e48-ae07-7490c97c79b2/lessons).
2. Once the lesson text is visible, reload the tab after updating REFORM in the browser’s extension manager.
3. Open REFORM and select **Study** for a warm, serif reading style. Switch to **Focus** and **Research** to compare typography and emphasis. Click **Restore original** to return to Kalvium’s presentation.

### Public test pages

1. Open Wikipedia’s [Big O notation article](https://en.wikipedia.org/wiki/Big_O_notation). Scroll to a section with definitions and citations.
2. Open REFORM and enter “I’m a student. Turn this into a clean academic study interface. Make the text comfortable to read, remove unnecessary distractions, and emphasize important concepts.” Click **Personalize page**.
3. Show the warm reading column, typography, and original page controls. Show **AI preferences applied** with a configured provider or **Applied using local personalization** during an offline run.
4. Click **Research** and point out the wider column, section separators, and citations. Click **Focus** for a narrower, neutral layout.
5. In **Customize experience**, adjust **Text size**, then click **Save preferences**. Reload the website to show persistence. Click **Restore original** to finish.
6. Repeat a profile switch and restore on [MDN’s CSS cascade guide](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascade/Introduction) and [Nielsen Norman Group’s article on reading patterns](https://www.nngroup.com/articles/how-users-read-on-the-web/).

## Privacy

- Profiles, styling, and local personalization run on your device.
- **Personalize page** sends your request and reading preferences to your configured provider. The AI returns bounded JSON fields. REFORM validates them and applies its own CSS.
- **Restyle** and **Rebuild** ask for confirmation before sending a compact page outline with headings, short text snippets, and labels. Form values and link destinations stay on the page.
- Your key is stored in local extension storage and is only sent to the configured provider.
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
npm run build:chrome    # production build → .output/chrome-mv3
npm run zip             # release zip + source zip → .output/
```

Open `test-site/index.html` in Firefox for a safe page to try everything on (quiz, form,
maths, code, tables, late-loading content).

Project rules and layout: [`CLAUDE.md`](CLAUDE.md). Full plan: [`PLAN.md`](PLAN.md).
Site results: [`docs/compatibility.md`](docs/compatibility.md).

### Build from source (for AMO reviewers)
Use Node.js 22.22.2 or later on the Node 22 LTS line, with npm. From the source zip:
```bash
npm ci
npm run build      # output in .output/firefox-mv2, identical to the submitted package
```
Third-party code in the bundle: DOMPurify (sanitizing AI HTML), zod (validating AI JSON) and
three.js (Arcade 3D scene, in `content-scripts/arcade.js`, Codeforces only). The pixel font is
Press Start 2P (SIL Open Font License 1.1, see `public/fonts/PressStart2P-OFL.txt`).
The linter's `innerHTML` warning comes from inside DOMPurify. The `Function` warning is zod's
eval-support probe, which REFORM disables with `z.config({ jitless: true })`.
