import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Porta e host vêm do docker-compose.yml.
export default defineConfig({
  plugins: [react()],
})
