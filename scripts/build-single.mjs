// Builds dist/ then inlines the CSS and JS into one self-contained page body at dist/single.html
// (no <html>/<head>/<body> wrapper, suitable for hosts that supply their own document skeleton).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
const assets = join(dist, 'assets');
const files = readdirSync(assets);
const css = readFileSync(join(assets, files.find((f) => f.endsWith('.css'))), 'utf8');
const js = readFileSync(join(assets, files.find((f) => f.endsWith('.js'))), 'utf8').replace(/<\/script/gi, '<\\/script');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const body = (html.match(/<body[^>]*>([\s\S]*?)<\/body>/)?.[1] ?? '').replace(/<script[\s\S]*?<\/script>/g, '');
if (!body.includes('id="view"')) throw new Error('Could not extract page markup from dist/index.html');

const out = `<title>Cinder Reach</title>
<style>
:root { color-scheme: dark; }
${css}
</style>
${body.trim()}
<script type="module">
${js}
</script>
`;
writeFileSync(join(dist, 'single.html'), out);
console.log(`dist/single.html: ${(out.length / 1024).toFixed(1)} kB`);
