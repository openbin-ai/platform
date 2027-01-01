import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pageHtml, sitemapXml } from './head'
import type { SitePage } from './sites'

type Alias = { find: string | RegExp; replacement: string }

/**
 * shared/ has no node_modules of its own: load its package imports from the
 * app, through Node. Served as small wrapper modules because Vite would inline
 * a file:// import, and these packages are CommonJS.
 */
function appPackages(root: string) {
  const appRequire = createRequire(path.join(root, 'package.json'))
  const prefix = '\0app-package:'
  return {
    name: 'app-packages',
    enforce: 'pre' as const,
    resolveId(id: string) {
      return /^(react|lucide-react)(\/|$)/.test(id) ? prefix + id : null
    },
    load(id: string) {
      if (!id.startsWith(prefix)) return null
      const file = JSON.stringify(appRequire.resolve(id.slice(prefix.length)))
      const names = Object.keys(appRequire(id.slice(prefix.length))).filter((n) => n !== 'default' && /^[A-Za-z_$][\w$]*$/.test(n))
      return [
        `import { createRequire } from 'node:module'`,
        `const m = createRequire(${file})(${file})`,
        `export default m`,
        ...names.map((n) => `export const ${n} = m.${n}`),
      ].join('\n')
    },
  }
}

/**
 * Build step: writes dist/sitemap.xml and one HTML file per fixed route.
 *
 * The apps are single-page, so without this every URL serves the same HTML
 * with the same title. The per-route files go to dist-pages/, beside dist/,
 * because their served names have no extension ("/docs" is a page and a folder
 * at once, which a filesystem can't hold). The deploy script uploads
 * dist-pages/docs.html as the object "docs". Hosts that skip that step still
 * work: the app sets the same tags at runtime.
 */
export function routePages({ entry, exportName, origin }: { entry: string; exportName: string; origin: string }) {
  let root = ''
  let outDir = ''
  let alias: Alias[] = []
  return {
    name: 'openbin-route-pages',
    apply: 'build' as const,
    configResolved(config: { root: string; build: { outDir: string }; resolve: { alias: Alias[] } }) {
      root = config.root
      outDir = path.resolve(root, config.build.outDir)
      // The app's other aliases point packages at its node_modules; appPackages does that here.
      alias = config.resolve.alias.filter((a) => a.find === '@shared')
    },
    async closeBundle() {
      // The page list pulls in TSX (docs content), so load it through Vite.
      const { createServer } = await import(/* @vite-ignore */ path.join(root, 'node_modules/vite/dist/node/index.js'))
      const server = await createServer({
        root,
        configFile: false,
        appType: 'custom',
        logLevel: 'error',
        resolve: { alias },
        plugins: [appPackages(root)],
        optimizeDeps: { noDiscovery: true, include: [] },
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      })
      let pages: SitePage[]
      try {
        pages = (await server.ssrLoadModule(path.resolve(root, entry)))[exportName]
      } finally {
        await server.close()
      }

      const html = await readFile(path.join(outDir, 'index.html'), 'utf8')
      const pagesDir = `${outDir}-pages`
      await rm(pagesDir, { recursive: true, force: true })
      // "/" stays index.html, which is also the fallback for unknown URLs.
      for (const page of pages.filter((p) => p.path !== '/')) {
        const file = path.join(pagesDir, `${page.path}.html`)
        await mkdir(path.dirname(file), { recursive: true })
        await writeFile(file, pageHtml(html, page, origin))
      }
      await writeFile(path.join(outDir, 'sitemap.xml'), sitemapXml(pages, origin))
    },
  }
}
