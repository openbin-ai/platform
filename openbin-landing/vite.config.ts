import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { routePages } from '../shared/seo/routePagesPlugin'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    routePages({ entry: 'src/lib/pages.ts', exportName: 'pages', origin: 'https://openbin.ai' }),
  ],
})
