import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  // Relative asset paths: the built app also works when opened from a folder or any static host.
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
})
