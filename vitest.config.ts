import { defineConfig } from 'vitest/config'
import path from 'node:path'

// unit tests of the pure modules (flow model, run reducer); no DOM needed
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
