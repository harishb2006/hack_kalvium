import { defineConfig } from 'wxt';

// Firefox builds as MV2 (WXT default for Firefox), Chrome as MV3.
// AI provider hosts are never granted up front: the options page requests the
// chosen provider's origin when the user saves their settings.
const AI_ORIGINS = ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'];

export default defineConfig({
  webExt: {
    startUrls: ['https://en.wikipedia.org/wiki/Big_O_notation'],
  },
  manifest: ({ manifestVersion }) => ({
    name: 'REFORM',
    description: 'Better interfaces. Same websites. Restyle any site with presets or AI — reversible in one click.',
    permissions: ['storage'],
    ...(manifestVersion === 2
      ? { optional_permissions: AI_ORIGINS }
      : { optional_host_permissions: AI_ORIGINS }),
    icons: { 48: 'icon.svg', 96: 'icon.svg', 128: 'icon.svg' },
    // The Pixel Quest font is referenced from page CSS, so the page must be allowed to load it.
    web_accessible_resources:
      manifestVersion === 2
        ? ['fonts/PressStart2P-Regular.ttf']
        : [{ resources: ['fonts/PressStart2P-Regular.ttf'], matches: ['*://codeforces.com/*', '*://*.codeforces.com/*'] }],
    ...(manifestVersion === 2
      ? { browser_action: { default_icon: { 48: 'icon.svg', 96: 'icon.svg' }, default_title: 'REFORM' } }
      : { action: { default_icon: { 48: 'icon.svg', 96: 'icon.svg' }, default_title: 'REFORM' } }),
    browser_specific_settings: {
      gecko_android: { strict_min_version: '142.0' },
      gecko: {
        id: 'reform@hackkalvium',
        // 140 is the first version that understands data_collection_permissions (also the current ESR).
        strict_min_version: '140.0',
        // AI features send a page outline to the user's own provider, only when
        // they click an AI button. Nothing is collected otherwise.
        data_collection_permissions: {
          required: ['none'],
          optional: ['websiteContent'],
        },
      },
    },
  }),
});
