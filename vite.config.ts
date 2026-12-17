import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base: './' lets the same build work on Vercel, Netlify and GitHub Pages (sub-path).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
