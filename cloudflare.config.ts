import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'react-vite',
    compatibilityDate: '2026-12-08',
    entrypoint,
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
    },
    env: {
      // Workers AI для консультанта; локально ходит в настоящий Cloudflare
      AI: bindings.ai({ dev: { remote: true } }),
      // Версии Фотостудии: картинки и промпты. Локально KV настоящий не трогает
      PHOTOS: bindings.kv(),
      // Секрет для входа в Фотостудию. Значение: локально в .dev.vars,
      // в проде `cf workers secrets update STUDIO_SECRET`
      STUDIO_SECRET: bindings.secret(),
    },
  },
})
