// @ts-check
import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

// Canonical host. Keep in sync with src/config/site.ts -> SITE.url
const SITE_URL = 'https://www.healthbingo.com.au';

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,
  // Static output — deployed to Cloudflare Pages (build: `astro build`, output: `dist/`).
  output: 'static',
  trailingSlash: 'ignore',
  integrations: [
    tailwind({ applyBaseStyles: false }),
    sitemap(),
  ],
  build: {
    inlineStylesheets: 'auto',
  },
});
