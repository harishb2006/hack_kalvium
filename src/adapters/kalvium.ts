import { isExcludedUrl } from '../config';
import { CONTENT_SELECTORS, markWithin, type RoleSelectors } from '../engine/marker';
import { findGenericRoot, markGenericPage } from './generic';
import type { Adapter } from './types';

/**
 * TODO(team): open a real Kalvium lesson page in DevTools and fill these in.
 * Leave a list empty to fall back to the generic heuristics for that part.
 */
export const KALVIUM_SELECTORS = {
  contentRoot: [] as string[], // e.g. '[class*="LessonContent"]'
  card: [] as string[],
  outcomes: [] as string[],
  definition: [] as string[],
  warning: [] as string[],
  quiz: [] as string[],
  progressBar: [] as string[],
};

function extraRoles(): RoleSelectors {
  const s = KALVIUM_SELECTORS;
  const callouts = [...s.outcomes, ...s.definition, ...s.warning].join(', ');
  const interactive = s.quiz.join(', ');
  const roles: RoleSelectors = [];
  if (callouts) roles.push(['callout', callouts]);
  if (interactive) roles.push(['interactive', interactive]);
  return roles;
}

export const kalviumAdapter: Adapter = {
  id: 'kalvium',
  matches(url) {
    const host = url.hostname;
    const onKalvium = host === 'kalvium.community' || host.endsWith('.kalvium.community');
    return onKalvium && !isExcludedUrl(url);
  },
  findContentRoot(doc) {
    for (const sel of KALVIUM_SELECTORS.contentRoot) {
      const el = doc.querySelector(sel);
      if (el) return el;
    }
    return findGenericRoot(doc);
  },
  mark(scope) {
    markWithin(scope, [...extraRoles(), ...CONTENT_SELECTORS]);
  },
  markPage: markGenericPage,
  extraCss: '',
};
