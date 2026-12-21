import { defineConfig } from 'wxt';

import { BACKEND_ORIGINS, EDGE_MATCH } from './src/lib/constants';

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // WXT builds Firefox as MV2 by default; the spec asks for MV3 on both browsers.
  manifestVersion: 3,
  // Explicit imports only: every module says where `browser`, `storage` etc. come from.
  imports: false,
  manifest: ({ browser }) => ({
    name: 'Edge Assistant',
    description:
      'Suggests answers to KTH Edge support tickets with the SciLifeLab User Support Assistant.',
    // scripting: add the content script to Edge tabs opened before the extension was (re)loaded.
    permissions: ['storage', 'scripting'],
    // Edge (read the ticket page) + the known backends (no CORS needed for these).
    host_permissions: [EDGE_MATCH, ...BACKEND_ORIGINS.map((origin) => `${origin}/*`)],
    // A backend URL set on the options page that is not listed above is asked for at runtime.
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    action: { default_title: 'Open Edge Assistant' },
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'edge-assistant@scilifelab.se',
          // First release with data_collection_permissions.
          strict_min_version: '140.0',
          // The extension sends the text of a ticket email to the assistant backend.
          data_collection_permissions: {
            required: ['personalCommunications', 'websiteContent'],
          },
        },
      },
    }),
  }),
});
