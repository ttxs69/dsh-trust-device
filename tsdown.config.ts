import { readFileSync } from 'node:fs'
import type { UserConfig } from 'tsdown'

// The browser module system keys factories and graph rows by the npm package name
// (dsh-client-modules: "the resolved manifest package name identifies the browser module").
// Registering under any other id leaves the row unregistered and executes the bundle twice.
const PLUGIN_ID: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).name

/** Modules the shell's module table already provides. Everything else is inlined
 * into the client bundle (including qrcode-generator), so the browser half never
 * pulls a package the host does not hand out. */
const CLIENT_EXTERNALS = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']

export default [
  {
    // Host half: plain ESM, exactly what the loader row imports.
    entry: { index: 'src/index.ts' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: true,
  },
  {
    // Browser half: the classic-script envelope the client module loader expects.
    entry: { client: 'src/client.ts' },
    outDir: 'lib',
    format: ['cjs'],
    platform: 'browser',
    target: 'es2022',
    dts: false,
    sourcemap: false,
    clean: false,
    // A CJS factory cannot load relative chunks.
    codeSplitting: false,
    deps: {
      neverBundle: CLIENT_EXTERNALS,
      alwaysBundle: (id: string) => !CLIENT_EXTERNALS.includes(id),
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      'import.meta.env.MODE': JSON.stringify('production'),
    },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {`,
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
] satisfies UserConfig[]
