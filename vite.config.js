import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

function offlineWorker() {
  return {
    name: 'musique-offline-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const worker = readFileSync(new URL('./src/pwa/service-worker.js', import.meta.url), 'utf8')
      const revision = createHash('sha256').update(worker).update(JSON.stringify(Object.keys(bundle).sort()))
      for (const path of [
        'index.html', 'public/manifest.json', 'public/offline.html', 'public/atmosphere-tokens.css', 'public/AA_logo.svg',
      ]) {
        revision.update(readFileSync(new URL(`./${path}`, import.meta.url)))
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker.replaceAll('__PWA_REVISION__', revision.digest('hex').slice(0, 16)),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), offlineWorker()],
  define: {
    __FIREBASE_ENV__: JSON.stringify(process.env.VERCEL_ENV === 'production' ? 'production' : 'emulator'),
  },
})
