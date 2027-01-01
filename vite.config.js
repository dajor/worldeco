import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

function versionMetaPlugin() {
  return {
    name: 'worleco-version-meta',
    transformIndexHtml(html) {
      const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
      return html
        .replace(/<html lang="de"[^>]*>/, `<html lang="de" data-version="${pkg.version}">`)
        .replace(/<meta name="app-version" content="[^"]*"\s*\/>/, `<meta name="app-version" content="${pkg.version}" />`)
        .replace(/<span data-app-version>v[^<]*<\/span>/, `<span data-app-version>v${pkg.version}</span>`);
    }
  };
}

export default defineConfig({
  plugins: [versionMetaPlugin()],
  server: {
    proxy: {
      '/api': {
        target: process.env.WORLECO_API_TARGET || 'https://worldeco.danieljordan.de',
        changeOrigin: false
      }
    }
  }
});
