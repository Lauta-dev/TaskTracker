import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';

const TT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const TT_MODULES = path.join(TT_ROOT, 'node_modules');
const EXT = path.join(TT_ROOT, 'browser-extension');
const OUT = path.join(TT_ROOT, 'dist/extension');

const ENTRY_VIRTUAL = '/extension-entry.js';

// Reescritura selectiva de imports de TaskTracker: permite reutilizar sus
// componentes Preact tal cual, conectándolos a la capa de extensión sin
// modificar los fuentes del proyecto base.
const SHIMS = [
  {
    importer: /\/src\/pages\/Graph\.jsx$/,
    source: '../api.js',
    to: path.join(EXT, 'adapters/api.js'),
  },
  {
    importer: /\/src\/pages\/Graph\.jsx$/,
    source: 'wouter',
    to: path.join(EXT, 'adapters/wouter.js'),
  },
  {
    importer: /\/src\/hooks\/useRows\.js$/,
    source: '../api.js',
    to: path.join(EXT, 'adapters/api.js'),
  },
  {
    importer: /\/src\/month\.js$/,
    source: './api.js',
    to: path.join(EXT, 'adapters/api.js'),
  },
  {
    importer: /\/src\/components\/Pie\.jsx$/,
    source: '../api.js',
    to: path.join(EXT, 'adapters/api.js'),
  },
  {
    importer: /\/src\/pages\/entry-form\/EnglishForm\.jsx$/,
    source: '../../components/ui/select',
    to: path.join(EXT, 'adapters/NativeSelect.jsx'),
  },
  {
    importer: /\/src\/pages\/entry-form\/EnglishForm\.jsx$/,
    source: '../../activities.js',
    to: path.join(EXT, 'adapters/activities.js'),
  },
  {
    importer: /\/src\/pages\/entry-form\/EnglishForm\.jsx$/,
    source: '../../yt.js',
    to: path.join(EXT, 'adapters/yt.js'),
  },
  {
    importer: /\/src\/pages\/entry-form\/DurationField\.jsx$/,
    source: '../../parse.js',
    to: path.join(EXT, 'adapters/parse.js'),
  },
  {
    importer: /\/src\/pages\/entry-form\/DurationField\.jsx$/,
    source: '../../format.js',
    to: path.join(EXT, 'adapters/format.js'),
  },
];

function extensionPlugin() {
  return {
    name: 'bitacora-extension',
    enforce: 'pre',
    config() {
      return {
        appType: 'custom',
        server: { fs: { allow: [TT_ROOT] } },
      };
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace('<script type="module" src="/src/main.jsx"></script>', `<script type="module" src="${ENTRY_VIRTUAL}"></script>`)
          .replace(/<title>[^<]*<\/title>/, '<title>Bitácora de estudio</title>')
          .replace(/\s*<link[^>]*\brel="manifest"[^>]*>/g, '')
          .replace(/\s*<link[^>]*\brel="icon"[^>]*>/g, '')
          .replace(/\s*<link[^>]*\brel="apple-touch-icon"[^>]*>/g, '')
          .replace(/\s*<meta[^>]*\bname="(?:theme-color|description|mobile-web-app-capable|apple-mobile-web-app-capable|apple-mobile-web-app-status-bar-style|apple-mobile-web-app-title)"[^>]*>/g, '');
      },
    },
    resolveId(source, importer) {
      if (source === ENTRY_VIRTUAL) return path.join(EXT, 'entry.jsx');
      if (!importer) return null;
      const normalized = importer.split('?')[0];
      for (const rule of SHIMS) {
        if (rule.importer.test(normalized) && rule.source === source) return rule.to;
      }
      return null;
    },
    closeBundle() {
      const generated = path.join(OUT, 'index.html');
      if (fs.existsSync(generated)) fs.renameSync(generated, path.join(OUT, 'popup.html'));
      fs.copyFileSync(path.join(EXT, 'manifest.json'), path.join(OUT, 'manifest.json'));
      fs.cpSync(path.join(EXT, 'icons'), path.join(OUT, 'icons'), { recursive: true });
    },
  };
}

export default defineConfig({
  root: TT_ROOT,
  base: './',
  publicDir: false,
  cacheDir: path.join(TT_MODULES, '.vite-extension'),
  plugins: [
    extensionPlugin(),
    preact(),
    tailwindcss(),
  ],
  resolve: {
    alias: [
      { find: /^@ext\//, replacement: EXT + '/' },
      { find: /^preact$/, replacement: path.join(TT_MODULES, 'preact') },
      { find: /^preact\//, replacement: path.join(TT_MODULES, 'preact') + '/' },
      { find: /^react$/, replacement: path.join(TT_MODULES, 'preact/compat') },
      { find: /^react\/([^/]+)$/, replacement: path.join(TT_MODULES, 'preact/compat/$1') },
      { find: /^react-dom$/, replacement: path.join(TT_MODULES, 'preact/compat') },
      { find: /^react-dom\//, replacement: path.join(TT_MODULES, 'preact/compat/') },
    ],
  },
  build: {
    outDir: OUT,
    emptyOutDir: true,
    target: 'firefox140',
    cssCodeSplit: false,
    sourcemap: false,
    rollupOptions: {
      input: path.join(TT_ROOT, 'index.html'),
    },
  },
});
