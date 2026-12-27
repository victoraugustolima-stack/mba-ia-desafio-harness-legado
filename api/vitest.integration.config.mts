import { defineConfig } from 'vitest/config'

// DATABASE_URL vem do ./balcao integracao e aponta para o banco balcao_test da cópia.
export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    fileParallelism: false,
  },
})
