import { readFile, writeFile } from 'node:fs/promises';

// Keep the review artifact usable by double-clicking it, without a dev server.
const output = new URL('../dist/design-preview/', import.meta.url);
let html = await readFile(new URL('index.html', output), 'utf8');
const script = html.match(/<script\b[^>]*\bsrc="\.\/([^"?]+)"[^>]*><\/script>/);
const style = html.match(/<link\b[^>]*\bhref="\.\/([^"?]+\.css)"[^>]*>/);

if (!script || !style) throw new Error('Expected one bundled script and stylesheet.');

const [javascript, css] = await Promise.all([
  readFile(new URL(script[1], output), 'utf8'),
  readFile(new URL(style[1], output), 'utf8'),
]);

html = html.replace(script[0], () => `<script type="module">${javascript.replace(/<\/script/gi, '<\\/script')}</script>`);
html = html.replace(style[0], () => `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`);
await writeFile(new URL('Napsys-design-proposal.html', output), html, 'utf8');
process.stdout.write('Standalone preview: dist/design-preview/Napsys-design-proposal.html\n');
