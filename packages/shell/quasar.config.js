import { defineConfig } from '#q-app'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'))

export default defineConfig(function (/* ctx */) {
  return {
    boot: [
      'i18n',
      'axios',
      'plugins',
    ],

    css: [
      'app.scss',
    ],

    extras: [
      'material-icons',
    ],

    build: {
      target: {
        browser: ['es2022', 'firefox115', 'chrome115', 'safari14'],
        node: 'node20',
      },
      vueRouterMode: 'hash',
      // @quasar/app-vite v3 only provides the '@' and '#q-app' aliases by default.
      // Keep the directory aliases used across the codebase (mirrors vitest.config.js).
      alias: {
        src: fileURLToPath(new URL('./src', import.meta.url)),
        stores: fileURLToPath(new URL('./src/stores', import.meta.url)),
        layouts: fileURLToPath(new URL('./src/layouts', import.meta.url)),
        pages: fileURLToPath(new URL('./src/pages', import.meta.url)),
        boot: fileURLToPath(new URL('./src/boot', import.meta.url)),
      },
      // app-vite 3: exposed to the app as import.meta.env.* (build.env now only configures dotenv files).
      defineEnv: {
        VITE_APP_NAME: pkg.productName || pkg.name,
        VITE_APP_VERSION: pkg.version,
      },
      extendViteConf(viteConf) {
        viteConf.build ??= {}
        viteConf.build.rolldownOptions ??= {}
        // Mark vue as external so the bundle emits `import ... from 'vue'` statements,
        // resolved at runtime via the import map to /assets/vue.js (full browser build).
        // This ensures all vue exports are available to external plugins.
        viteConf.build.rolldownOptions.external = ['vue']
      },
    },

    devServer: {
      open: true,
    },

    framework: {
      plugins: [
        'AddressbarColor',
        'AppFullscreen',
        'AppVisibility',
        'BottomSheet',
        'Cookies',
        'Dark',
        'Dialog',
        'IconSet',
        'Lang',
        'Loading',
        'LoadingBar',
        'Meta',
        'Notify',
        'Platform',
        'Screen',
        'LocalStorage',
        'SessionStorage',
      ],
    },

    animations: [],

    ssr: {
      pwa: false,
    },

    pwa: {
      workboxMode: 'GenerateSW',
    },

    capacitor: {
      hideSplashscreen: true,
    },

    electron: {
      preloadScripts: ['electron-preload'],
      inspectPort: 5858,
      bundler: 'packager',
    },

    bex: {
      contentScripts: ['my-content-script'],
    },
  }
})
