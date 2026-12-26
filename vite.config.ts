import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  // Relative asset paths (plus the hash router): the built app works on any static host, including under a sub-path such as GitHub Pages.
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
})
