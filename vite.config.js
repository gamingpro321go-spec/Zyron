import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const localNm = path.resolve('node_modules');
const fallbackNm = 'C:/Users/suriy/zyron-nm/node_modules';
const nmBase = fs.existsSync(localNm) ? localNm : fallbackNm;

function pkgEntry(pkgName) {
  const pkgDir = path.join(nmBase, pkgName);
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
  let entry = pkg.module || pkg.main || 'index.js';
  if (pkg.exports && pkg.exports['.']) {
    const exp = pkg.exports['.'];
    if (typeof exp === 'string') entry = exp;
    else if (exp.import) entry = typeof exp.import === 'string' ? exp.import : exp.import.default || entry;
    else if (exp.default) entry = exp.default;
  }
  return pathToFileURL(path.join(pkgDir, entry)).href;
}

const { defineConfig } = await import(pkgEntry('vite'));
const { default: react } = await import(pkgEntry('@vitejs/plugin-react'));
const { default: tailwindcss } = await import(pkgEntry('@tailwindcss/vite'));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      react: path.join(nmBase, 'react'),
      'react-dom': path.join(nmBase, 'react-dom'),
      'lucide-react': path.join(nmBase, 'lucide-react'),
      tailwindcss: path.join(nmBase, 'tailwindcss'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
