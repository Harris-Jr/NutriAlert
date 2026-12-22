import { defineConfig } from 'astro/config';

// Set SITE_URL to the public address of the marketing site.
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://nutrialert.example',
  output: 'static',
  build: { inlineStylesheets: 'auto' },
});
