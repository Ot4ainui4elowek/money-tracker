import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' — сборка работает из любой подпапки (GitHub Pages: /<repo>/)
export default defineConfig({
  base: './',
  plugins: [react()],
})
