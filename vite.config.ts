import { readFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Content-Security-Policy of the published app. GitHub Pages cannot send headers, so it is a <meta> tag; it keeps the app to
 * what it really does: run its own scripts and worker, read the files the user picks, and talk to nobody (`connect-src 'none'`:
 * no request leaves the page, even if a script were injected). Inline styles stay allowed because Svelte writes some.
 * Anything that needs a new origin (a font, an image, an API) has to be added here on purpose.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

/** Build only (the dev server injects inline scripts that this policy would block): adds the policy and publishes the licence notices. */
function publishedApp(): Plugin {
  return {
    name: 'wishplanner-published-app',
    apply: 'build',
    transformIndexHtml() {
      // `head-prepend`: the policy must be read before the scripts that it governs.
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY }, injectTo: 'head-prepend' }]
    },
    generateBundle() {
      // The MIT licences of the code and data in the app ask for their notice to travel with it: serve it next to the app.
      // (.txt, because a static host sends .md as a download.)
      this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.txt', source: readFileSync(new URL('./THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8') })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte(), publishedApp()],
  // Relative asset paths (plus the hash router): the built app works on any static host, including under a sub-path such as GitHub Pages.
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
})
