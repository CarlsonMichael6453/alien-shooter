const fs = require('fs');
const path = require('path');

const dist = path.join(process.cwd(), 'dist');
const htmlPath = path.join(dist, 'index.html');
if (!fs.existsSync(htmlPath)) {
  console.error('dist/index.html is missing. Run expo export before patching.');
  process.exit(1);
}

let html = fs.readFileSync(htmlPath, 'utf8');
const viewport =
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />';
if (/<meta[^>]*name="viewport"[^>]*>/i.test(html)) {
  html = html.replace(/<meta[^>]*name="viewport"[^>]*>/i, viewport);
} else {
  html = html.replace('</head>', `${viewport}</head>`);
}

const style = `<style>
  html, body, #root {
    height: 100%;
    width: 100%;
    margin: 0;
    background: #070B14;
    touch-action: none;
    overflow: hidden;
    overscroll-behavior: none;
    position: fixed;
    inset: 0;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
</style>`;
html = html.replace('</head>', `${style}</head>`);
html = html.replace(/<title>[^<]*<\/title>/i, '<title>Azhurel</title>');
const headTags = [
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '<meta name="apple-mobile-web-app-title" content="Azhurel" />',
  '<link rel="manifest" href="/alien-shooter/manifest.webmanifest" />',
].join('');
if (!html.includes('apple-mobile-web-app-capable')) {
  html = html.replace('</head>', `${headTags}</head>`);
}
if (/apple-mobile-web-app-title/i.test(html)) {
  html = html.replace(/<meta[^>]*apple-mobile-web-app-title[^>]*>/i, '<meta name="apple-mobile-web-app-title" content="Azhurel" />');
} else {
  html = html.replace('</head>', '<meta name="apple-mobile-web-app-title" content="Azhurel" /></head>');
}
fs.writeFileSync(htmlPath, html);
fs.writeFileSync(
  path.join(dist, 'manifest.webmanifest'),
  JSON.stringify(
    {
      name: 'Azhurel',
      short_name: 'Azhurel',
      start_url: '/alien-shooter/',
      display: 'standalone',
      background_color: '#070B14',
      theme_color: '#070B14',
    },
    null,
    2,
  ),
);
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

if (!html.includes('/alien-shooter/')) {
  console.error('Exported HTML is missing the /alien-shooter/ base path.');
  process.exit(1);
}

console.log('Patched dist/index.html for GitHub Pages and touch locking.');
