import { resolve } from 'node:path'

import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  publicDir: mode === 'mock' ? 'mock-public' : 'public',
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: mode !== 'test' }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  resolve: { alias: { '@': resolve(import.meta.dirname, './src') } },
  server: { proxy: { '/api': 'http://127.0.0.1:7777', '/mcp': 'http://127.0.0.1:7777' } },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', testTimeout: 20_000 },
}))
