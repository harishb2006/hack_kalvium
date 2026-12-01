# Compatibility

Tested 2026-12-01 in Firefox (headless, 1280×900) by injecting the REFORM engine into the live
page and screenshotting each preset, then restoring. "Restore" means: after `restore()`, no
`data-reform-*` attribute, REFORM style or REFORM UI is left in the DOM.

AI Restyle/Rebuild on these sites still needs a manual pass with a real API key.

| Site | Adapter result | Presets | Restore | Notes |
| --- | --- | --- | --- | --- |
| `test-site/index.html` | Generic → `main#lesson` | All 5 look intentional | Byte-identical DOM | Quiz, form, Load more all work while themed. |
| Wikipedia (`/wiki/Big_O_notation`) | Generic → `div.mw-content-ltr` (refined inside `<main>`) | Good (Dark, Sepia, Focus checked) | Clean | Title, intro links, Contents and Appearance panels readable in Dark. Infobox math *images* stay dark in Dark. |
| MDN (`/docs/Web/CSS/Cascade`) | Generic → `div.layout__body` | Good (Dark, Focus, Sepia checked) | Byte-identical DOM | Code samples live in `<mdn-code-example>` shadow DOM, so they keep MDN's styling. |
| Hacker News | `none` (no paragraph content) | Colours only | Byte-identical DOM | Page background changes; HN's table keeps its own colours. Expected per the confidence rule. |

## Coding sites (dedicated adapters)

| Site | Root | Notes |
| --- | --- | --- |
| Codeforces problem pages | `.problem-statement` | Section titles become headings (Focus TOC works); side boxes, menus, sample tests and data tables themed; rating and verdict colours keep their hue in every theme. |
| Codeforces status | no article root | Tables themed via the adapter. Checked live in Pixel Quest and Arcade 3D. |
| Codeforces worlds | | LeetCode, Pixel Quest and Arcade 3D checked live on `/problemset/problem/4/A` and `/problemset/status`. Restore leaves zero REFORM leftovers. Submit was **not** tested live (needs a logged-in account). |
| LeetCode problem pages | description pane (title + tags + text) | Frame stops at the pane, so the code editor, toolbar and LeetCode controls are never touched. SPA problem switches re-detect the root. |

## What made generic sites work

- **Refine inside `<main>`**: many sites put toolbars and side panels inside `<main>`. REFORM
  now descends to the element holding ≥ 70 % of the paragraph text so the reading column
  doesn't squeeze the site's grid (fixed Wikipedia's Appearance panel being pulled into the column).
- **Frame role**: ancestors of the content root get `data-reform-role="frame"` and a transparent
  background, so dark themes reach the page edges instead of leaving a dark box on white.
- **Page title**: an `<h1>` outside the root (e.g. in an article title bar) is marked as a heading
  so it stays readable. A banner `<h1>` (site logo) is left alone.
- **Links in the frame** outside the root (e.g. MDN's intro paragraphs) get the theme accent.
- **Navs**: navs inside the site's top banner keep the banner colours; other navs and sidebars
  get the theme's surface colours.

## Known limitations

- **Shadow DOM content** (web components) can't be styled by page CSS.
- **Strict CSP**: a site whose `style-src` forbids inline styles could block REFORM's
  `<style>` element. Wikipedia, MDN and GitHub all allow inline styles. If a site turns up
  that blocks it, the fallback is `tabs.insertCSS` from the background.
- **Fixed-colour widgets** (e.g. white dropdown panels) keep their own colours in Dark.
