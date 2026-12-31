import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

function versionMetaPlugin() {
  return {
    name: 'worleco-version-meta',
    transformIndexHtml(html) {
      const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
      return html
        .replace(/<html lang="de"[^>]*>/, `<html lang="de" data-version="${pkg.version}">`)
        .replace(/<meta name="app-version" content="[^"]*"\s*\/>/, `<meta name="app-version" content="${pkg.version}" />`);
    }
  };
}

export default defineConfig({
  plugins: [versionMetaPlugin()]
});
