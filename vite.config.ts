import { defineConfig } from 'vite'

// Retain the engine in the browser cache on changes to game content. Keep
// addon loaders out of these static chunks so GLTFLoader remains on demand.
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const file = id.replaceAll('\\', '/')
          if (file.endsWith('/three/build/three.core.js')) return 'three-core'
          if (file.endsWith('/three/build/three.module.js')) return 'three-webgl'
        },
      },
    },
  },
})
