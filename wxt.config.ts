import { defineConfig } from 'wxt';

// Firefox builds as MV2 (WXT default for Firefox), Chrome as MV3.
// AI provider hosts are never granted up front: the options page requests the
// chosen provider's origin when the user saves their settings.
const AI_ORIGINS = ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'];

export default defineConfig({
  webExt: {
    startUrls: ['https://en.wikipedia.org/wiki/Big_O_notation'],
  },
  manifest: ({ manifestVersion, browser }) => ({
    name: 'REFORM',
    description: 'One Web. Your Experience. Personalize pages for study, focus, or research.',
    permissions: ['storage'],
    ...(manifestVersion === 2
      ? { optional_permissions: AI_ORIGINS }
      : { optional_host_permissions: AI_ORIGINS }),
    icons: { 128: 'icon-128.png' },
    // The Pixel Quest font is referenced from page CSS, so the page must be allowed to load it.
    web_accessible_resources:
      manifestVersion === 2
        ? ['fonts/PressStart2P-Regular.ttf']
        : [{ resources: ['fonts/PressStart2P-Regular.ttf'], matches: ['*://codeforces.com/*', '*://*.codeforces.com/*'] }],
    ...(manifestVersion === 2
      ? { browser_action: { default_icon: { 128: 'icon-128.png' }, default_title: 'REFORM' } }
      : { action: { default_icon: { 128: 'icon-128.png' }, default_title: 'REFORM' } }),
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko_android: { strict_min_version: '142.0' },
        gecko: {
          id: 'reform@hackkalvium',
          strict_min_version: '140.0',
          data_collection_permissions: {
            required: ['none'],
            optional: ['websiteContent'],
          },
        },
      },
    }),
  }),
});
