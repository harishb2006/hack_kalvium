import { isExcludedUrl } from '../config';
import { markEl } from '../engine/marker';
import { kalviumCss, kalviumDarkCss, kalviumProfileCss, kalviumUnitPaletteCss, kalviumReadingStyles } from '../themes/kalvium';
import { safeThemeId } from '../themes/presets';
import type { Adapter } from './types';

const excluded = '[hidden], [inert], [aria-hidden="true"], nav, aside, form, header, footer, [role="navigation"], [role="dialog"], [contenteditable]:not([contenteditable="false" i])';
const paragraph = 'p, [role="paragraph"]';
const blocks = 'div, span';

function proseBlocks(scope: Element): Element[] {
  return Array.from(scope.querySelectorAll(`${paragraph}, ${blocks}`)).filter((node) => {
    if (node.closest(excluded) || (node.textContent?.trim().length ?? 0) < 45) return false;
    return node.matches(paragraph) || (!node.closest(paragraph) &&
      !node.querySelector('div, section, p, [role="paragraph"], h1, h2, h3, button, input, textarea, select, iframe, video, [role="button"]') &&
      Array.from(node.childNodes).some((child) => child.nodeType === 3 && child.textContent?.trim()));
  });
}

function visible(node: Element): boolean {
  if (node.closest(excluded)) return false;
  return node.checkVisibility?.({ visibilityProperty: true }) ?? true;
}

function findLesson(doc: Document, embedded = false): Element | null {
  const body = doc.body;
  if (!body) return null;
  const lessonHost = Array.from(body.querySelectorAll('.mdx-content, .mdx-content *'))
    .find((node) => node.shadowRoot && !node.closest(excluded) && node.shadowRoot.querySelector('.prose'));
  if (lessonHost) return lessonHost;
  const prose = proseBlocks(body).filter(visible);
  if (prose.length < 2) return null;

  // A lesson title may sit alongside its prose or in Kalvium's surrounding toolbar.
  for (const heading of body.querySelectorAll('h1, h2, h3, [role="heading"]')) {
    if (!visible(heading)) continue;
    for (let node = heading.parentElement; node && node !== body; node = node.parentElement) {
      if (prose.filter((block) => node!.contains(block)).length >= 2) return node;
    }
  }
  const landmark = Array.from(body.querySelectorAll('main, [role="main"], article, [role="article"]'))
    .find((node) => visible(node) && prose.filter((block) => node.contains(block)).length >= 2);
  if (landmark) return landmark;
  if (embedded) return body;

  // Find a bounded content wrapper even if the lesson uses plain text for headings.
  for (let node = prose[0]?.parentElement; node && node !== body; node = node.parentElement) {
    if (prose.filter((block) => node!.contains(block)).length >= 2) return node;
  }
  return null;
}

export function isKalviumLessonPath(url: URL): boolean {
  return /^\/livebooks\/.+\/lessons(?:\/|$)/i.test(url.pathname) &&
    !/\/(?:assessment|quiz|exam|test)[^/]*(?:\/|$)/i.test(url.pathname);
}

export const kalviumAdapter: Adapter = {
  id: 'kalvium',
  matches(url) {
    const host = url.hostname;
    const onKalvium = host === 'kalvium.community' || host.endsWith('.kalvium.community');
    return onKalvium && !isExcludedUrl(url);
  },
  findContentRoot(doc, url) {
    if (url && isKalviumLessonPath(url)) {
      for (const frame of doc.querySelectorAll('iframe')) {
        if (!visible(frame)) continue;
        const lesson = frame.contentDocument;
        if (!lesson || (!frame.hasAttribute('srcdoc') && lesson.location?.origin !== url.origin)) continue;
        if (lesson.location && isExcludedUrl(new URL(lesson.location.href))) continue;
        const root = findLesson(lesson, true);
        if (root) return root;
      }
      return findLesson(doc);
    }

    return Array.from(doc.querySelectorAll('article, [role="article"]')).find((node) =>
      visible(node) && node.querySelectorAll(paragraph).length >= 2,
    ) ?? null;
  },
  mark(scope) {
    markEl(scope, 'content');
    for (const block of proseBlocks(scope)) {
      if (!block.matches(paragraph)) block.setAttribute('data-reform-kalvium-prose', '');
    }
  },
  layoutSafeCss: kalviumCss,
  profileCss: ({ id, base, preferences }) => {
    const reading = kalviumReadingStyles.get(base ?? id);
    const dark = preferences?.theme === 'dark' || id === 'dark' || base === 'dark';
    const root = `html[data-reform-theme="${safeThemeId(id)}"] [data-reform-role="content"]`;
    return [
      preferences && kalviumProfileCss(preferences.highlightImportantContent, preferences.reduceAnimations),
      dark && kalviumDarkCss(id),
      reading?.(root),
      (dark || reading) && kalviumUnitPaletteCss(id),
    ].filter(Boolean).join('\n');
  },
};
