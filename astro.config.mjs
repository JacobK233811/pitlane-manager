import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import amplify from '@aws-amplifygen3/adapter-astro'

export default defineConfig({
  output: 'server',
  adapter: amplify(),
  integrations: [react()],
  server: { host: '127.0.0.1' },
})
