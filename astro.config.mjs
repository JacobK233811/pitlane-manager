import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'
import amplify from '@aws-amplifygen3/adapter-astro'

export default defineConfig({
  output: 'server',
  adapter: amplify(),
  integrations: [react()],
  // Astro does not read vite.config.ts, so the Tailwind plugin goes here.
  // Without it the CSS keeps the theme and preflight but emits no utilities,
  // and every icon and box loses its size and layout classes.
  vite: { plugins: [tailwindcss()] },
  server: { host: '127.0.0.1' },
})
