import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Politique de sécurité du contenu (CSP) injectée à la CONSTRUCTION.
// Elle s'applique aussi à l'application Android (Capacitor), qui ne reçoit
// aucun en-tête HTTP : c'est la seule protection du WebView contre l'injection
// de script (et donc contre les redirections vers des sites tiers).
// - script-src 'self'  : seul le code de CE site s'exécute ; un script injecté
//   (XSS, CDN piraté, extension) est bloqué par le navigateur.
// - connect-src        : le site ne peut parler qu'à lui-même et à VOTRE API
//   (empêche un script malveillant d'exfiltrer le jeton de session).
function politiqueSecurite(env) {
  return {
    name: 'politique-securite-contenu',
    apply: 'build',
    transformIndexHtml() {
      if (!env.VITE_API_URL) {
        throw new Error('VITE_API_URL est obligatoire pour construire le site (URL https de votre API).')
      }
      const api = new URL(env.VITE_API_URL)
      if (api.protocol !== 'https:') {
        throw new Error(`VITE_API_URL doit être en https (reçu : ${api.protocol}//…).`)
      }
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data:",
        `connect-src 'self' ${api.origin}`,
        "manifest-src 'self'",
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
      return [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
      ]
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), politiqueSecurite(env)],
    build: { sourcemap: false },
  }
})
