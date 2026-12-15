export default defineNuxtConfig({
  runtimeConfig: { tunelioApiKey: '', approvedVideoIds: '' },
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: { optimizeDeps: { exclude: ['@ffmpeg/ffmpeg'] } },
  app: { head: { title: 'ClipDrop — Media downloader & converter', meta: [{ name: 'description', content: 'Preview YouTube links and convert authorized video and audio files privately in your browser.' }] } },
  routeRules: { '/': { prerender: true }, '/ffmpeg/**': { headers: { 'Cache-Control': 'public, max-age=86400' } } },
  nitro: { ...(process.env.VERCEL ? { preset: 'vercel' } : {}) }
})
