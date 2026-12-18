import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Content Security Policy for the production build. GitHub Pages cannot send headers,
 * so it goes in a <meta> tag. Inline scripts are allowed only by their exact hash.
 * Not applied in `npm run dev`, where Vite needs inline scripts for hot reload.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'zg-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const scriptHashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
      )
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${scriptHashes.join(' ')}`,
        "style-src 'self' 'unsafe-inline'", // React style={{…}} attributes
        "img-src 'self' data: blob: https://*.supabase.co",
        "media-src 'self' blob: https://*.supabase.co",
        "font-src 'self' data:",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        'upgrade-insecure-requests',
      ].join('; ')
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`,
      )
    },
  }
}

/** Public address of the site, used in link previews (og:url, og:image). */
const SITE_URL = (
  process.env.VITE_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  'https://eldarqwerty.github.io/zhezguys-project-judge'
).replace(/\/$/, '')

function siteUrl(): Plugin {
  return { name: 'zg-site-url', transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', SITE_URL) }
}

// Clean URLs need an absolute base: '/' on Vercel, '/<repo>/' on GitHub Pages (set VITE_BASE there).
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwindcss(), siteUrl(), contentSecurityPolicy()],
})
