/**
 * Pages REFORM must never touch (hard rule 6). Matched against the URL path.
 * TODO(team): confirm the real Kalvium assessment/exam URL shapes.
 */
export const EXCLUDED_PATH_PATTERNS: RegExp[] = [
  /\/assessments?(\/|$)/i,
  /\/exams?(\/|$)/i,
  /\/tests?(\/|$)/i,
  /\/quiz-submit/i,
  /\/proctor(ed|ing)?(\/|$)/i,
];

/** Schemes/hosts where extensions can't (or shouldn't) run. */
const RESTRICTED_SCHEMES = ['about:', 'moz-extension:', 'chrome:', 'chrome-extension:', 'view-source:', 'resource:', 'data:'];
const RESTRICTED_HOSTS = ['addons.mozilla.org', 'accounts-static.cdn.mozilla.net', 'chromewebstore.google.com'];

export function isExcludedUrl(url: URL): boolean {
  return EXCLUDED_PATH_PATTERNS.some((re) => re.test(url.pathname));
}

export function isRestrictedUrl(url: URL): boolean {
  return RESTRICTED_SCHEMES.includes(url.protocol) || RESTRICTED_HOSTS.includes(url.hostname);
}

export const LIMITS = {
  minRootText: 500,
  nodeText: 300,
  outlineChars: 24_000,
  restyleOutlineChars: 4_000,
  extraCss: 4_000,
  rebuildCss: 12_000,
  rebuildHtml: 60_000,
  aiTimeoutMs: 30_000,
  cacheTtlMs: 24 * 60 * 60 * 1000,
  analyzerMaxElements: 4_000,
} as const;

export const DEFAULT_AI = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
};
